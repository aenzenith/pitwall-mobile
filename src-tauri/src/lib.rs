mod link;
mod news;
mod push;

use link::{Keys, Link, Result};
use serde_json::Value;
use std::sync::{Arc, OnceLock, Weak};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_pitkeys::PitkeysExt;

const ACT: &str = "pitwall-act";
const WRAP: &str = "pitwall-wrap";

/// The link, for the activity's own calls that come outside Tauri's (`appHidden`).
static LINK: OnceLock<Weak<Link>> = OnceLock::new();

/// `MainActivity.onStop`: the app went out of sight, and locks as Settings says.
#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_aenzenith_pitwall_MainActivity_appHidden(
    _env: *mut std::ffi::c_void,
    _activity: *mut std::ffi::c_void,
) {
    // The stop is written down here, in order with the return that may follow at once; the
    // lock itself runs off the activity's thread. Never unwind into Java.
    let _ = std::panic::catch_unwind(|| {
        let Some(link) = LINK.get().and_then(Weak::upgrade) else { return };
        let stopped = link.try_stopped();
        if let Ok(None) = stopped {
            return;
        }
        std::thread::spawn(move || {
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                // Held a moment (a pairing's record being written): written down here instead.
                if let Some(since) = stopped.unwrap_or_else(|()| link.stopped()) {
                    link.hide(since);
                }
            }));
        });
    });
}

impl Keys for AppHandle {
    fn secure(&self) -> Result<bool> {
        Ok(self.pitkeys().device_secure()?)
    }

    fn create(&self) -> Result<String> {
        let public = self.pitkeys().act_key_create(ACT)?;
        self.pitkeys().wrap_key_create(WRAP)?;
        Ok(public)
    }

    fn wrap(&self, data: &str) -> Result<String> {
        Ok(self.pitkeys().wrap(WRAP, data)?)
    }

    fn unwrap(&self, blob: &str, title: &str) -> Result<String> {
        Ok(self.pitkeys().unwrap(WRAP, blob, title)?)
    }

    fn unlock(&self, title: &str) -> Result<()> {
        Ok(self.pitkeys().unlock(title)?)
    }

    fn sign(&self, bytes: &[u8], title: &str, subtitle: &str) -> Result<String> {
        Ok(self
            .pitkeys()
            .act_sign(ACT, &pitwall_link::b64(bytes), title, subtitle)?)
    }

    fn delete(&self) -> Result<()> {
        Ok(self.pitkeys().delete_keys("pitwall-")?)
    }
}

type Client<'a> = State<'a, Arc<Link>>;

// Neither a network read nor a system authentication sheet may block the activity
// thread or occupy an async worker while other calls are waiting on the same link.
async fn blocking<T: Send + 'static>(
    client: Client<'_>,
    task: impl FnOnce(Arc<Link>) -> Result<T> + Send + 'static,
) -> Result<T> {
    let link = client.inner().clone();
    tauri::async_runtime::spawn_blocking(move || task(link))
        .await
        .map_err(std::io::Error::other)?
}

#[tauri::command]
fn link_state(client: Client<'_>) -> Value {
    client.snapshot()
}

#[tauri::command]
async fn link_pair(client: Client<'_>, qr: String, name: String) -> Result<Value> {
    blocking(client, move |link| link.pair(&qr, &name)).await
}

#[tauri::command]
async fn link_pair_cancel(client: Client<'_>) -> Result<()> {
    blocking(client, |link| link.cancel_pair()).await
}

#[tauri::command]
async fn link_connect(client: Client<'_>) -> Result<Value> {
    blocking(client, |link| link.connect()).await
}

#[tauri::command]
fn link_disconnect(client: Client<'_>) {
    client.disconnect();
}

#[tauri::command]
async fn link_call(client: Client<'_>, verb: String, args: Value) -> Result<Value> {
    blocking(client, move |link| link.call(&verb, args, None)).await
}

#[tauri::command]
async fn link_act(client: Client<'_>, verb: String, args: Value, subtitle: String) -> Result<Value> {
    // The sheet's title is the native table's, by verb. The page's line is only the subtitle.
    blocking(client, move |link| link.call(&verb, args, Some(&subtitle))).await
}

#[tauri::command]
fn link_lang(client: Client<'_>, lang: String) {
    client.set_lang(&lang);
}

#[tauri::command]
fn link_lock_after(client: Client<'_>, seconds: u64) {
    client.set_lock_after(seconds);
}

#[tauri::command]
async fn link_forget(client: Client<'_>) -> Result<()> {
    blocking(client, move |link| {
        // The notices go with the pairing (the registration, the news key's blob, the count):
        // its `link://state` with `paired: false` sends them, once.
        link.forget()
    })
    .await
}

#[tauri::command]
async fn device_secure(client: Client<'_>) -> Result<bool> {
    blocking(client, |link| link.secure()).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_pitkeys::init())
        .plugin(tauri_plugin_pitvoice::init())
        .plugin(tauri_plugin_pitupdate::init())
        .plugin(push::plugin());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_barcode_scanner::init());
    builder
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "android")]
            {
                // The activity sets this before its first frame too. Wait for the
                // plugin response off the UI thread so Android can dispatch it.
                let window = handle.clone();
                std::thread::spawn(move || {
                    let _ = window.pitkeys().secure_window(true);
                });
            }
            let link = Link::new(
                app.path().app_data_dir()?,
                handle.clone(),
                move |name, data| {
                    // A pairing gone by any way (removed here, revoked by the Mac) takes the
                    // notices with it.
                    if name == "link://state" && data["paired"] == false {
                        push::forgotten(&handle);
                    }
                    let _ = handle.emit(name, data);
                },
            )
            .map_err(|e| std::io::Error::other(e.msg))?;
            let _ = LINK.set(Arc::downgrade(&link));
            app.manage(link);
            push::seen(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            link_state,
            link_pair,
            link_pair_cancel,
            link_connect,
            link_disconnect,
            link_call,
            link_act,
            link_lang,
            link_lock_after,
            link_forget,
            device_secure,
            push::push_state,
            push::push_on,
            push::push_send,
            push::push_off,
            push::push_names,
            push::push_strings
        ])
        .on_window_event(|window, event| {
            let active = match event {
                tauri::WindowEvent::Focused(on) => *on,
                #[cfg(mobile)]
                tauri::WindowEvent::Suspended => false,
                #[cfg(mobile)]
                tauri::WindowEvent::Resumed => true,
                _ => return,
            };
            if let Some(link) = window.try_state::<Arc<Link>>() {
                #[cfg(mobile)]
                if matches!(event, tauri::WindowEvent::Suspended) {
                    link.end_grant();
                }
                link.foreground(active);
            }
            if active {
                push::seen(window.app_handle());
            }
        })
        .run(tauri::generate_context!())
        .expect("Pitwall could not start");
}
