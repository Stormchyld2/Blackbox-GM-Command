//! Blackbox GM Command desktop shell.
//!
//! The GM Screen runs entirely in the webview (reference tables, dice tray,
//! settings). It needs no backend commands yet; campaign storage arrives in a
//! later block.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Blackbox GM Command");
}
