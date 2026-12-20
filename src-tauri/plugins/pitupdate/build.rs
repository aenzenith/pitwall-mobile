// The page asks for the newest version and drives the download and the install: these are the only
// commands it has of the plugin. The listener pair is for the install's outcome, which Android
// tells after the command has returned.
const COMMANDS: &[&str] = &[
    "installed",
    "manifest",
    "download",
    "cancel",
    "can_install",
    "open_install_settings",
    "install",
    "forget",
    "register_listener",
    "remove_listener",
    "check_permissions",
    "request_permissions",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).android_path("android").build();
}
