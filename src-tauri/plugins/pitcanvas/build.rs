// The page places the canvas and speaks to it through these alone.
const COMMANDS: &[&str] = &["open", "place", "say", "close", "link"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).android_path("android").build();
}
