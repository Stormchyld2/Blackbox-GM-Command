//! Blackbox GM Command desktop shell.
//!
//! The app runs in the webview. The shell adds casting: a second, chrome-free
//! window (label "cast") that the GM window feeds with player-facing images,
//! placed fullscreen on a chosen monitor (a TV or projector on HDMI, or a
//! wireless display Windows has added as a monitor). It loads the same bundled
//! page with `?cast=1`, so it needs no network.

mod cast_server;
mod companion;
mod dlna;

use serde::Serialize;
use std::sync::Mutex;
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

/// The optional local-network cast server (off until the GM starts it).
#[derive(Default)]
struct LanCast(Mutex<Option<cast_server::Server>>);

#[derive(Serialize)]
struct LanInfo {
    port: u16,
    key: String,
    /// Addresses to open on the TV or tablet, e.g. http://192.168.1.20:8787/?k=...
    urls: Vec<String>,
}

#[tauri::command]
fn lan_cast_start(state: tauri::State<'_, LanCast>) -> Result<LanInfo, String> {
    let mut slot = state.0.lock().map_err(|e| e.to_string())?;
    if slot.is_none() {
        *slot = Some(cast_server::Server::start(8787).map_err(|e| e.to_string())?);
    }
    let s = slot.as_ref().unwrap();
    let urls = cast_server::lan_ip()
        .map(|ip| vec![format!("http://{}:{}/?k={}", ip, s.port, s.key)])
        .unwrap_or_default();
    Ok(LanInfo { port: s.port, key: s.key.clone(), urls })
}

#[tauri::command]
fn lan_cast_stop(state: tauri::State<'_, LanCast>) -> Result<(), String> {
    *state.0.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

/// Raw request body = image bytes; the `x-mime` header carries the type.
#[tauri::command]
fn lan_cast_show(state: tauri::State<'_, LanCast>, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let mime = request
        .headers()
        .get("x-mime")
        .and_then(|v| v.to_str().ok())
        .ok_or("missing image type")?
        .to_string();
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw image bytes".into());
    };
    match state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        Some(server) => server.show(&mime, bytes.clone()),
        None => Ok(()),
    }
}

#[tauri::command]
fn lan_cast_blank(state: tauri::State<'_, LanCast>) -> Result<(), String> {
    if let Some(server) = state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        server.blank();
    }
    Ok(())
}

/// The optional Blackbox OS companion link (player page + per-character requests).
#[derive(Default)]
struct Companion(Mutex<Option<companion::Server>>);

#[derive(Serialize)]
struct CompanionInfo {
    port: u16,
    /// Base addresses players open; the page then needs an access key (`?t=`).
    urls: Vec<String>,
}

#[tauri::command]
fn companion_start(state: tauri::State<'_, Companion>) -> Result<CompanionInfo, String> {
    let mut slot = state.0.lock().map_err(|e| e.to_string())?;
    if slot.is_none() {
        *slot = Some(companion::Server::start(8788).map_err(|e| e.to_string())?);
    }
    let port = slot.as_ref().unwrap().port;
    let urls = cast_server::lan_ip().map(|ip| vec![format!("http://{}:{}/", ip, port)]).unwrap_or_default();
    Ok(CompanionInfo { port, urls })
}

#[tauri::command]
fn companion_stop(state: tauri::State<'_, Companion>) -> Result<(), String> {
    *state.0.lock().map_err(|e| e.to_string())? = None;
    Ok(())
}

/// GM Command's own tokens and already-filtered views. Never a campaign.
#[tauri::command]
fn companion_publish(state: tauri::State<'_, Companion>, tokens: std::collections::HashMap<String, String>, views: std::collections::HashMap<String, String>) -> Result<(), String> {
    match state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        Some(server) => server.publish(tokens, views),
        None => Ok(()),
    }
}

#[tauri::command]
fn companion_catalogue(state: tauri::State<'_, Companion>, json: String) -> Result<(), String> {
    match state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        Some(server) => server.publish_catalogue(json),
        None => Ok(()),
    }
}

/// Replace the files GM Command grants to one character: (id, mime, base64 bytes). Rejected whole if any is bad.
#[tauri::command]
fn companion_publish_assets(state: tauri::State<'_, Companion>, character: String, files: Vec<(String, String, String)>) -> Result<(), String> {
    match state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        Some(server) => server.publish_assets(&character, files),
        None => Ok(()),
    }
}

#[tauri::command]
fn companion_take(state: tauri::State<'_, Companion>) -> Result<Vec<serde_json::Value>, String> {
    match state.0.lock().map_err(|e| e.to_string())?.as_ref() {
        Some(server) => server.take(),
        None => Ok(Vec::new()),
    }
}

/// TVs found by the last search. The webview picks one by id, so it can never
/// aim the app at an address of its own choosing.
#[derive(Default)]
struct Dlna(Mutex<Vec<dlna::Renderer>>);

#[tauri::command]
async fn dlna_discover(state: tauri::State<'_, Dlna>) -> Result<Vec<dlna::Renderer>, String> {
    let found = tauri::async_runtime::spawn_blocking(|| dlna::discover(std::time::Duration::from_secs(4)))
        .await
        .map_err(|e| e.to_string())??;
    *state.0.lock().map_err(|e| e.to_string())? = found.clone();
    Ok(found)
}

fn renderer(state: &Dlna, id: &str) -> Result<dlna::Renderer, String> {
    state.0.lock().map_err(|e| e.to_string())?.iter().find(|r| r.id == id).cloned().ok_or_else(|| "That TV was not found. Search again.".to_string())
}

/// Ask the TV to show the picture now on the cast display. Needs Wi-Fi sharing on,
/// because the TV fetches the image from this PC.
#[tauri::command]
async fn dlna_push(lan: tauri::State<'_, LanCast>, dlna_state: tauri::State<'_, Dlna>, id: String) -> Result<(), String> {
    let r = renderer(&dlna_state, &id)?;
    let (url, mime) = {
        let slot = lan.0.lock().map_err(|e| e.to_string())?;
        let server = slot.as_ref().ok_or("Start sharing on Wi-Fi first: the TV loads the image from this PC.")?;
        let (seq, mime) = server.current().ok_or("Show an image first.")?;
        let ip = cast_server::lan_ip().ok_or("Could not find this PC's Wi-Fi address.")?;
        let ext = match mime.as_str() { "image/png" => "png", "image/jpeg" => "jpg", "image/webp" => "webp", _ => "gif" };
        (format!("http://{}:{}/image.{}?k={}&s={}", ip, server.port, ext, server.key, seq), mime)
    };
    tauri::async_runtime::spawn_blocking(move || dlna::push(&r, &url, &mime)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
async fn dlna_stop(state: tauri::State<'_, Dlna>, id: String) -> Result<(), String> {
    let r = renderer(&state, &id)?;
    tauri::async_runtime::spawn_blocking(move || dlna::stop(&r)).await.map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(LanCast::default())
        .manage(Dlna::default())
        .manage(Companion::default())
        .invoke_handler(tauri::generate_handler![list_monitors, open_cast_window, close_cast_window, lan_cast_start, lan_cast_stop, lan_cast_show, lan_cast_blank, dlna_discover, dlna_push, dlna_stop, companion_start, companion_stop, companion_publish, companion_catalogue, companion_publish_assets, companion_take])
        .run(tauri::generate_context!())
        .expect("error while running Blackbox GM Command");
}
