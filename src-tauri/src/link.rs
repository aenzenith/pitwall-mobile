//! One pairing and at most one live connection. The page only gets snapshots and replies.
//! Each attempt owns an epoch. A late prompt, reader or retry cannot revive a closed link.
#[cfg(test)]
mod tests;
mod prompts;
mod transport;

use parking_lot::Mutex;
use pitwall_link::{LinkError, PROTO, act, b64, noise, qr::Qr, unb64, wire};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    fs,
    io::{self, Write},
    net::{Shutdown, TcpStream},
    os::unix::fs::OpenOptionsExt,
    path::PathBuf,
    sync::{Arc, mpsc},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use transport::{Handshake, Session, StaticKey};
use zeroize::Zeroizing;

const APP: &str = env!("CARGO_PKG_VERSION");
const BACKOFF: [u64; 5] = [1, 2, 5, 10, 30];
const IDLE: Duration = Duration::from_secs(60);
/// How long the app's own sheet may stay up over a stopped app before it locks all the same.
const SHEET: Duration = Duration::from_secs(120);
/// How soon after the sheet's answer the app is back in sight.
const RETURN: Duration = Duration::from_secs(5);

#[derive(Debug, Serialize)]
pub struct Error {
    pub(crate) err: String,
    pub(crate) msg: String,
}
pub type Result<T> = std::result::Result<T, Error>;

pub(crate) fn error(code: &str) -> Error {
    Error {
        err: code.into(),
        msg: code.into(),
    }
}

impl From<String> for Error {
    fn from(msg: String) -> Self {
        // The native side rejects with a bare code. Anything else is a provider's own
        // diagnostic: it is kept for the log, never shown, and the page says "keystore".
        match ["cancelled", "busy", "lockout", "unavailable"]
            .into_iter()
            .find(|code| msg.contains(code))
        {
            Some(code) => error(code),
            None => Self {
                err: "keystore".into(),
                msg,
            },
        }
    }
}

impl From<io::Error> for Error {
    fn from(e: io::Error) -> Self {
        Self {
            err: "io".into(),
            msg: e.to_string(),
        }
    }
}

impl From<LinkError> for Error {
    fn from(e: LinkError) -> Self {
        Self {
            err: "lost".into(),
            msg: e.to_string(),
        }
    }
}

pub trait Keys: Send + Sync {
    fn secure(&self) -> Result<bool>;
    fn create(&self) -> Result<String>;
    fn wrap(&self, data: &str) -> Result<String>;
    fn unwrap(&self, blob: &str, title: &str) -> Result<String>;
    /// The system's own sheet, whatever a key's window says: the app's lock opens only through it.
    fn unlock(&self, title: &str) -> Result<()>;
    fn sign(&self, bytes: &[u8], title: &str, subtitle: &str) -> Result<String>;
    fn delete(&self) -> Result<()>;
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    mac: String,
    mac_key: String,
    hosts: Vec<String>,
    port: u16,
    device: String,
    noise_wrapped: String,
}

impl Record {
    /// The record with the addresses the Mac says it is reached at now (`hello.hosts`, `hello.port`),
    /// the one that worked kept; None when they are the ones held, or none a phone could dial. Only
    /// the Mac of the pinned key says them, inside the encrypted line.
    fn moved(&self, hello: &Value, via: &str) -> Option<Record> {
        let plain = |host: &&str| {
            !host.is_empty()
                && host.len() <= 80
                && host.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
        };
        let said = hello["hosts"].as_array()?.iter().filter_map(Value::as_str).filter(plain);
        let mut hosts: Vec<String> = Vec::new();
        for host in said {
            if hosts.len() < 8 && !hosts.iter().any(|was| was == host) {
                hosts.push(host.into());
            }
        }
        if hosts.is_empty() {
            return None;
        }
        if !hosts.iter().any(|host| host == via) {
            hosts.truncate(7);
            hosts.push(via.into());
        }
        (hosts != self.hosts).then(|| Record { hosts, ..self.clone() })
    }
}

#[derive(Default)]
struct State {
    record: Option<Record>,
    session: Option<Arc<Session>>,
    // A separate handle lets cancellation interrupt reads, including before hello.
    socket: Option<TcpStream>,
    epoch: u64,
    pairing: bool,
    status: &'static str,
    wanted: bool,
    background: Option<Instant>,
    failures: usize,
    // The one tab this connection holds a write grant on. Keys go only while it is set.
    grant: Option<u64>,
    // Counts every suspension (the app left the screen or fell asleep). A write grant whose open
    // began before the latest one is never shown as on.
    suspensions: u64,
    // The pairing key, unwrapped, only while the app is unlocked: a dropped connection comes
    // back without a sheet, and a locked app holds nothing that opens a session.
    held: Option<Zeroizing<String>>,
    // How long the app may stay out of sight before it locks (Settings: 0, 60 or 300 s).
    lock_after: u64,
    // When the app went out of sight (the activity stopped), until it comes back.
    hidden: Option<Instant>,
    // The lock fell due while a pairing was under way: the pairing it ends in stays locked.
    lock_due: bool,
    // The app's own sheet is up (`prompted`). On Android 9 and 10 the screen lock's is a page of
    // the system's over the app, which stops the activity as leaving it would.
    prompting: bool,
    // The stop that came while the sheet was up, until it is told which of the two it was.
    veiled: Option<Instant>,
    // That stop was the sheet's: the return that follows locks nothing.
    excused: Option<Instant>,
}

impl State {
    fn snapshot(&self) -> Value {
        let record = self.record.as_ref();
        let session = self.session.as_ref();
        json!({
            "paired": record.is_some(),
            "mac": record.map(|r| &r.mac),
            "device": record.map(|r| &r.device),
            "status": self.status,
            "via": session.map(|s| &s.via),
            "hello": session.map(|s| &s.hello)
        })
    }

    /// The status of a link with no connection: a pairing whose key isn't held is locked.
    fn rest(&self) -> &'static str {
        if self.record.is_some() && self.held.is_none() {
            "locked"
        } else {
            "off"
        }
    }

    fn check(&self, epoch: u64) -> Result<()> {
        if self.epoch != epoch {
            return Err(error("cancelled"));
        }
        Ok(())
    }

    fn close(&mut self) {
        self.epoch += 1;
        if let Some(socket) = self.socket.take() {
            let _ = socket.shutdown(Shutdown::Both);
        }
        if let Some(session) = self.session.take() {
            session.stop();
        }
        self.pairing = false;
        self.grant = None;
    }
}

/// The phone's keys as a request signs with them: a sheet that asks for it is the app's own.
struct Asking<'a>(&'a Arc<Link>);

impl Keys for Asking<'_> {
    fn secure(&self) -> Result<bool> {
        self.0.keys.secure()
    }
    fn create(&self) -> Result<String> {
        self.0.keys.create()
    }
    fn wrap(&self, data: &str) -> Result<String> {
        self.0.keys.wrap(data)
    }
    fn unwrap(&self, blob: &str, title: &str) -> Result<String> {
        self.0.keys.unwrap(blob, title)
    }
    fn unlock(&self, title: &str) -> Result<()> {
        self.0.keys.unlock(title)
    }
    fn sign(&self, bytes: &[u8], title: &str, subtitle: &str) -> Result<String> {
        self.0.prompted(|| self.0.keys.sign(bytes, title, subtitle))
    }
    fn delete(&self) -> Result<()> {
        self.0.keys.delete()
    }
}

type Emit = dyn Fn(&'static str, Value) + Send + Sync;

pub struct Link {
    state: Mutex<State>,
    path: PathBuf,
    keys: Box<dyn Keys>,
    // Serialize alias replacement and deletion, without blocking cancellation or the reader.
    aliases: Mutex<()>,
    emit: Box<Emit>,
    // The language of the native prompts, as the page speaks it.
    lang: Mutex<&'static str>,
}

impl Link {
    pub fn new(
        path: PathBuf,
        keys: impl Keys + 'static,
        emit: impl Fn(&'static str, Value) + Send + Sync + 'static,
    ) -> Result<Arc<Self>> {
        fs::create_dir_all(&path)?;
        let path = path.join("mac.json");
        let record = match fs::read(&path) {
            Ok(bytes) => Some(serde_json::from_slice(&bytes).map_err(io::Error::other)?),
            Err(e) if e.kind() == io::ErrorKind::NotFound => None,
            Err(e) => return Err(e.into()),
        };
        // The app starts locked: the pairing key stays wrapped until the system's sheet opens it.
        let status = if record.is_some() { "locked" } else { "off" };
        Ok(Arc::new(Self {
            path,
            keys: Box::new(keys),
            emit: Box::new(emit),
            aliases: Mutex::new(()),
            lang: Mutex::new("en"),
            state: Mutex::new(State {
                record,
                status,
                ..Default::default()
            }),
        }))
    }

    fn save(&self, record: &Record) -> Result<()> {
        // Never publish a half-written pairing, even if Android kills us mid-write.
        let temp = self.path.with_extension("tmp");
        let mut file = fs::OpenOptions::new()
            .create(true)
            .truncate(true)
            .write(true)
            .mode(0o600)
            .open(&temp)?;
        serde_json::to_writer(&mut file, record).map_err(io::Error::other)?;
        file.sync_all()?;
        fs::rename(temp, &self.path)?;
        Ok(())
    }

    /// The language the native prompts are written in (a code of the app's seven).
    pub fn set_lang(&self, code: &str) {
        *self.lang.lock() = prompts::language(code);
    }

    pub fn snapshot(&self) -> Value {
        self.state.lock().snapshot()
    }

    fn publish(&self, state: &State) {
        (self.emit)("link://state", state.snapshot());
    }

    pub fn secure(&self) -> Result<bool> {
        self.keys.secure()
    }

    fn require_lock(&self) -> Result<()> {
        if !self.secure()? {
            return Err(error("no-lock"));
        }
        Ok(())
    }

    pub fn pair(self: &Arc<Self>, text: &str, name: &str) -> Result<Value> {
        let qr = Qr::decode(text).ok_or_else(|| error("bad-qr"))?;
        if qr.exp
            <= SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs()
        {
            return Err(error("expired"));
        }
        let _aliases = self.aliases.try_lock().ok_or_else(|| error("busy"))?;
        let epoch = {
            let mut state = self.state.lock();
            // The aliases belong to the stored Mac until the user forgets it.
            if state.record.is_some() || state.pairing {
                return Err(error("busy"));
            }
            state.close();
            state.pairing = true;
            state.lock_due = false;
            state.epoch
        };
        let result = self.start_pair(epoch, qr, name);
        if result.is_err() {
            let mut state = self.state.lock();
            if state.epoch == epoch {
                state.close();
            }
            drop(state);
            let _ = self.keys.delete();
        }
        result
    }

    fn start_pair(self: &Arc<Self>, epoch: u64, qr: Qr, name: &str) -> Result<Value> {
        self.require_lock()?;
        self.state.lock().check(epoch)?;
        let public = self.keys.create()?;
        self.state.lock().check(epoch)?;
        let local = StaticKey(noise::keypair()?);
        let fresh = Zeroizing::new(b64(&local.0.private));
        let wrapped = self.keys.wrap(&fresh)?;
        let payload =
            json!({"kind":"pair","pair":qr.pair,"name":name,"act":public,"lock":true,"app":APP});
        let mut record = Record {
            mac: qr.mac.clone(),
            mac_key: qr.key.clone(),
            hosts: qr.hosts.clone(),
            port: qr.port,
            device: String::new(),
            noise_wrapped: wrapped,
        };
        let mut hand = self.dial(epoch, &record, &local, qr.psk().as_ref(), payload)?;
        let answer: Value = serde_json::from_slice(&hand.answer).map_err(|_| error("bad"))?;
        record.mac = answer["mac"].as_str().ok_or_else(|| error("bad"))?.into();
        let result = json!({"mac":record.mac, "sas":noise::sas(&hand.hash)});
        hand.tx.send(&mut hand.socket, br#"{"t":"pair-ready"}"#)?;
        self.state.lock().check(epoch)?;
        let link = self.clone();
        thread::spawn(move || link.finish_pair(epoch, record, hand, fresh));
        Ok(result)
    }

    /// A pairing that ends well leaves its key held: the user is at the app, so the first
    /// connection needs no second sheet.
    fn finish_pair(&self, epoch: u64, mut record: Record, mut hand: Handshake, fresh: Zeroizing<String>) {
        let event = hand
            .receive_until(Instant::now() + Duration::from_secs(120))
            .unwrap_or_default();
        let _aliases = self.aliases.lock();
        let mut state = self.state.lock();
        if state.epoch != epoch {
            return;
        }
        state.close();
        // Why a pairing did not end well: "save" is this phone's own failure, "refused" is the Mac's word
        // (or its silence).
        let mut why = "refused";
        if event["ev"] == "paired"
            && let Some(device) = event["device"].as_str().filter(|s| !s.is_empty())
        {
            record.device = device.into();
            if self.save(&record).is_ok() {
                state.record = Some(record);
                // A lock that fell due meanwhile keeps the key out of memory: only the system's
                // sheet opens the new pairing.
                if !std::mem::take(&mut state.lock_due) {
                    state.held = Some(fresh);
                }
                state.status = state.rest();
                self.publish(&state);
                (self.emit)(
                    "link://paired",
                    json!({"ok":true,"level":event["level"],"terminal":event["terminal"]}),
                );
                return;
            }
            why = "save";
        }
        drop(state);
        let _ = self.keys.delete();
        // The page may immediately scan another QR after receiving the refusal.
        drop(_aliases);
        (self.emit)("link://paired", json!({"ok":false,"reason":why}));
    }

    pub fn cancel_pair(&self) -> Result<()> {
        {
            let mut state = self.state.lock();
            if !state.pairing {
                return Ok(());
            }
            state.close();
        }
        let _aliases = self.aliases.lock();
        let state = self.state.lock();
        if !state.pairing && state.record.is_none() {
            drop(state);
            self.keys.delete()?;
        }
        Ok(())
    }

    pub fn connect(self: &Arc<Self>) -> Result<Value> {
        self.attempt(None)
    }

    fn attempt(self: &Arc<Self>, retry: Option<u64>) -> Result<Value> {
        let (epoch, record, held) = {
            let mut state = self.state.lock();
            if let Some(epoch) = retry {
                state.check(epoch)?;
                if !state.wanted {
                    return Err(error("cancelled"));
                }
            }
            if state.session.is_some() {
                return Ok(state.snapshot());
            }
            if matches!(state.status, "connecting" | "unlocking") || state.background.is_some() {
                return Err(error("busy"));
            }
            let record = state.record.clone().ok_or_else(|| error("unpaired"))?;
            state.close();
            state.wanted = true;
            // Without the key held, the system's sheet comes first.
            state.status = if state.held.is_some() { "connecting" } else { "unlocking" };
            self.publish(&state);
            (state.epoch, record, state.held.clone())
        };

        let result = self.open(epoch, &record, held);
        let mut state = self.state.lock();
        state.check(epoch)?;
        match result {
            Ok((session, reader)) => {
                let session = Arc::new(session);
                // Where the Mac is now, for the next dial: its router may give it another address.
                if let Some(next) = state.record.as_ref().and_then(|was| was.moved(&session.hello, &session.via))
                    && self.save(&next).is_ok()
                {
                    state.record = Some(next);
                }
                state.session = Some(session.clone());
                state.status = "up";
                state.failures = 0;
                self.publish(&state);
                let link = self.clone();
                thread::spawn(move || link.read(epoch, session, reader));
                // The Mac drops a phone it hasn't heard from in 60 s: a ping every 20 s.
                let weak = Arc::downgrade(self);
                thread::spawn(move || loop {
                    thread::sleep(Duration::from_secs(20));
                    let Some(link) = weak.upgrade() else { return };
                    if link.state.lock().epoch != epoch {
                        return;
                    }
                    let _ = link.call("ping", json!({}), None);
                });
                Ok(state.snapshot())
            }
            Err(e) => {
                self.failed(&mut state, &e.err);
                Err(e)
            }
        }
    }

    fn open(
        self: &Arc<Self>,
        epoch: u64,
        record: &Record,
        held: Option<Zeroizing<String>>,
    ) -> Result<(Session, wire::Receiver)> {
        self.require_lock()?;
        let encoded = match held {
            Some(key) => key,
            None => {
                let lang = *self.lang.lock();
                // The app's own lock: the sheet shows every time, even inside the wrap key's
                // window after the phone itself was unlocked.
                self.prompted(|| self.keys.unlock(prompts::unlock(lang)))?;
                self.state.lock().check(epoch)?;
                let key = Zeroizing::new(
                    self.prompted(|| self.keys.unwrap(&record.noise_wrapped, prompts::connect(lang)))?,
                );
                let mut state = self.state.lock();
                state.check(epoch)?;
                state.held = Some(key.clone());
                state.status = "connecting";
                self.publish(&state);
                key
            }
        };
        let local = StaticKey::restore(&encoded)?;
        drop(encoded);
        let payload = json!({"kind":"hello","device":record.device,"app":APP});
        let mut hand = self.dial(epoch, record, &local, None, payload)?;
        drop(local);
        hand.tx.send(
            &mut hand.socket,
            &serde_json::to_vec(&json!({
                "id":1,"verb":"hello","args":{"app":APP,"proto":PROTO}
            }))
            .unwrap(),
        )?;
        let deadline = Instant::now() + Duration::from_secs(30);
        let hello = loop {
            let message = hand.receive_until(deadline)?;
            if message["id"] == 1 {
                break transport::reply(&message)?;
            }
            self.event(epoch, &message)?;
        };
        if hello.get("proto").is_some_and(|v| *v != PROTO) {
            return Err(error("version"));
        }
        hand.socket.set_read_timeout(Some(IDLE))?;
        Ok(Session::new(hand, record.device.clone(), hello))
    }

    fn event(&self, epoch: u64, message: &Value) -> Result<()> {
        let mut state = self.state.lock();
        state.check(epoch)?;
        let ev = message["ev"].as_str().ok_or_else(|| error("bad"))?;
        if ev == "grant-end" {
            // The Mac ended the grant: keys stop at once, before the page hears of it.
            state.grant = None;
        }
        if ev != "ping" {
            (self.emit)("link://ev", json!({"ev":ev,"data":message["data"]}));
        }
        if ev == "revoked" {
            return Err(error("revoked"));
        }
        Ok(())
    }

    fn read(self: Arc<Self>, epoch: u64, session: Arc<Session>, mut reader: wire::Receiver) {
        let reason = session
            .read(&mut reader, |msg| self.event(epoch, msg))
            .err()
            .unwrap_or_else(|| error("lost"));
        let mut state = self.state.lock();
        if state.epoch == epoch {
            self.failed(&mut state, &reason.err);
        }
    }

    fn failed(self: &Arc<Self>, state: &mut State, reason: &str) {
        state.close();
        if reason == "no-lock" {
            // The phone's own screen lock is gone: nothing that opens a session stays in memory.
            state.held = None;
        }
        state.status = match reason {
            "revoked" => "revoked",
            "version" => "version",
            // Two drops after our first message are no proof that the Mac removed this phone.
            "dropped" => "unsure",
            // The sheet was dismissed or the key wouldn't open: the app stays locked.
            "cancelled" | "lockout" | "unavailable" | "keystore" | "busy" | "no-lock"
                if state.held.is_none() =>
            {
                "locked"
            }
            _ => "lost",
        };
        // Never loop a dismissed biometric prompt, or reconnect a revoked device.
        state.wanted = matches!(reason, "io" | "lost" | "timeout" | "dropped");
        if reason == "revoked" {
            // An authenticated word from the Mac: the pairing is gone there, so it goes here.
            state.record = None;
            state.held = None;
            let _ = fs::remove_file(&self.path);
            let link = self.clone();
            thread::spawn(move || {
                let _aliases = link.aliases.lock();
                if link.state.lock().record.is_none() {
                    let _ = link.keys.delete();
                }
            });
        }
        self.publish(state);
        if state.wanted && state.background.is_none() {
            let slow = BACKOFF[BACKOFF.len() - 1];
            let delay = if reason == "dropped" {
                slow
            } else {
                BACKOFF[state.failures.min(BACKOFF.len() - 1)]
            };
            state.failures += 1;
            self.retry(state.epoch, delay);
        }
    }

    fn retry(self: &Arc<Self>, epoch: u64, seconds: u64) {
        let weak = Arc::downgrade(self);
        thread::spawn(move || {
            thread::sleep(Duration::from_secs(seconds));
            if let Some(link) = weak.upgrade() {
                let _ = link.attempt(Some(epoch));
            }
        });
    }

    /// One verb. `prompt` is the page's own line for the system's sheet (only a signed verb
    /// has one); the sheet's title is the table's, by verb.
    pub fn call(self: &Arc<Self>, verb: &str, args: Value, prompt: Option<&str>) -> Result<Value> {
        let tab = args["tab"].as_u64();
        let (session, generation) = {
            let state = self.state.lock();
            // Keys, pastes and chat messages go only inside a grant this connection holds.
            if matches!(verb, "tab.input" | "tab.paste" | "tab.image" | "chat.send" | "chat.stop")
                && (tab.is_none() || state.grant != tab)
            {
                return Err(error("grant"));
            }
            (
                state.session.clone().ok_or_else(|| error("lost"))?,
                state.suspensions,
            )
        };
        let lang = *self.lang.lock();
        let sheet = prompt.map(|line| (prompts::title(verb, lang), prompts::subtitle(line)));
        let reply = session.request(
            &Asking(self),
            verb,
            args.clone(),
            sheet.as_ref().map(|(title, line)| (*title, line.as_str())),
        )?;
        if verb == "tab.write" {
            let mut state = self.state.lock();
            if args["on"] == true {
                if state.suspensions != generation {
                    // The app was suspended while this open was in flight: the Mac's grant is ended
                    // at once and the page never hears of it as on.
                    drop(state);
                    if let Some(tab) = tab {
                        let _ = session.request(
                            self.keys.as_ref(),
                            "tab.write",
                            json!({"tab":tab,"on":false}),
                            None,
                        );
                    }
                    return Err(error("cancelled"));
                }
                state.grant = tab;
            } else if state.grant == tab {
                state.grant = None;
            }
        }
        Ok(reply)
    }

    pub fn disconnect(&self) {
        let mut state = self.state.lock();
        state.wanted = false;
        if !state.pairing {
            state.close();
            state.status = state.rest();
            state.failures = 0;
            self.publish(&state);
        }
    }

    pub fn forget(&self) -> Result<()> {
        let _aliases = self.aliases.lock();
        let connected = self.state.lock().session.clone();
        if let Some(session) = connected {
            // A dismissed confirmation must leave the existing pairing usable.
            let lang = *self.lang.lock();
            let mac = self.state.lock().record.as_ref().map(|r| r.mac.clone());
            let line = prompts::subtitle(mac.as_deref().unwrap_or_default());
            if let Err(e) = session.request(
                self.keys.as_ref(),
                "unpair",
                json!({}),
                Some((prompts::title("unpair", lang), line.as_str())),
            ) && !matches!(e.err.as_str(), "io" | "lost" | "timeout")
            {
                return Err(e);
            }
        }
        let mut state = self.state.lock();
        state.close();
        state.held = None;
        state.wanted = false;
        let removal = match fs::remove_file(&self.path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            result => result,
        };
        if removal.is_ok() {
            state.record = None;
        }
        state.status = state.rest();
        self.publish(&state);
        drop(state);
        self.keys.delete()?;
        removal?;
        Ok(())
    }

    pub fn foreground(self: &Arc<Self>, on: bool) {
        let mut state = self.state.lock();
        if on {
            // Android may freeze the process before the lock's timer runs: the time out of
            // sight is weighed again as the app comes back.
            // Back from under the app's own sheet: `prompted` weighs that stop by its answer.
            let veiled = state.prompting && state.veiled.is_some() && state.veiled == state.hidden;
            if !veiled {
                let excused = state.excused.take();
                if let Some(hidden) = state.hidden.take()
                    && excused != Some(hidden)
                    && hidden.elapsed() >= Duration::from_secs(state.lock_after)
                {
                    self.lock(&mut state);
                }
            }
            let Some(since) = state.background.take() else {
                return;
            };
            // Android may freeze the process before the timer runs. In that case
            // discard the old grant before exposing the connection on resume.
            if since.elapsed() >= IDLE {
                self.suspend(&mut state);
            }
            if state.wanted && state.session.is_none() && state.status != "connecting" {
                self.retry(state.epoch, 0);
            }
        } else if state.background.is_none() {
            let since = Instant::now();
            state.background = Some(since);
            let weak = Arc::downgrade(self);
            thread::spawn(move || {
                thread::sleep(IDLE);
                if let Some(link) = weak.upgrade() {
                    link.expire_background(since);
                }
            });
        }
    }

    /// The app left the screen (another app, the lock screen): a write grant ends now, here and
    /// on the Mac, and the next one needs a new signature. A window that only lost focus (the
    /// system's own sheet for a signature) does not come through here.
    #[cfg_attr(not(mobile), allow(dead_code))]
    pub fn end_grant(self: &Arc<Self>) {
        let tab = {
            let mut state = self.state.lock();
            state.suspensions += 1;
            state.grant.take()
        };
        let Some(tab) = tab else {
            return;
        };
        (self.emit)(
            "link://ev",
            json!({"ev":"grant-end","data":{"tab":tab,"why":"off"}}),
        );
        let link = self.clone();
        thread::spawn(move || {
            let _ = link.call("tab.write", json!({"tab":tab,"on":false}), None);
        });
    }

    fn expire_background(&self, since: Instant) {
        let mut state = self.state.lock();
        if state.background == Some(since) {
            self.suspend(&mut state);
        }
    }

    fn suspend(&self, state: &mut State) {
        state.suspensions += 1;
        if state.pairing {
            // Wake the pairing reader so it can discard the temporary keys.
            if let Some(socket) = state.socket.take() {
                let _ = socket.shutdown(Shutdown::Both);
            }
        } else if state.wanted && !matches!(state.status, "off" | "locked") {
            state.close();
            state.status = state.rest();
            self.publish(state);
        }
    }

    /// How long the app may stay out of sight before it locks: 0, 60 or 300 seconds.
    pub fn set_lock_after(&self, seconds: u64) {
        self.state.lock().lock_after = if matches!(seconds, 60 | 300) { seconds } else { 0 };
    }

    /// The app went out of sight (the activity stopped: another app, home, the screen off; never
    /// a dialog or the system's own sheet over it). It locks now or once `lock_after` has passed.
    /// The activity itself calls its two halves apart (`stopped`, then `hide` off its thread).
    #[cfg(test)]
    pub fn hidden(self: &Arc<Self>) {
        if let Some(since) = self.stopped() {
            self.hide(since);
        }
    }

    /// When the activity stopped, written down on the activity's own thread before anything
    /// else runs, so a return that comes at once is always weighed after it. Only the state's
    /// lock is taken and nothing is published.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub fn stopped(&self) -> Option<Instant> {
        Self::stop(&mut self.state.lock())
    }

    /// `stopped` for the activity's own thread, which never waits long: while the state is held
    /// (a pairing's record written to disk), `Err`, and the caller writes the stop down off its
    /// thread instead.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub(crate) fn try_stopped(&self) -> std::result::Result<Option<Instant>, ()> {
        let mut state = self.state.try_lock_for(Duration::from_millis(50)).ok_or(())?;
        Ok(Self::stop(&mut state))
    }

    fn stop(state: &mut State) -> Option<Instant> {
        if state.hidden.is_some() {
            return None;
        }
        let since = Instant::now();
        state.hidden = Some(since);
        if state.prompting {
            state.veiled = Some(since);
        }
        Some(since)
    }

    /// Runs `ask`, which may put the app's own sheet up. A stop that comes meanwhile may be the
    /// sheet's own page over the app: an answer given is the user before the phone, so that stop
    /// locks nothing once the app is back; with none given it counts like any other.
    fn prompted<T>(self: &Arc<Self>, ask: impl FnOnce() -> Result<T>) -> Result<T> {
        self.state.lock().prompting = true;
        let answer = ask();
        let mut state = self.state.lock();
        state.prompting = false;
        let Some(since) = state.veiled.take().filter(|since| state.hidden == Some(*since)) else {
            return answer;
        };
        let back = state.background.is_none();
        if answer.is_ok() {
            if back {
                state.hidden = None;
            } else {
                // The return follows the answer at once; one that doesn't come is the app left.
                state.excused = Some(since);
                self.lock_unless_back(since, RETURN);
            }
        } else if back {
            state.hidden = None;
            if since.elapsed() >= Duration::from_secs(state.lock_after) {
                self.lock(&mut state);
            }
        } else {
            drop(state);
            self.hide(since);
        }
        answer
    }

    /// Locks after `wait`, unless the app came back from the stop at `since` meanwhile.
    fn lock_unless_back(self: &Arc<Self>, since: Instant, wait: Duration) {
        let weak = Arc::downgrade(self);
        thread::spawn(move || {
            thread::sleep(wait);
            if let Some(link) = weak.upgrade() {
                let mut state = link.state.lock();
                if state.hidden == Some(since) {
                    link.lock(&mut state);
                }
            }
        });
    }

    /// The lock that follows a stop: now, or once `lock_after` has passed. A return that came
    /// meanwhile has weighed the time away itself (`foreground`), and nothing is left to do.
    #[cfg_attr(not(target_os = "android"), allow(dead_code))]
    pub fn hide(self: &Arc<Self>, since: Instant) {
        let mut state = self.state.lock();
        if state.hidden != Some(since) {
            return;
        }
        let mut after = Duration::from_secs(state.lock_after);
        if state.prompting && state.veiled == Some(since) {
            // The sheet's own answer weighs it (`prompted`), unless none comes for long.
            after = after.max(SHEET);
        }
        if after.is_zero() {
            self.lock(&mut state);
            return;
        }
        drop(state);
        self.lock_unless_back(since, after);
    }

    /// The app's lock: the pairing key leaves memory and the connection closes. Only the
    /// system's sheet opens it again.
    fn lock(&self, state: &mut State) {
        state.held = None;
        if state.pairing {
            state.lock_due = true;
            return;
        }
        if state.record.is_none() || state.status == "locked" {
            return;
        }
        state.close();
        state.wanted = false;
        state.failures = 0;
        state.status = "locked";
        self.publish(state);
    }
}
