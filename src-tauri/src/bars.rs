//! The system's own bars over the page: their icons are dark while the app shows its day theme and
//! light at night, whatever the phone's own theme is.

use serde_json::json;
use tauri::AppHandle;

#[cfg(target_os = "android")]
struct Native(tauri::plugin::PluginHandle<tauri::Wry>);

pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("pitbars")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            tauri::Manager::manage(_app, Native(_api.register_android_plugin("com.aenzenith.pitwall", "BarsPlugin")?));
            Ok(())
        })
        .build()
}

/// `light`: the page under the bars is light. Nothing comes back: a phone that can't is left as it is.
#[tauri::command]
pub async fn bars(app: AppHandle, light: bool) {
    let args = json!({ "light": light });
    #[cfg(target_os = "android")]
    if let Some(native) = tauri::Manager::try_state::<Native>(&app) {
        let _ = native.0.run_mobile_plugin_async::<serde_json::Value>("set", args).await;
    }
    #[cfg(not(target_os = "android"))]
    let _ = (app, args);
}
