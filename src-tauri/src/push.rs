//! The phone's notices. The Mac wakes the phone through the push service the user picked
//! (UnifiedPush: ntfy and the like, never Google's), and a wake carries nothing: the phone counts
//! it and says "N new events" (`PushService.kt`, `Wakes.kt`). With "Kilit ekranında proje adı" on
//! here and on the Mac, the service asks the Mac on the news line what they were (`news.rs`).
//!
//! The push address stays native: it is read here only to be handed to the Mac in a signed
//! `push.set`, and never goes to the page. Every command is the page's, through Rust; the page
//! can't reach the native plugin itself (no capability names it).

use crate::link::{Link, Result, error};
use pitwall_link::{b64, noise};
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use std::{
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_pitkeys::PitkeysExt;
use zeroize::{Zeroize, Zeroizing};

/// The news key's alias: under the pairing's prefix, so that a removed pairing takes it too.
const NEWS: &str = "pitwall-news";

/// How long a new registration may take before the distributor gave its address.
const REGISTER_WAIT: Duration = Duration::from_secs(20);

#[cfg(target_os = "android")]
pub struct Native(tauri::plugin::PluginHandle<tauri::Wry>);

pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("pitpush")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _app.manage(Native(_api.register_android_plugin("com.aenzenith.pitwall", "PushPlugin")?));
            Ok(())
        })
        .build()
}

/// The native side's own bare code ("denied", "none"…), else "push": never a provider's words.
fn bare(message: &str) -> crate::link::Error {
    let code = ["denied", "none", "unregistered", "failed"]
        .into_iter()
        .find(|code| message.contains(code))
        .unwrap_or("push");
    error(code)
}

fn native<T: DeserializeOwned>(app: &AppHandle, command: &str, args: Value) -> Result<T> {
    #[cfg(target_os = "android")]
    {
        let native = app.try_state::<Native>().ok_or_else(|| error("push"))?;
        native.0.run_mobile_plugin(command, args).map_err(|e| bare(&e.to_string()))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, command, args, bare);
        Err(error("unavailable"))
    }
}

#[derive(serde::Deserialize)]
struct Endpoint {
    endpoint: Option<String>,
    failed: Option<String>,
}

type Client<'a> = State<'a, Arc<Link>>;

async fn blocking<T: Send + 'static>(
    app: AppHandle,
    client: Client<'_>,
    task: impl FnOnce(AppHandle, Arc<Link>) -> Result<T> + Send + 'static,
) -> Result<T> {
    let link = client.inner().clone();
    tauri::async_runtime::spawn_blocking(move || task(app, link))
        .await
        .map_err(std::io::Error::other)?
}

/// What the Settings card shows: the distributors installed (`{id, name}`), the one picked,
/// whether this phone is registered and its address went to the Mac, why a registration failed,
/// whether notifications may show, and whether a news key is kept. Never the address.
#[tauri::command]
pub async fn push_state(app: AppHandle) -> Result<Value> {
    if cfg!(not(target_os = "android")) {
        return Ok(json!({"available": false}));
    }
    tauri::async_runtime::spawn_blocking(move || native::<Value>(&app, "state", json!({})))
        .await
        .map_err(std::io::Error::other)?
}

fn send(app: &AppHandle, link: &Arc<Link>, endpoint: &str, events: &[String], subtitle: &str) -> Result<()> {
    link.call("push.set", json!({"endpoint": endpoint, "events": events}), Some(subtitle))?;
    native::<Value>(app, "sent", json!({"endpoint": endpoint}))?;
    Ok(())
}

/// Turns notices on: asks the system to let notifications show (Android 13 on; refused, nothing is
/// registered), registers with `distributor`, waits for its address and gives it, with the events
/// to be woken for, to the Mac in one signed `push.set`.
#[tauri::command]
pub async fn push_on(
    app: AppHandle,
    client: Client<'_>,
    distributor: String,
    events: Vec<String>,
    subtitle: String,
) -> Result<()> {
    blocking(app, client, move |app, link| {
        if native::<Value>(&app, "permission", json!({}))?["permission"] != "granted" {
            return Err(error("denied"));
        }
        native::<Value>(&app, "register", json!({"id": distributor}))?;
        let until = Instant::now() + REGISTER_WAIT;
        let endpoint = loop {
            let state: Endpoint = native(&app, "endpoint", json!({}))?;
            if let Some(endpoint) = state.endpoint {
                break endpoint;
            }
            if state.failed.is_some() {
                return Err(error("failed"));
            }
            if Instant::now() > until {
                return Err(error("wait"));
            }
            thread::sleep(Duration::from_millis(300));
        };
        send(&app, &link, &endpoint, &events, &subtitle)
    })
    .await
}

/// Gives the Mac this phone's address again with `events` (a new address the distributor gave
/// while the app was closed, or other events picked).
#[tauri::command]
pub async fn push_send(app: AppHandle, client: Client<'_>, events: Vec<String>, subtitle: String) -> Result<()> {
    blocking(app, client, move |app, link| {
        let state: Endpoint = native(&app, "endpoint", json!({}))?;
        let endpoint = state.endpoint.ok_or_else(|| error("unregistered"))?;
        send(&app, &link, &endpoint, &events, &subtitle)
    })
    .await
}

/// Turns notices off: the Mac forgets the address in a signed `push.set`, then the registration
/// here goes. A dismissed sheet changes nothing. A Mac out of reach is told later: the card offers
/// it again while the Mac still says it has an address (`view.notices.wake`), and this command
/// with no registration left only tells the Mac.
#[tauri::command]
pub async fn push_off(app: AppHandle, client: Client<'_>, subtitle: String) -> Result<()> {
    blocking(app, client, move |app, link| {
        let told = link.call("push.set", json!({"events": []}), Some(&subtitle));
        if let Err(e) = &told
            && e.err == "cancelled"
        {
            return told.map(|_| ());
        }
        native::<Value>(&app, "unregister", json!({}))?;
        told.map(|_| ())
    })
    .await
}

/// Names on the lock screen. On: a news key is made here (its private half kept wrapped by a
/// Keystore key that needs no fingerprint, so the service can use it while the phone is locked),
/// and its public half goes to the Mac in a signed `news.set`. Off: the key is dropped here first,
/// then the Mac forgets its half.
#[tauri::command]
pub async fn push_names(app: AppHandle, client: Client<'_>, on: bool, subtitle: String) -> Result<()> {
    blocking(app, client, move |app, link| {
        if !on {
            native::<Value>(&app, "news", json!({"blob": null}))?;
            app.pitkeys().delete_keys(NEWS)?;
            link.call("news.set", json!({"key": null}), Some(&subtitle))?;
            return Ok(());
        }
        let mut pair = noise::keypair()?;
        let private = Zeroizing::new(b64(&pair.private));
        pair.private.zeroize();
        app.pitkeys().news_key_create(NEWS)?;
        let blob = app.pitkeys().news_wrap(NEWS, &private)?;
        drop(private);
        if let Err(e) = link.call("news.set", json!({"key": b64(&pair.public)}), Some(&subtitle)) {
            let _ = app.pitkeys().delete_keys(NEWS);
            return Err(e);
        }
        native::<Value>(&app, "news", json!({"blob": blob}))?;
        Ok(())
    })
    .await
}

/// The notification's words in the page's language: `{lang, count: {one, other…}, open, channel,
/// events: {event: text}}`. Kept natively, for wakes that come while the app is closed.
#[tauri::command]
pub async fn push_strings(app: AppHandle, strings: Value) -> Result<()> {
    if cfg!(not(target_os = "android")) {
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || {
        native::<Value>(&app, "strings", json!({"strings": strings.to_string()})).map(|_| ())
    })
    .await
    .map_err(std::io::Error::other)?
}

/// The app came to the screen: the count starts again, the notification goes, and a named one
/// shows only what comes after now. The folder of the pairing's record goes with it, for the
/// service's news line.
pub fn seen(app: &AppHandle) {
    if cfg!(not(target_os = "android")) {
        return;
    }
    let Ok(dir) = app.path().app_data_dir() else {
        return;
    };
    let app = app.clone();
    // Off the UI thread: the plugin answers on it.
    thread::spawn(move || {
        let _ = native::<Value>(&app, "seen", json!({"dir": dir.to_string_lossy()}));
    });
}

/// The pairing was removed (here, or by the Mac: `revoked`): the registration and everything kept
/// for notices go with it. Off the caller's thread: the plugin answers on the UI thread.
pub fn forgotten(app: &AppHandle) {
    if cfg!(not(target_os = "android")) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        let _ = native::<Value>(&app, "forget", json!({}));
    });
}
