//! The microphone for voice typing (`docs/PROTOCOL.md`, "Voice typing"): the native side records
//! with `AudioRecord` at 16 kHz mono and hands the page its frames over a channel, the page sends
//! them to the Mac. Nothing of the sound is written down on the phone. Off Android the plugin has
//! no commands.
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("pitvoice")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("com.aenzenith.pitvoice", "PitvoicePlugin")?;
            Ok(())
        })
        .build()
}
