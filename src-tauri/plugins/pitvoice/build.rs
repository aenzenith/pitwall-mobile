// The page drives the microphone itself: these are the only commands it has of the plugin.
const COMMANDS: &[&str] = &["start", "stop", "check_permissions", "request_permissions"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).android_path("android").build();
}
