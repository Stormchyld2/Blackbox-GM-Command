//! Blackbox GM Command desktop shell.
//!
//! The app runs in the webview. The shell adds casting: a second, chrome-free
//! window (label "cast") that the GM window feeds with player-facing images,
//! placed fullscreen on a chosen monitor (a TV or projector on HDMI, or a
//! wireless display Windows has added as a monitor). It loads the same bundled
//! page with `?cast=1`, so it needs no network.

use serde::Serialize;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

const CAST_LABEL: &str = "cast";

#[derive(Serialize)]
struct MonitorInfo {
    index: usize,
    name: String,
    width: u32,
    height: u32,
    primary: bool,
}

#[tauri::command]
fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let primary = app.primary_monitor().map_err(|e| e.to_string())?;
    Ok(monitors
        .iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            index: i,
            name: m.name().cloned().unwrap_or_else(|| format!("Display {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            primary: primary.as_ref().map_or(false, |p| p.position() == m.position() && p.size() == m.size()),
        })
        .collect())
}

#[tauri::command]
fn open_cast_window(app: AppHandle, monitor: Option<usize>) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(CAST_LABEL) {
        w.set_focus().ok();
        return Ok(());
    }
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    let target = monitor.and_then(|i| monitors.get(i));
    let window = WebviewWindowBuilder::new(&app, CAST_LABEL, WebviewUrl::App("index.html?cast=1".into()))
        .title("Blackbox cast display")
        .inner_size(1280.0, 720.0)
        .decorations(false)
        .focused(false)
        .build()
        .map_err(|e| e.to_string())?;
    if let Some(m) = target {
        // Move onto the chosen monitor first, then go fullscreen there.
        window
            .set_position(PhysicalPosition::new(m.position().x, m.position().y))
            .map_err(|e| e.to_string())?;
    }
    window.set_fullscreen(true).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn close_cast_window(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(CAST_LABEL) {
        w.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![list_monitors, open_cast_window, close_cast_window])
        .run(tauri::generate_context!())
        .expect("error while running Blackbox GM Command");
}
