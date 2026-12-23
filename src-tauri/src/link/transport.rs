use super::*;
use std::{
    io::{ErrorKind, Read},
    net::ToSocketAddrs,
};
use zeroize::Zeroize;

// The shared Keypair has no Drop implementation. Only the wrapped value survives dialing.
pub(super) struct StaticKey(pub noise::Keypair);

impl StaticKey {
    pub fn restore(encoded: &str) -> Result<Self> {
        let bytes = Zeroizing::new(unb64(encoded).ok_or_else(|| error("keystore"))?);
        // Hand::initiator reads only the private half. Snow derives its public key.
        Ok(Self(noise::Keypair {
            private: bytes.as_slice().try_into().map_err(|_| error("keystore"))?,
            public: [0; 32],
        }))
    }
}

impl Drop for StaticKey {
    fn drop(&mut self) {
        self.0.private.zeroize();
    }
}

pub(super) struct Handshake {
    pub socket: TcpStream,
    pub tx: wire::Sender,
    rx: wire::Receiver,
    pub hash: [u8; 32],
    pub answer: Vec<u8>,
    via: String,
}

// A frame may take several reads. Restarting the full timeout on each would let a
// partial reply keep a pairing open past the two minutes shown to the user.
struct Until<'a>(&'a TcpStream, Instant);

impl Until<'_> {
    fn remaining(&self) -> io::Result<Duration> {
        self.1
            .checked_duration_since(Instant::now())
            .filter(|t| !t.is_zero())
            .ok_or(ErrorKind::TimedOut.into())
    }
}

impl Read for Until<'_> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.set_read_timeout(Some(self.remaining()?))?;
        self.0.read(buf)
    }
}

impl Write for Until<'_> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.set_write_timeout(Some(self.remaining()?))?;
        self.0.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.0.flush()
    }
}

impl Handshake {
    pub fn receive_until(&mut self, deadline: Instant) -> Result<Value> {
        let bytes = self.rx.recv(&mut Until(&self.socket, deadline))?;
        serde_json::from_slice(&bytes).map_err(|_| error("bad"))
    }
}

impl Link {
    pub(super) fn dial(
        &self,
        epoch: u64,
        record: &Record,
        local: &StaticKey,
        psk: Option<&[u8; 32]>,
        payload: Value,
    ) -> Result<Handshake> {
        let key = unb64(&record.mac_key)
            .and_then(|b| b.try_into().ok())
            .ok_or_else(|| error("bad"))?;
        let payload = serde_json::to_vec(&payload).map_err(io::Error::other)?;
        let mut last = error("lost");
        let mut drops = 0;
        for host in &record.hosts {
            let Ok(addresses) = (host.as_str(), record.port).to_socket_addrs() else {
                continue;
            };
            for address in addresses {
                // A TCP failure is ordinary loss. Only a drop after our daily msg1 is
                // evidence that the Mac doesn't know this phone any more.
                loop {
                    self.state.lock().check(epoch)?;
                    let Ok(mut socket) =
                        TcpStream::connect_timeout(&address, Duration::from_secs(4))
                    else {
                        break;
                    };
                    socket.set_nodelay(true)?;
                    socket.set_write_timeout(Some(Duration::from_secs(4)))?;
                    {
                        let mut state = self.state.lock();
                        state.check(epoch)?;
                        state.socket = Some(socket.try_clone()?);
                    }
                    let mut hand = noise::Hand::initiator(psk, &local.0, &key)?;
                    let mode = if psk.is_some() {
                        noise::MODE_PAIR
                    } else {
                        noise::MODE_DAILY
                    };
                    if let Err(e) = socket
                        .write_all(&[mode])
                        .map_err(LinkError::from)
                        .and_then(|_| hand.write(&mut socket, &payload))
                    {
                        last = e.into();
                        break;
                    }
                    match hand.read(&mut Until(&socket, Instant::now() + Duration::from_secs(4))) {
                        Ok(answer) => {
                            let (tx, rx, hash) = hand.finish()?;
                            return Ok(Handshake {
                                socket,
                                tx,
                                rx,
                                hash,
                                answer,
                                via: host.clone(),
                            });
                        }
                        Err(LinkError::Io(e))
                            if psk.is_none()
                                && matches!(
                                    e.kind(),
                                    ErrorKind::UnexpectedEof
                                        | ErrorKind::ConnectionReset
                                        | ErrorKind::ConnectionAborted
                                ) =>
                        {
                            drops += 1;
                            last = error("lost");
                            if drops >= 2 {
                                break;
                            }
                        }
                        Err(e) => {
                            last = e.into();
                            break;
                        }
                    }
                }
            }
        }
        if drops >= 2 {
            return Err(error("dropped"));
        }
        Err(last)
    }
}

pub(super) fn reply(message: &Value) -> Result<Value> {
    if message["ok"] == true {
        return Ok(message["data"].clone());
    }
    Err(Error {
        err: message["err"].as_str().unwrap_or("bad").into(),
        msg: message["msg"].as_str().unwrap_or_default().into(),
    })
}

struct Writer {
    next: u64,
    tx: wire::Sender,
}

type Waiters = HashMap<u64, mpsc::Sender<Result<Value>>>;

// A signed act takes an id this far above the next one, so that keepalives and other calls can
// go on while the user reads the system's sheet and still stay below it.
pub(super) const SIGN_GAP: u64 = 1 << 20;

pub(super) struct Session {
    pub hello: Value,
    pub via: String,
    device: String,
    hash: [u8; 32],
    socket: TcpStream,
    writer: Mutex<Writer>,
    signing: Mutex<()>,
    pending: Mutex<Option<Waiters>>,
}

impl Session {
    pub fn new(hand: Handshake, device: String, hello: Value) -> (Self, wire::Receiver) {
        (
            Self {
                hello,
                via: hand.via,
                device,
                hash: hand.hash,
                socket: hand.socket,
                writer: Mutex::new(Writer {
                    next: 2,
                    tx: hand.tx,
                }),
                signing: Mutex::new(()),
                pending: Mutex::new(Some(HashMap::new())),
            },
            hand.rx,
        )
    }

    pub fn stop(&self) {
        // Dropping the senders wakes callers immediately, even during a biometric prompt.
        self.pending.lock().take();
        let _ = self.socket.shutdown(Shutdown::Both);
    }

    pub fn read(
        &self,
        rx: &mut wire::Receiver,
        event: impl Fn(&Value) -> Result<()>,
    ) -> Result<()> {
        loop {
            let bytes = rx.recv(&mut &self.socket)?;
            let message: Value = serde_json::from_slice(&bytes).map_err(|_| error("lost"))?;
            if let Some(id) = message["id"].as_u64() {
                // A reply to a timed-out request has no waiter left.
                if let Some(waiter) = self.pending.lock().as_mut().and_then(|p| p.remove(&id)) {
                    let _ = waiter.send(reply(&message));
                }
            } else {
                event(&message)?;
            }
        }
    }

    pub fn request(
        &self,
        keys: &dyn Keys,
        verb: &str,
        args: Value,
        prompt: Option<(&str, &str)>,
    ) -> Result<Value> {
        // A voice take's end waits for the Mac's whisper to write it down (`docs/PROTOCOL.md`), and
        // pictures (up to 5.6 MB) go over a slow line: a send cut midway ends the whole connection.
        let pictures = args["images"].as_array().is_some_and(|images| !images.is_empty());
        let timeout = Duration::from_secs(if verb == "voice.end" || pictures { 120 } else { 30 });
        let mut deadline = Instant::now() + timeout;
        let (id, sig) = if let Some((title, subtitle)) = prompt {
            // One sheet at a time. The writer is free meanwhile, so pings keep the line
            // alive: the act's id is reserved far above whatever they will use.
            let _sheet = self.signing.try_lock().ok_or_else(|| error("busy"))?;
            let id = self
                .writer
                .try_lock_until(deadline)
                .ok_or_else(|| error("timeout"))?
                .next
                + SIGN_GAP;
            if self.pending.lock().is_none() {
                return Err(error("lost"));
            }
            let bytes = act::act_bytes(&self.device, &self.hash, id, verb, &args);
            let sig = keys.sign(&bytes, title, subtitle)?;
            deadline = Instant::now() + timeout;
            (Some(id), Some(sig))
        } else {
            (None, None)
        };
        let mut writer = self
            .writer
            .try_lock_until(deadline)
            .ok_or_else(|| error("timeout"))?;
        if self.pending.lock().is_none() {
            return Err(error("lost"));
        }
        let id = match id {
            Some(id) if id >= writer.next => id,
            // The gap was used up while the sheet was open: nothing was sent.
            Some(_) => return Err(error("busy")),
            None => writer.next,
        };
        writer.next = id + 1;
        let mut message = json!({"id":id,"verb":verb,"args":args});
        if let Some(sig) = sig {
            message["sig"] = Value::String(sig);
        }
        let bytes = serde_json::to_vec(&message).map_err(io::Error::other)?;
        if bytes.len() > wire::MAX_MESSAGE {
            return Err(error("limit"));
        }
        let (tx, rx) = mpsc::channel();
        self.pending
            .lock()
            .as_mut()
            .ok_or_else(|| error("lost"))?
            .insert(id, tx);
        if let Err(e) = writer.tx.send(&mut Until(&self.socket, deadline), &bytes) {
            // The peer may have received only part of the frame. Never reuse this nonce stream.
            self.stop();
            return Err(e.into());
        }
        drop(writer);
        match rx.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
            Ok(result) => result,
            Err(mpsc::RecvTimeoutError::Disconnected) => Err(error("lost")),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                if let Some(pending) = self.pending.lock().as_mut() {
                    pending.remove(&id);
                }
                Err(error("timeout"))
            }
        }
    }
}
