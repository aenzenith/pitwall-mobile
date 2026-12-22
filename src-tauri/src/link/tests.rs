use super::*;
use p256::{
    ecdsa::{Signature, SigningKey, signature::Signer},
    pkcs8::EncodePublicKey,
};
use std::{
    net::TcpListener,
    os::unix::fs::PermissionsExt,
    sync::atomic::{AtomicBool, AtomicUsize, Ordering},
};

#[derive(Clone, Default)]
struct SoftwareKeys {
    // Only a token reaches the file. Reopening the client needs the same fake Keystore.
    secret: Arc<Mutex<Option<String>>>,
    unlocked: bool,
    // The app lock's sheets shown, and whether the next one is dismissed.
    sheets: Arc<AtomicUsize>,
    dismiss: Arc<AtomicBool>,
    // The phone's own screen lock was taken off after pairing.
    insecure: Arc<AtomicBool>,
    during: During,
}

impl SoftwareKeys {
    fn signing(&self) -> SigningKey {
        SigningKey::from_slice(&[7; 32]).unwrap()
    }
}

/// What happens to the app while a sheet is up.
type During = Arc<Mutex<Option<Box<dyn Fn() + Send>>>>;

impl Keys for SoftwareKeys {
    fn secure(&self) -> Result<bool> {
        Ok(self.unlocked && !self.insecure.load(Ordering::SeqCst))
    }
    fn create(&self) -> Result<String> {
        Ok(b64(self
            .signing()
            .verifying_key()
            .to_public_key_der()
            .unwrap()
            .as_bytes()))
    }
    fn wrap(&self, data: &str) -> Result<String> {
        *self.secret.lock() = Some(data.into());
        Ok(b64(b"wrapped"))
    }
    fn unwrap(&self, blob: &str, _: &str) -> Result<String> {
        assert_eq!(blob, b64(b"wrapped"));
        Ok(self.secret.lock().clone().unwrap())
    }
    fn unlock(&self, _: &str) -> Result<()> {
        self.sheets.fetch_add(1, Ordering::SeqCst);
        if let Some(during) = self.during.lock().as_ref() {
            during();
        }
        if self.dismiss.load(Ordering::SeqCst) {
            return Err(error("cancelled"));
        }
        Ok(())
    }
    fn sign(&self, bytes: &[u8], _: &str, subtitle: &str) -> Result<String> {
        if subtitle == "cancel" {
            return Err(error("cancelled"));
        }
        let sig: Signature = self.signing().sign(bytes);
        Ok(b64(sig.to_der().as_bytes()))
    }
    fn delete(&self) -> Result<()> {
        self.secret.lock().take();
        Ok(())
    }
}

struct Mac {
    listener: TcpListener,
    key: noise::Keypair,
    qr: Qr,
}

fn mac() -> Mac {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let key = noise::keypair().unwrap();
    let qr = Qr {
        v: 1,
        mac: "Mac".into(),
        key: b64(&key.public),
        psk: b64(&pitwall_link::random32()),
        pair: "p".into(),
        port: listener.local_addr().unwrap().port(),
        hosts: vec!["127.0.0.1".into()],
        exp: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs()
            + 120,
    };
    Mac { listener, key, qr }
}

struct Peer {
    socket: TcpStream,
    tx: wire::Sender,
    rx: wire::Receiver,
    hash: [u8; 32],
    phone: [u8; 32],
    payload: Value,
}

impl Peer {
    fn send(&mut self, value: Value) {
        self.tx
            .send(&mut self.socket, value.to_string().as_bytes())
            .unwrap();
    }
    fn recv(&mut self) -> Value {
        serde_json::from_slice(&self.rx.recv(&mut self.socket).unwrap()).unwrap()
    }

    fn signed(&mut self, public: &[u8], id: u64, verb: &str) {
        let msg = self.recv();
        assert_eq!(msg["id"], id);
        assert_eq!(msg["verb"], verb);
        let bytes = act::act_bytes("dev", &self.hash, id, verb, &msg["args"]);
        assert!(act::verify(
            public,
            &bytes,
            &unb64(msg["sig"].as_str().unwrap()).unwrap()
        ));
        self.send(json!({"id":id,"ok":true,"data":"done"}));
    }
}

impl Mac {
    fn accept(&self, pair: bool) -> Peer {
        let (mut socket, _) = self.listener.accept().unwrap();
        socket
            .set_read_timeout(Some(Duration::from_secs(5)))
            .unwrap();
        let mode = noise::read_mode(&mut socket).unwrap();
        assert_eq!(
            mode,
            if pair {
                noise::MODE_PAIR
            } else {
                noise::MODE_DAILY
            }
        );
        let psk = if pair { self.qr.psk() } else { None };
        let mut hand = noise::Hand::responder(psk.as_ref(), &self.key).unwrap();
        let payload = serde_json::from_slice(&hand.read(&mut socket).unwrap()).unwrap();
        let phone = hand.remote().unwrap();
        hand.write(&mut socket, br#"{"mac":"Mac"}"#).unwrap();
        let (tx, rx, hash) = hand.finish().unwrap();
        let mut peer = Peer {
            socket,
            tx,
            rx,
            hash,
            phone,
            payload,
        };
        if pair {
            assert_eq!(peer.recv(), json!({"t":"pair-ready"}));
        } else {
            assert_eq!(
                peer.payload,
                json!({"kind":"hello","device":"dev","app":APP})
            );
            assert_eq!(
                peer.recv(),
                json!({"id":1,"verb":"hello","args":{"app":APP,"proto":PROTO}})
            );
            peer.send(json!({"id":1,"ok":true,"data":{"mac":"Mac","level":"manage","terminal":"write","shells":true,"grant":{"idle":5,"max":30},"lang":"tr"}}));
        }
        peer
    }
}

type Events = mpsc::Receiver<(&'static str, Value)>;

fn client(dir: &tempfile::TempDir, keys: SoftwareKeys) -> (Arc<Link>, Events) {
    let (tx, rx) = mpsc::channel();
    let link = Link::new(dir.path().into(), keys, move |name, data| {
        let _ = tx.send((name, data));
    })
    .unwrap();
    (link, rx)
}

fn event(events: &Events, name: &str) -> Value {
    loop {
        let (topic, data) = events.recv_timeout(Duration::from_secs(5)).unwrap();
        if topic == name {
            return data;
        }
    }
}

#[test]
fn pair_reopen_connect_and_sign() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let (tx, rx) = mpsc::channel();
    let server = thread::spawn(move || {
        let mut pair = mac.accept(true);
        assert_eq!(pair.payload["name"], "Pixel");
        assert_eq!(pair.payload["lock"], true);
        assert_eq!(pair.payload["pair"], "p");
        let public = unb64(pair.payload["act"].as_str().unwrap()).unwrap();
        tx.send(noise::sas(&pair.hash)).unwrap();
        pair.send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));

        let mut daily = mac.accept(false);
        assert_eq!(daily.phone, pair.phone);
        daily.send(json!({"ev":"ping"}));
        daily.send(json!({"ev":"view","data":{"seq":42}}));
        // A cancelled act never arrives, ping has no reply, and a signed act's id stands a
        // gap above the next one so that calls can go on while its sheet is open.
        let gap = transport::SIGN_GAP;
        daily.signed(&public, gap + 2, "server.start");
        let first = daily.recv();
        let second = daily.recv();
        assert_eq!(
            (first["id"].as_u64(), second["id"].as_u64()),
            (Some(gap + 3), Some(gap + 4))
        );
        for call in [second, first] {
            assert!(call.get("sig").is_none());
            daily.send(json!({"id":call["id"],"ok":true,"data":call["verb"]}));
        }
        assert_eq!(daily.recv()["id"], gap + 5);
        daily.send(json!({"id":gap + 5,"ok":false,"err":"gone","msg":"Missing tab"}));
        daily.signed(&public, 2 * gap + 6, "unpair");
    });
    let pair = link.pair(&code, "Pixel").unwrap();
    assert_eq!(pair["sas"], rx.recv().unwrap());
    assert_eq!(
        event(&events, "link://paired"),
        json!({"ok":true,"level":"manage","terminal":"write"})
    );
    let file = dir.path().join("mac.json");
    assert_eq!(file.metadata().unwrap().permissions().mode() & 0o777, 0o600);
    let saved: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    assert_eq!(saved["noiseWrapped"], b64(b"wrapped"));
    assert_eq!(saved.as_object().unwrap().len(), 6);
    drop(link);
    let (link, events) = client(&dir, keys.clone());
    let state = link.connect().unwrap();
    assert_eq!(state["hello"]["level"], "manage");
    assert_eq!(state["status"], "up");
    assert_eq!(
        event(&events, "link://ev"),
        json!({"ev":"view","data":{"seq":42}})
    );
    let args = json!({"project":"p", "nested":{"z":1,"a":2}});
    assert_eq!(
        link.call("server.start", args.clone(), Some("cancel"))
            .unwrap_err()
            .err,
        "cancelled"
    );
    assert_eq!(
        link.call("server.start", args, Some("p"))
            .unwrap(),
        "done"
    );
    thread::scope(|scope| {
        for verb in ["view.sub", "tabs.list"] {
            let link = &link;
            scope.spawn(move || assert_eq!(link.call(verb, json!({}), None).unwrap(), verb));
        }
    });
    let err = link.call("tab.watch", json!({}), None).unwrap_err();
    assert_eq!(
        (err.err.as_str(), err.msg.as_str()),
        ("gone", "Missing tab")
    );
    link.forget().unwrap();
    server.join().unwrap();
    assert!(!file.exists() && keys.secret.lock().is_none());
    assert_eq!(link.snapshot()["paired"], false);
}

#[test]
fn pairing_guards_refusal_and_cancel() {
    let dir = tempfile::tempdir().unwrap();
    let mut mac = mac();
    let (locked, _) = client(&dir, SoftwareKeys::default());
    assert_eq!(
        locked.pair(&mac.qr.encode(), "p").unwrap_err().err,
        "no-lock"
    );
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let code = mac.qr.encode();
    mac.qr.exp = 0;
    assert_eq!(link.pair(&mac.qr.encode(), "p").unwrap_err().err, "expired");
    assert_eq!(link.pair("invalid", "p").unwrap_err().err, "bad-qr");
    let server = thread::spawn(move || {
        mac.accept(true).send(json!({"ev":"refused"}));
        let mut peer = mac.accept(true);
        assert!(peer.rx.recv(&mut peer.socket).is_err());
    });
    link.pair(&code, "p").unwrap();
    assert_eq!(event(&events, "link://paired"), json!({"ok":false,"reason":"refused"}));
    link.pair(&code, "p").unwrap();
    link.cancel_pair().unwrap();
    server.join().unwrap();
    assert!(keys.secret.lock().is_none());
    assert!(!link.path.exists());
}

#[test]
fn background_resume_and_two_daily_drops() {
    let dir = tempfile::tempdir().unwrap();
    let (link, events) = client(
        &dir,
        SoftwareKeys {
            unlocked: true,
            ..Default::default()
        },
    );
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        let mut peer = mac.accept(false);
        assert!(peer.rx.recv(&mut peer.socket).is_err());
        for _ in 0..2 {
            let (mut socket, _) = mac.listener.accept().unwrap();
            assert_eq!(noise::read_mode(&mut socket).unwrap(), noise::MODE_DAILY);
            wire::read_frame(&mut socket).unwrap();
        }
    });
    link.pair(&code, "p").unwrap();
    event(&events, "link://paired");
    link.connect().unwrap();
    link.foreground(false);
    let since = link.state.lock().background.unwrap();
    link.foreground(true);
    link.expire_background(since);
    assert_eq!(link.snapshot()["status"], "up");
    link.foreground(false);
    let since = link.state.lock().background.unwrap();
    link.expire_background(since);
    assert_eq!(link.snapshot()["status"], "off");
    link.foreground(true);
    // Two drops after our first message prove nothing: the record stays and the retry is slow.
    while event(&events, "link://state")["status"] != "unsure" {}
    assert!(link.state.lock().wanted);
    assert!(link.path.exists());
    server.join().unwrap();
}

#[test]
fn a_dropped_call_fails_and_the_next_session_starts_fresh() {
    let dir = tempfile::tempdir().unwrap();
    let (link, events) = client(
        &dir,
        SoftwareKeys {
            unlocked: true,
            ..Default::default()
        },
    );
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        let mut first = mac.accept(false);
        assert_eq!(first.recv()["id"], 2);
        drop(first);
        let mut next = mac.accept(false);
        let request = next.recv();
        assert_eq!(request["id"], 2);
        assert_eq!(request["verb"], "tabs.list");
        next.send(json!({"id":2,"ok":true,"data":[]}));
        assert!(next.rx.recv(&mut next.socket).is_err());
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    link.connect().unwrap();
    assert_eq!(
        link.call("view.sub", json!({}), None).unwrap_err().err,
        "lost"
    );
    while event(&events, "link://state")["status"] != "lost" {}
    assert_eq!(event(&events, "link://state")["status"], "connecting");
    assert_eq!(event(&events, "link://state")["status"], "up");
    assert_eq!(link.call("tabs.list", json!({}), None).unwrap(), json!([]));
    link.disconnect();
    link.foreground(false);
    link.foreground(true);
    assert!(!link.state.lock().wanted);
    server.join().unwrap();
}

#[test]
fn an_authenticated_revoked_forgets_the_pairing_and_a_grant_ends_with_the_screen() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let (go, wait) = mpsc::channel::<()>();
    let server = thread::spawn(move || {
        let mut pair = mac.accept(true);
        let public = unb64(pair.payload["act"].as_str().unwrap()).unwrap();
        pair.send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        let mut daily = mac.accept(false);
        let gap = transport::SIGN_GAP;
        daily.signed(&public, gap + 2, "tab.write");
        let input = daily.recv();
        assert_eq!((input["verb"].as_str(), input["args"]["tab"].as_u64()), (Some("tab.input"), Some(5)));
        daily.send(json!({"id":input["id"],"ok":true,"data":{}}));
        // The phone went to the background: the grant ends there and then, unsigned.
        let off = daily.recv();
        assert_eq!((off["verb"].as_str(), off["args"]["on"].as_bool()), (Some("tab.write"), Some(false)));
        assert!(off.get("sig").is_none());
        daily.send(json!({"id":off["id"],"ok":true,"data":{}}));
        wait.recv().unwrap();
        daily.send(json!({"ev":"revoked"}));
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    link.connect().unwrap();
    // No grant, no keys: nothing leaves the phone.
    let keys_args = json!({"tab":5,"data":"x"});
    assert_eq!(link.call("tab.input", keys_args.clone(), None).unwrap_err().err, "grant");
    link.call("tab.write", json!({"tab":5,"on":true}), Some("p")).unwrap();
    link.call("tab.input", keys_args.clone(), None).unwrap();
    link.end_grant();
    link.foreground(false);
    assert_eq!(
        event(&events, "link://ev"),
        json!({"ev":"grant-end","data":{"tab":5,"why":"off"}})
    );
    assert_eq!(link.call("tab.input", keys_args, None).unwrap_err().err, "grant");
    link.foreground(true);
    go.send(()).unwrap();
    // The Mac's own authenticated word removes the pairing here too.
    while event(&events, "link://state")["status"] != "revoked" {}
    let state = link.snapshot();
    assert_eq!((state["paired"].clone(), state["status"].clone()), (json!(false), json!("revoked")));
    assert!(!link.path.exists());
    let until = Instant::now() + Duration::from_secs(5);
    while keys.secret.lock().is_some() && Instant::now() < until {
        thread::sleep(Duration::from_millis(20));
    }
    assert!(keys.secret.lock().is_none());
    server.join().unwrap();
}

/// Against the Mac's own door (`pitwall` worktree, `core::phone::door_tests::serves_a_real_phone`),
/// run by hand: pairs with the QR it wrote, comes in daily, reads and acts as the app does.
#[test]
#[ignore]
fn against_a_real_mac() {
    let shared = PathBuf::from(std::env::var("PW_E2E_DIR").unwrap_or_else(|_| "/tmp/pw-e2e".into()));
    let deadline = Instant::now() + Duration::from_secs(30);
    let code = loop {
        if let Ok(code) = fs::read_to_string(shared.join("qr.txt")) {
            break code;
        }
        assert!(Instant::now() < deadline, "no QR from the Mac");
        thread::sleep(Duration::from_millis(100));
    };
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let pair = link.pair(&code, "E2E Pixel").unwrap();
    let paired = loop {
        let (topic, data) = events.recv_timeout(Duration::from_secs(20)).unwrap();
        if topic == "link://paired" {
            break data;
        }
    };
    eprintln!("pair {pair} paired {paired}");
    assert_eq!(paired["ok"], true);
    assert_eq!(
        pair["sas"].as_str().unwrap(),
        fs::read_to_string(shared.join("sas.txt")).unwrap()
    );
    let state = link.connect().unwrap();
    eprintln!("hello {}", state["hello"]);
    assert_eq!(state["hello"]["level"], "manage");
    let view = link.call("view.sub", json!({}), None).unwrap();
    eprintln!("view {}", view);
    let project = view["projects"][0]["key"].as_str().unwrap().to_string();
    for (verb, args) in [
        ("project.get", json!({"project": project})),
        ("board.list", json!({"project": project})),
        ("fuel.get", json!({})),
        ("day.get", json!({})),
        ("laps.list", json!({})),
        ("tabs.list", json!({"project": project})),
        ("ping", json!({})),
    ] {
        let reply = link.call(verb, args, None);
        eprintln!("{verb} {:?}", reply.as_ref().map(|value| value.to_string().chars().take(200).collect::<String>()));
        assert!(reply.is_ok(), "{verb}: {:?}", reply.err().map(|err| (err.err, err.msg)));
    }
    // An act unsigned is refused; signed, it lands on the board.
    let refused = link
        .call("card.add", json!({"project": project, "title": "Unsigned"}), None)
        .unwrap_err();
    assert_eq!(refused.err, "sig");
    let added = link.call(
        "card.add",
        json!({"project": project, "title": "From the phone", "note": "E2E"}),
        Some("paddock"),
    );
    eprintln!("card.add {:?}", added.as_ref().map(|value| value.to_string()));
    assert!(added.is_ok());
    let cards = link.call("board.list", json!({"project": project}), None).unwrap();
    assert!(cards.to_string().contains("From the phone"));
    link.forget().unwrap();
}

#[test]
fn the_app_starts_locked_and_holds_the_key_only_while_open() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        // Right after pairing, and each time the lock was opened again.
        for _ in 0..3 {
            let mut peer = mac.accept(false);
            assert!(peer.rx.recv(&mut peer.socket).is_err());
        }
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    // The pairing's own key is held: the first connection needs no second sheet.
    link.connect().unwrap();
    assert_eq!(keys.sheets.load(Ordering::SeqCst), 0);

    // Out of sight with "at once": the key leaves memory and the connection closes.
    link.hidden();
    assert_eq!(link.snapshot()["status"], "locked");
    assert!(link.state.lock().held.is_none());
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "locked");

    // A dismissed sheet leaves it locked, and nothing is retried or dialed.
    keys.dismiss.store(true, Ordering::SeqCst);
    assert_eq!(link.connect().unwrap_err().err, "cancelled");
    assert_eq!(link.snapshot()["status"], "locked");
    assert!(!link.state.lock().wanted);
    keys.dismiss.store(false, Ordering::SeqCst);
    assert_eq!(link.connect().unwrap()["status"], "up");
    assert_eq!(keys.sheets.load(Ordering::SeqCst), 2);

    // With a minute's grace a short trip away keeps it open...
    link.set_lock_after(60);
    link.hidden();
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "up");
    // ...and a longer one locks it as it comes back, even when the timer never ran.
    link.hidden();
    link.state.lock().hidden = Instant::now().checked_sub(Duration::from_secs(61));
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "locked");

    // A new start of the app is locked too, whatever was open before.
    link.set_lock_after(7);
    assert_eq!(link.state.lock().lock_after, 0);
    link.connect().unwrap();
    assert_eq!(keys.sheets.load(Ordering::SeqCst), 3);
    link.disconnect();
    drop(link);
    let (again, _) = client(&dir, keys.clone());
    assert_eq!(again.snapshot()["status"], "locked");
    server.join().unwrap();
}

#[test]
fn a_lock_that_falls_due_while_pairing_leaves_the_new_pairing_locked() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let (go, wait) = mpsc::channel::<()>();
    let server = thread::spawn(move || {
        let mut peer = mac.accept(true);
        // The Mac waits for the user's confirmation while the phone leaves the screen.
        wait.recv().unwrap();
        peer.send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        let mut daily = mac.accept(false);
        assert!(daily.rx.recv(&mut daily.socket).is_err());
    });
    link.pair(&code, "Pixel").unwrap();
    // Out of sight with "at once", and back before the Mac confirmed.
    link.hidden();
    link.foreground(true);
    go.send(()).unwrap();
    assert_eq!(event(&events, "link://paired")["ok"], true);
    assert_eq!(link.snapshot()["status"], "locked");
    assert!(link.state.lock().held.is_none());
    // The record is saved, and only the system's sheet opens it.
    assert!(link.path.exists());
    link.connect().unwrap();
    assert_eq!(keys.sheets.load(Ordering::SeqCst), 1);
    link.disconnect();
    server.join().unwrap();
}

#[test]
fn a_phone_without_its_screen_lock_lets_the_held_key_go() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    server.join().unwrap();
    assert!(link.state.lock().held.is_some());
    // The screen lock goes: the next attempt fails, and the key held goes with it.
    keys.insecure.store(true, Ordering::SeqCst);
    assert_eq!(link.connect().unwrap_err().err, "no-lock");
    assert!(link.state.lock().held.is_none());
    assert_eq!(link.snapshot()["status"], "locked");
}

#[test]
fn a_stop_is_weighed_in_order_with_the_return_that_follows() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    server.join().unwrap();

    // With a minute's grace, the lock's own work coming after the return does nothing: no
    // timer is left to lock the app on screen a minute later.
    link.set_lock_after(60);
    let since = link.stopped().unwrap();
    link.foreground(true);
    link.hide(since);
    assert!(link.state.lock().hidden.is_none());
    assert!(link.state.lock().held.is_some());

    // With "at once", the return itself locks, whichever comes first.
    link.set_lock_after(0);
    let since = link.stopped().unwrap();
    link.foreground(true);
    assert!(link.state.lock().held.is_none());
    link.hide(since);
    assert_eq!(link.snapshot()["status"], "locked");
}

/// Android 9 and 10 ask for the screen lock on a page of the system's, which stops the app as
/// leaving it does: that stop locks nothing once the lock was given, and everything when it wasn't.
#[test]
fn a_stop_under_the_apps_own_sheet_is_weighed_by_its_answer() {
    let dir = tempfile::tempdir().unwrap();
    let keys = SoftwareKeys {
        unlocked: true,
        ..Default::default()
    };
    let (link, events) = client(&dir, keys.clone());
    let mac = mac();
    let code = mac.qr.encode();
    let server = thread::spawn(move || {
        mac.accept(true)
            .send(json!({"ev":"paired","device":"dev","level":"manage","terminal":"write"}));
        let mut peer = mac.accept(false);
        assert!(peer.rx.recv(&mut peer.socket).is_err());
    });
    link.pair(&code, "Pixel").unwrap();
    event(&events, "link://paired");
    link.hidden();
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "locked");

    // The page covers the app, the lock is given, the app is back.
    let covered = Arc::downgrade(&link);
    *keys.during.lock() = Some(Box::new(move || {
        let link = covered.upgrade().unwrap();
        link.foreground(false);
        link.hidden();
    }));
    link.connect().unwrap();
    assert_eq!(link.snapshot()["status"], "up");
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "up");
    assert!(link.state.lock().held.is_some());

    // The next stop is the user leaving: it locks at once.
    link.foreground(false);
    link.hidden();
    assert_eq!(link.snapshot()["status"], "locked");
    link.foreground(true);

    // The page dismissed: locked, and no key held.
    keys.dismiss.store(true, Ordering::SeqCst);
    assert!(link.connect().is_err());
    link.foreground(true);
    assert_eq!(link.snapshot()["status"], "locked");
    assert!(link.state.lock().held.is_none());
    server.join().unwrap();
}

#[test]
fn the_macs_new_addresses_are_kept_beside_the_one_that_worked() {
    let record = Record {
        mac: "Mac".into(),
        mac_key: "k".into(),
        hosts: vec!["192.168.1.20".into()],
        port: 47631,
        device: "dev".into(),
        noise_wrapped: "w".into(),
    };
    let moved = |hosts: Value| record.moved(&json!({ "hosts": hosts }), "192.168.1.20").map(|next| next.hosts);
    assert_eq!(moved(json!(["192.168.1.31", "studio.local"])).unwrap(), ["192.168.1.31", "studio.local", "192.168.1.20"]);
    // Nothing new, nothing said (a Mac before it), nothing a phone could dial: the record stays.
    assert_eq!(moved(json!(["192.168.1.20"])), None);
    assert_eq!(moved(json!([])), None);
    assert_eq!(moved(json!(["", "a b", "x/y", 7])), None);
    assert!(record.moved(&json!({}), "192.168.1.20").is_none());
    // Never more than a QR holds, the one that worked among them.
    let many: Vec<String> = (0..12).map(|n| format!("10.0.0.{n}")).collect();
    let kept = moved(json!(many)).unwrap();
    assert_eq!(kept.len(), 8);
    assert!(kept.contains(&"192.168.1.20".to_string()));
}
