//! Blackbox OS (Android) shell. The player page is bundled as the front end and does all the work in the webview:
//! profiles, the offline request queue and cached views live in its local storage. No backend commands.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Blackbox OS");
}
