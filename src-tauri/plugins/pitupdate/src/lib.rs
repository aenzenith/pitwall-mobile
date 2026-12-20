//! The app's own updates, without a store: the native side asks GitHub's API for the newest
//! release of `aenzenith/pitwall-mobile` (its version, its APK's size and SHA-256), downloads that
//! release's APK into the
//! app's cache, checks its size, its SHA-256 and that it is Pitwall signed with the same key as
//! the app on the phone, and hands it to Android's `PackageInstaller`. The addresses are fixed in
//! the plugin; the page only picks when. Off Android the plugin has no commands.
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("pitupdate")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("com.aenzenith.pitupdate", "PitupdatePlugin")?;
            Ok(())
        })
        .build()
}
