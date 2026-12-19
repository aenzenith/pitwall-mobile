//! The news line (`noise::MODE_NEWS`): what the push service asks the Mac after a wake, only while
//! the user let the lock screen name projects. It runs in the service, with no page and no Tauri:
//! of the pairing's record it reads where the Mac is and the Mac's key alone, dials with the news
//! key (a key of its own, never the daily line's, which needs the user's fingerprint), asks
//! `notice.recent` once and gives back what came, each notice's project, event and time. One
//! deadline holds the whole of it.
#![cfg_attr(not(target_os = "android"), allow(dead_code))]

use pitwall_link::{noise, unb64};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    io::{self, Read, Write},
    net::{Shutdown, SocketAddr, TcpStream, ToSocketAddrs},
    path::Path,
    time::{Duration, Instant},
};
use zeroize::Zeroize;

/// How long a wake may wait for the Mac's answer, dialing included.
pub const BUDGET: Duration = Duration::from_secs(8);

/// A notice's project is shown as a title: one plain line, cut.
const NAME: usize = 120;

/// Of `mac.json` (`link::Record`), where the Mac is and its key: nothing else is read.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Mac {
    mac_key: String,
    hosts: Vec<String>,
    port: u16,
}

// Every read and write waits only until the one deadline.
struct Until<'a>(&'a TcpStream, Instant);

impl Until<'_> {
    fn left(&self) -> io::Result<Duration> {
        self.1
            .checked_duration_since(Instant::now())
            .filter(|t| !t.is_zero())
            .ok_or(io::ErrorKind::TimedOut.into())
    }
}

impl Read for Until<'_> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.0.set_read_timeout(Some(self.left()?))?;
        (&mut &*self.0).read(buf)
    }
}

impl Write for Until<'_> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.0.set_write_timeout(Some(self.left()?))?;
        (&mut &*self.0).write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        (&mut &*self.0).flush()
    }
}

/// The notices the Mac holds after `since` (the Mac's clock, in ms), as `{notices, now}`; None when
/// the Mac can't be reached, won't answer this key or the deadline passes.
pub fn recent(dir: &Path, key: &[u8; 32], since: u64, budget: Duration) -> Option<Value> {
    let deadline = Instant::now() + budget;
    let mac: Mac = serde_json::from_slice(&std::fs::read(dir.join("mac.json")).ok()?).ok()?;
    let mac_key: [u8; 32] = unb64(&mac.mac_key)?.try_into().ok()?;
    let mut local = noise::Keypair {
        private: *key,
        public: [0; 32],
    };
    let mut answer = None;
    // Every address in turn while the deadline lasts: one the Mac drops (its path there is off)
    // doesn't end it, the next path may be let in.
    'hosts: for host in &mac.hosts {
        let Ok(addresses) = (host.as_str(), mac.port).to_socket_addrs() else {
            continue;
        };
        for address in addresses {
            if Instant::now() >= deadline {
                break 'hosts;
            }
            if let Some(data) = ask(address, &local, &mac_key, since, deadline) {
                answer = Some(data);
                break 'hosts;
            }
        }
    }
    local.private.zeroize();
    answer.and_then(|data| clean(&data))
}

/// One try at `address`: the Mac's data, or None (not reached, dropped or past the deadline).
fn ask(address: SocketAddr, local: &noise::Keypair, mac: &[u8; 32], since: u64, deadline: Instant) -> Option<Value> {
    let left = deadline.checked_duration_since(Instant::now())?;
    let socket = TcpStream::connect_timeout(&address, left.min(Duration::from_secs(4))).ok()?;
    let answer = (|| {
        let _ = socket.set_nodelay(true);
        let mut line = Until(&socket, deadline);
        let mut hand = noise::Hand::news_initiator(local, mac).ok()?;
        line.write_all(&[noise::MODE_NEWS]).ok()?;
        hand.write(&mut line, b"{}").ok()?;
        hand.read(&mut line).ok()?;
        let (mut tx, mut rx, _) = hand.finish().ok()?;
        let request = json!({"id": 1, "verb": "notice.recent", "args": {"since": since}});
        tx.send(&mut line, &serde_json::to_vec(&request).ok()?).ok()?;
        let reply: Value = serde_json::from_slice(&rx.recv(&mut line).ok()?).ok()?;
        (reply["id"] == 1 && reply["ok"] == true).then(|| reply["data"].clone())
    })();
    let _ = socket.shutdown(Shutdown::Both);
    answer
}

/// The answer as the service may show it: an event's word as the channel names it, a project's
/// name as one plain line, at most twenty, nothing else carried.
fn clean(data: &Value) -> Option<Value> {
    let now = data["now"].as_u64()?;
    let notices: Vec<Value> = data["notices"]
        .as_array()?
        .iter()
        .filter_map(|notice| {
            let event = notice["event"].as_str()?;
            if event.is_empty() || event.len() > 40 || !event.bytes().all(|b| b.is_ascii_lowercase() || b == b'-') {
                return None;
            }
            let project = notice["project"].as_str().map(plain).filter(|name| !name.is_empty());
            Some(json!({"project": project, "event": event, "at": notice["at"].as_u64()?}))
        })
        .take(20)
        .collect();
    Some(json!({"notices": notices, "now": now}))
}

fn plain(text: &str) -> String {
    let line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let line = line.split_whitespace().collect::<Vec<_>>().join(" ");
    line.chars().take(NAME).collect()
}

/// `com.aenzenith.pitwall.NewsLine.recent(dir, key, since)`: the push service's way in. The JSON
/// of `recent`, or null.
#[cfg(target_os = "android")]
mod android {
    use jni::{
        JNIEnv,
        objects::{JByteArray, JClass, JString},
        sys::{jlong, jstring},
    };
    use std::path::Path;
    use zeroize::Zeroize;

    #[unsafe(no_mangle)]
    pub extern "system" fn Java_com_aenzenith_pitwall_NewsLine_recent<'local>(
        mut env: JNIEnv<'local>,
        _class: JClass<'local>,
        dir: JString<'local>,
        key: JByteArray<'local>,
        since: jlong,
    ) -> jstring {
        let work = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let dir: String = env.get_string(&dir).ok()?.into();
            let mut bytes = env.convert_byte_array(&key).ok()?;
            let key: Option<[u8; 32]> = bytes.as_slice().try_into().ok();
            bytes.zeroize();
            let mut key = key?;
            let answer = super::recent(Path::new(&dir), &key, since.max(0) as u64, super::BUDGET);
            key.zeroize();
            answer.map(|data| data.to_string())
        }));
        match work {
            Ok(Some(text)) => env
                .new_string(text)
                .map(|text| text.into_raw())
                .unwrap_or(std::ptr::null_mut()),
            _ => std::ptr::null_mut(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use pitwall_link::{b64, wire};
    use std::{io::BufReader, net::TcpListener, thread};

    fn record(dir: &Path, mac: &noise::Keypair, port: u16) {
        let record = json!({
            "mac": "Mac", "macKey": b64(&mac.public), "hosts": ["127.0.0.1"], "port": port,
            "device": "d1", "noiseWrapped": "never read"
        });
        std::fs::write(dir.join("mac.json"), record.to_string()).unwrap();
    }

    /// A Mac's news end that answers one `notice.recent` with `notices`, and hands back the key it
    /// saw and the request it got.
    fn mac_end(mac: noise::Keypair, notices: Value) -> (u16, thread::JoinHandle<([u8; 32], Value)>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let end = thread::spawn(move || {
            let (socket, _) = listener.accept().unwrap();
            let mut input = BufReader::new(socket.try_clone().unwrap());
            let mut output = socket;
            assert_eq!(noise::read_mode(&mut input).unwrap(), noise::MODE_NEWS);
            let mut hand = noise::Hand::news_responder(&mac).unwrap();
            hand.read(&mut input).unwrap();
            let remote = hand.remote().unwrap();
            hand.write(&mut output, b"{}").unwrap();
            let (mut tx, mut rx, _): (wire::Sender, wire::Receiver, _) = hand.finish().unwrap();
            let request: Value = serde_json::from_slice(&rx.recv(&mut input).unwrap()).unwrap();
            let reply = json!({"id": request["id"], "ok": true, "data": {"notices": notices, "now": 5000}});
            tx.send(&mut output, &serde_json::to_vec(&reply).unwrap()).unwrap();
            (remote, request)
        });
        (port, end)
    }

    #[test]
    fn asks_the_mac_with_the_news_key_and_keeps_only_what_it_may_show() {
        let dir = tempfile::tempdir().unwrap();
        let mac = noise::keypair().unwrap();
        let phone = noise::keypair().unwrap();
        let notices = json!([
            {"project": "pitwall\u{7}\n  site", "event": "claude-asking", "at": 4000, "extra": "never"},
            {"project": null, "event": "fuel-high", "at": 4100},
            {"project": "x", "event": "Not An Event", "at": 4200},
        ]);
        let (port, end) = mac_end(noise::Keypair { private: mac.private, public: mac.public }, notices);
        record(dir.path(), &mac, port);
        let answer = recent(dir.path(), &phone.private, 1234, Duration::from_secs(5)).unwrap();
        let (remote, request) = end.join().unwrap();
        // The Mac saw the news key, and was asked for what came after the cursor.
        assert_eq!(remote, phone.public);
        assert_eq!(request["verb"], "notice.recent");
        assert_eq!(request["args"]["since"], 1234);
        assert_eq!(answer["now"], 5000);
        assert_eq!(
            answer["notices"],
            json!([
                {"project": "pitwall site", "event": "claude-asking", "at": 4000},
                {"project": null, "event": "fuel-high", "at": 4100},
            ])
        );
    }

    #[test]
    fn a_path_the_mac_drops_moves_on_to_the_next() {
        let dir = tempfile::tempdir().unwrap();
        let mac = noise::keypair().unwrap();
        let phone = noise::keypair().unwrap();
        // The first path (here 127.0.0.1) takes the line and drops it, as the Mac does on a path
        // that is off; the second (::1, the same port) answers.
        let (first, port) = loop {
            let first = TcpListener::bind("127.0.0.1:0").unwrap();
            let port = first.local_addr().unwrap().port();
            if TcpListener::bind(("::1", port)).is_ok() {
                break (first, port);
            }
        };
        let dropped = thread::spawn(move || {
            let (socket, _) = first.accept().unwrap();
            drop(socket);
        });
        let second = TcpListener::bind(("::1", port)).unwrap();
        let mac_key = noise::Keypair { private: mac.private, public: mac.public };
        let answering = thread::spawn(move || {
            let (socket, _) = second.accept().unwrap();
            let mut input = BufReader::new(socket.try_clone().unwrap());
            let mut output = socket;
            assert_eq!(noise::read_mode(&mut input).unwrap(), noise::MODE_NEWS);
            let mut hand = noise::Hand::news_responder(&mac_key).unwrap();
            hand.read(&mut input).unwrap();
            hand.write(&mut output, b"{}").unwrap();
            let (mut tx, mut rx, _) = hand.finish().unwrap();
            let request: Value = serde_json::from_slice(&rx.recv(&mut input).unwrap()).unwrap();
            let reply = json!({"id": request["id"], "ok": true, "data": {"notices": [], "now": 7}});
            tx.send(&mut output, &serde_json::to_vec(&reply).unwrap()).unwrap();
        });
        let record = json!({"macKey": b64(&mac.public), "hosts": ["127.0.0.1", "::1"], "port": port});
        std::fs::write(dir.path().join("mac.json"), record.to_string()).unwrap();
        let answer = recent(dir.path(), &phone.private, 0, Duration::from_secs(5)).unwrap();
        assert_eq!(answer["now"], 7);
        dropped.join().unwrap();
        answering.join().unwrap();
    }

    #[test]
    fn a_silent_or_absent_mac_is_none_within_the_deadline() {
        let dir = tempfile::tempdir().unwrap();
        let mac = noise::keypair().unwrap();
        let phone = noise::keypair().unwrap();
        // No pairing: nothing to ask.
        assert!(recent(dir.path(), &phone.private, 0, Duration::from_secs(1)).is_none());
        // A Mac that takes the line and never answers: the deadline ends it.
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        record(dir.path(), &mac, listener.local_addr().unwrap().port());
        let held = thread::spawn(move || {
            let (socket, _) = listener.accept().unwrap();
            thread::sleep(Duration::from_millis(1500));
            drop(socket);
        });
        let started = Instant::now();
        assert!(recent(dir.path(), &phone.private, 0, Duration::from_millis(600)).is_none());
        assert!(started.elapsed() < Duration::from_millis(1400));
        held.join().unwrap();
    }
}
