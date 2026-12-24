//! A canvas on the phone (`docs/PROTOCOL.md`, "Canvases"): a page an agent wrote, which nobody read,
//! in a web view of its own over the app's page. The app's own web view hands its bridge to every
//! frame in it, so a canvas never stands there. Off Android the plugin has no commands.
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("pitcanvas")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("com.aenzenith.pitcanvas", "PitcanvasPlugin")?;
            Ok(())
        })
        .build()
}
