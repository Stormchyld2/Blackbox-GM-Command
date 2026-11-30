//! Blackbox Character Creator desktop shell.
//!
//! The wizard runs entirely in the webview and works offline. Characters are
//! saved in the webview's local storage and exported as files; no backend
//! commands are needed yet.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Blackbox Character Creator");
}
