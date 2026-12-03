//! Blackbox OS companion link (Cindrix Financial). Opt-in, LAN only, no internet.
//!
//! Serves the player page and two endpoints, each behind a per-character access
//! token (Bearer header or `?t=`):
//!   GET  /api/state    the already privacy-filtered view GM Command published for that character
//!   POST /api/request  a player envelope, queued for GM Command to apply
//!   GET  /api/assets   manifest [{id,mime,size}] of the files GM Command granted to that character
//!   GET  /api/asset/<id>  one granted file (never another character's; ids are content hashes)
//!
//! This module never reads a campaign and never decides anything. It only holds
//! (a) token -> character id, (b) the last published view per character, and
//! (c) an inbox of requests. The character id attached to a queued request is the
//! one the TOKEN belongs to, never one the client claims. GM Command drains the
//! inbox, applies each request to the ledger, persists, then republishes views.
//! Standard library plus serde_json only.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

const MAX_HEAD: usize = 16 * 1024;
/// A request is small, except a character sent for the GM to accept (up to 256 KB of sheet plus the envelope).
const MAX_BODY: usize = 320 * 1024;
/// Total queued request bytes; a full inbox answers 503 and the player app keeps the request and retries.
const MAX_INBOX_BYTES: usize = 16 * 1024 * 1024;
const MAX_INBOX: usize = 500;
pub const MAX_ASSET: usize = 8 * 1024 * 1024;
pub const MAX_ASSETS_PER_CHARACTER: usize = 200;
pub const MAX_ASSET_BYTES_PER_CHARACTER: usize = 64 * 1024 * 1024;
/// Plain raster images and PDF only: nothing that can carry script (no SVG, no HTML).
const ASSET_TYPES: [&str; 5] = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];
const PAGE: &str = include_str!("../../../blackbox-os-web/player.html");

#[derive(Default)]
pub struct Shared {
    /// token -> character id
    pub tokens: HashMap<String, String>,
    /// character id -> view JSON (already filtered by GM Command)
    pub views: HashMap<String, String>,
    /// { "authenticated": <character id>, "envelope": <json> }
    pub inbox: Vec<serde_json::Value>,
    /// Slim product list (JSON array) for the player's shop. Public reference data, same for everyone.
    pub catalogue: String,
    /// character id -> asset id (64 lowercase hex, a SHA-256 of the bytes) -> file. Only what GM Command granted.
    pub assets: HashMap<String, HashMap<String, Asset>>,
}

#[derive(Clone)]
pub struct Asset {
    pub mime: String,
    pub bytes: Vec<u8>,
}

fn valid_asset_id(id: &str) -> bool {
    id.len() == 64 && id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// Standard base64 (what the webview sends), no external crate.
pub fn decode_base64(s: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(s.len() / 4 * 3);
    let (mut acc, mut bits) = (0u32, 0u32);
    for b in s.bytes() {
        let v = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' => break,
            b'\r' | b'\n' => continue,
            _ => return Err("not base64".into()),
        } as u32;
        acc = (acc << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
            acc &= (1 << bits) - 1;
        }
    }
    Ok(out)
}

pub struct Server {
    pub port: u16,
    stop: Arc<AtomicBool>,
    shared: Arc<Mutex<Shared>>,
}

impl Server {
    pub fn start(preferred_port: u16) -> std::io::Result<Server> {
        let listener = TcpListener::bind(("0.0.0.0", preferred_port)).or_else(|_| TcpListener::bind(("0.0.0.0", 0)))?;
        let port = listener.local_addr()?.port();
        listener.set_nonblocking(true)?;
        let stop = Arc::new(AtomicBool::new(false));
        let shared = Arc::new(Mutex::new(Shared::default()));
        {
            let (stop, shared) = (stop.clone(), shared.clone());
            thread::spawn(move || {
                while !stop.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((conn, _)) => {
                            let shared = shared.clone();
                            thread::spawn(move || handle(conn, &shared));
                        }
                        Err(_) => thread::sleep(Duration::from_millis(50)),
                    }
                }
            });
        }
        Ok(Server { port, stop, shared })
    }

    /// Replace tokens and views in one step. Keeps the inbox.
    pub fn publish(&self, tokens: HashMap<String, String>, views: HashMap<String, String>) -> Result<(), String> {
        let mut s = self.shared.lock().map_err(|e| e.to_string())?;
        s.assets.retain(|c, _| tokens.values().any(|t| t == c));
        s.tokens = tokens;
        s.views = views;
        Ok(())
    }

    pub fn publish_catalogue(&self, json: String) -> Result<(), String> {
        self.shared.lock().map_err(|e| e.to_string())?.catalogue = json;
        Ok(())
    }

    /// Replace the files granted to one character (id, mime, base64 bytes). All or nothing: a bad id, type or
    /// size, or going over the per-character caps, rejects the whole set and leaves the old one in place.
    pub fn publish_assets(&self, character: &str, files: Vec<(String, String, String)>) -> Result<(), String> {
        if files.len() > MAX_ASSETS_PER_CHARACTER {
            return Err("too many files for one character".into());
        }
        let mut set = HashMap::new();
        let mut total = 0usize;
        for (id, mime, data) in files {
            if !valid_asset_id(&id) {
                return Err(format!("bad asset id {id}"));
            }
            if !ASSET_TYPES.contains(&mime.as_str()) {
                return Err(format!("file type {mime} is not allowed"));
            }
            let bytes = decode_base64(&data)?;
            if bytes.is_empty() || bytes.len() > MAX_ASSET {
                return Err(format!("asset {id} has a bad size"));
            }
            total += bytes.len();
            if total > MAX_ASSET_BYTES_PER_CHARACTER {
                return Err("over the per-character file budget".into());
            }
            set.insert(id, Asset { mime, bytes });
        }
        let mut s = self.shared.lock().map_err(|e| e.to_string())?;
        if set.is_empty() {
            s.assets.remove(character);
        } else {
            s.assets.insert(character.to_string(), set);
        }
        Ok(())
    }

    /// Everything waiting, oldest first. Clears the inbox.
    pub fn take(&self) -> Result<Vec<serde_json::Value>, String> {
        let mut s = self.shared.lock().map_err(|e| e.to_string())?;
        Ok(std::mem::take(&mut s.inbox))
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

fn respond(conn: &mut TcpStream, status: &str, ctype: &str, body: &[u8]) {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: authorization, content-type\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = conn.write_all(head.as_bytes());
    let _ = conn.write_all(body);
}

fn param<'a>(target: &'a str, name: &str) -> Option<&'a str> {
    target.split_once('?')?.1.split('&').find_map(|kv| kv.strip_prefix(name)?.strip_prefix('='))
}

fn header<'a>(head: &'a str, name: &str) -> Option<&'a str> {
    head.lines().skip(1).find_map(|l| {
        let (k, v) = l.split_once(':')?;
        k.trim().eq_ignore_ascii_case(name).then(|| v.trim())
    })
}

/// Token from `Authorization: Bearer x` or `?t=x`.
fn token_of<'a>(head: &'a str, target: &'a str) -> Option<&'a str> {
    header(head, "authorization").and_then(|v| v.strip_prefix("Bearer ")).map(str::trim).or_else(|| param(target, "t"))
}

fn handle(mut conn: TcpStream, shared: &Mutex<Shared>) {
    let _ = conn.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = conn.set_write_timeout(Some(Duration::from_secs(10)));
    let mut buf: Vec<u8> = Vec::new();
    let mut chunk = [0u8; 4096];
    let split = loop {
        if let Some(p) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break p;
        }
        if buf.len() > MAX_HEAD {
            return respond(&mut conn, "431 Request Header Fields Too Large", "text/plain", b"too large");
        }
        match conn.read(&mut chunk) {
            Ok(0) | Err(_) => return,
            Ok(m) => buf.extend_from_slice(&chunk[..m]),
        }
    };
    let head = String::from_utf8_lossy(&buf[..split]).to_string();
    let mut parts = head.lines().next().unwrap_or("").split(' ');
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    let path = target.split('?').next().unwrap_or("");

    // The Android app is a different origin from this server, so its requests start with a preflight. It carries no
    // data and grants nothing: every real request still needs a valid token (a header, never a cookie).
    if method == "OPTIONS" {
        return respond(&mut conn, "204 No Content", "text/plain", b"");
    }
    // The page itself holds no data, so it needs no token.
    if method == "GET" && (path == "/" || path == "/index.html") {
        return respond(&mut conn, "200 OK", "text/html; charset=utf-8", PAGE.as_bytes());
    }
    let who = token_of(&head, target).and_then(|t| shared.lock().ok().and_then(|s| s.tokens.get(t).cloned()));
    let Some(who) = who else {
        return respond(&mut conn, "401 Unauthorized", "application/json", b"{\"error\":\"unauthorized\"}");
    };
    match (method, path) {
        ("GET", "/api/state") => {
            let view = shared.lock().ok().and_then(|s| s.views.get(&who).cloned());
            match view {
                Some(v) => respond(&mut conn, "200 OK", "application/json", v.as_bytes()),
                None => respond(&mut conn, "404 Not Found", "application/json", b"{\"error\":\"no view yet\"}"),
            }
        }
        ("GET", "/api/catalogue") => {
            let c = shared.lock().map(|s| s.catalogue.clone()).unwrap_or_default();
            if c.is_empty() { respond(&mut conn, "404 Not Found", "application/json", b"[]") } else { respond(&mut conn, "200 OK", "application/json", c.as_bytes()) }
        }
        ("GET", "/api/assets") => {
            let manifest = shared.lock().map(|s| {
                let mut list: Vec<_> = s.assets.get(&who).map(|m| m.iter().map(|(id, a)| (id.clone(), a.mime.clone(), a.bytes.len())).collect()).unwrap_or_default();
                list.sort();
                list.into_iter().map(|(id, mime, size)| serde_json::json!({ "id": id, "mime": mime, "size": size })).collect::<Vec<_>>()
            });
            let body = serde_json::to_vec(&manifest.unwrap_or_default()).unwrap_or_else(|_| b"[]".to_vec());
            respond(&mut conn, "200 OK", "application/json", &body)
        }
        ("GET", p) if p.starts_with("/api/asset/") => {
            let id = &p["/api/asset/".len()..];
            // Only a well-formed id is looked up, and only in this token's own set.
            let found = valid_asset_id(id).then(|| shared.lock().ok().and_then(|s| s.assets.get(&who).and_then(|m| m.get(id).cloned()))).flatten();
            match found {
                Some(a) => respond(&mut conn, "200 OK", &a.mime, &a.bytes),
                None => respond(&mut conn, "404 Not Found", "application/json", b"{\"error\":\"no such file\"}"),
            }
        }
        ("POST", "/api/request") => {
            let len: usize = header(&head, "content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
            if len == 0 || len > MAX_BODY {
                return respond(&mut conn, "413 Payload Too Large", "application/json", b"{\"error\":\"bad size\"}");
            }
            let mut body = buf[split + 4..].to_vec();
            while body.len() < len {
                match conn.read(&mut chunk) {
                    Ok(0) | Err(_) => break,
                    Ok(m) => body.extend_from_slice(&chunk[..m]),
                }
            }
            body.truncate(len);
            let Ok(envelope) = serde_json::from_slice::<serde_json::Value>(&body) else {
                return respond(&mut conn, "400 Bad Request", "application/json", b"{\"error\":\"not json\"}");
            };
            let Ok(mut s) = shared.lock() else {
                return respond(&mut conn, "500 Internal Server Error", "text/plain", b"busy");
            };
            let queued: usize = s.inbox.iter().map(|v| v.to_string().len()).sum();
            if s.inbox.len() >= MAX_INBOX || queued + len > MAX_INBOX_BYTES {
                drop(s);
                return respond(&mut conn, "503 Service Unavailable", "application/json", b"{\"error\":\"inbox full\"}");
            }
            s.inbox.push(serde_json::json!({ "authenticated": who, "envelope": envelope }));
            drop(s);
            respond(&mut conn, "202 Accepted", "application/json", b"{\"queued\":true}");
        }
        _ => respond(&mut conn, "404 Not Found", "text/plain", b"Not found"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::SocketAddr;

    fn call(port: u16, raw: &str) -> (String, String) {
        let mut c = TcpStream::connect(SocketAddr::from(([127, 0, 0, 1], port))).unwrap();
        c.write_all(raw.as_bytes()).unwrap();
        let mut out = Vec::new();
        c.read_to_end(&mut out).unwrap();
        let split = out.windows(4).position(|w| w == b"\r\n\r\n").unwrap();
        (String::from_utf8_lossy(&out[..split]).to_string(), String::from_utf8_lossy(&out[split + 4..]).to_string())
    }
    fn get(port: u16, target: &str, token: Option<&str>) -> (String, String) {
        let auth = token.map(|t| format!("Authorization: Bearer {t}\r\n")).unwrap_or_default();
        call(port, &format!("GET {target} HTTP/1.1\r\nHost: x\r\n{auth}\r\n"))
    }
    fn post(port: u16, token: Option<&str>, body: &str) -> (String, String) {
        let auth = token.map(|t| format!("Authorization: Bearer {t}\r\n")).unwrap_or_default();
        call(port, &format!("POST /api/request HTTP/1.1\r\nHost: x\r\n{auth}Content-Length: {}\r\n\r\n{body}", body.len()))
    }
    fn server() -> Server {
        let s = Server::start(0).unwrap();
        let tokens = HashMap::from([("tok-a".to_string(), "char-a".to_string()), ("tok-b".to_string(), "char-b".to_string())]);
        let views = HashMap::from([("char-a".to_string(), "{\"who\":\"a\"}".to_string()), ("char-b".to_string(), "{\"who\":\"b\"}".to_string())]);
        s.publish(tokens, views).unwrap();
        s
    }

    #[test]
    fn page_is_public_but_data_needs_a_token() {
        let s = server();
        assert!(get(s.port, "/", None).0.starts_with("HTTP/1.1 200"));
        assert!(get(s.port, "/", None).1.contains("BBPlayer"));
        assert!(get(s.port, "/api/state", None).0.starts_with("HTTP/1.1 401"));
        assert!(get(s.port, "/api/state", Some("nope")).0.starts_with("HTTP/1.1 401"));
        assert!(post(s.port, None, "{}").0.starts_with("HTTP/1.1 401"));
        assert!(s.take().unwrap().is_empty());
    }

    #[test]
    fn a_bundled_app_on_another_origin_can_preflight_and_still_needs_a_token() {
        let s = server();
        let (head, _) = call(s.port, "OPTIONS /api/request HTTP/1.1\r\nHost: x\r\nOrigin: http://tauri.localhost\r\nAccess-Control-Request-Headers: authorization\r\n\r\n");
        assert!(head.starts_with("HTTP/1.1 204"));
        assert!(head.contains("Access-Control-Allow-Origin: *") && head.contains("Access-Control-Allow-Headers: authorization, content-type"));
        let (head, _) = get(s.port, "/api/state", Some("tok-a"));
        assert!(head.contains("Access-Control-Allow-Origin: *"));
        assert!(get(s.port, "/api/state", None).0.starts_with("HTTP/1.1 401"));
    }

    #[test]
    fn catalogue_is_served_to_any_valid_token_only() {
        let s = server();
        assert!(get(s.port, "/api/catalogue", Some("tok-a")).0.starts_with("HTTP/1.1 404"));
        s.publish_catalogue("[{\"id\":\"SKU-1\"}]".into()).unwrap();
        assert_eq!(get(s.port, "/api/catalogue", Some("tok-b")).1, "[{\"id\":\"SKU-1\"}]");
        assert!(get(s.port, "/api/catalogue", None).0.starts_with("HTTP/1.1 401"));
    }

    #[test]
    fn each_token_sees_only_its_own_view() {
        let s = server();
        assert_eq!(get(s.port, "/api/state", Some("tok-a")).1, "{\"who\":\"a\"}");
        assert_eq!(get(s.port, "/api/state", Some("tok-b")).1, "{\"who\":\"b\"}");
        assert_eq!(get(s.port, "/api/state?t=tok-b", None).1, "{\"who\":\"b\"}");
    }

    #[test]
    fn requests_are_attributed_to_the_token_not_the_body() {
        let s = server();
        let r = post(s.port, Some("tok-a"), "{\"id\":\"q-1\",\"characterId\":\"char-b\",\"kind\":\"deposit\"}");
        assert!(r.0.starts_with("HTTP/1.1 202"));
        let got = s.take().unwrap();
        assert_eq!(got.len(), 1);
        assert_eq!(got[0]["authenticated"], "char-a");
        assert_eq!(got[0]["envelope"]["characterId"], "char-b");
        assert!(s.take().unwrap().is_empty());
    }

    #[test]
    fn rejects_bad_bodies_and_republish_keeps_the_inbox() {
        let s = server();
        assert!(post(s.port, Some("tok-a"), "not json").0.starts_with("HTTP/1.1 400"));
        assert!(call(s.port, "POST /api/request HTTP/1.1\r\nAuthorization: Bearer tok-a\r\nContent-Length: 999999\r\n\r\n").0.starts_with("HTTP/1.1 413"));
        post(s.port, Some("tok-b"), "{\"id\":\"q\"}");
        s.publish(HashMap::new(), HashMap::new()).unwrap();
        assert_eq!(s.take().unwrap().len(), 1);
        // revoked tokens stop working at once
        assert!(get(s.port, "/api/state", Some("tok-a")).0.starts_with("HTTP/1.1 401"));
    }

    const ID_A: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const ID_B: &str = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    // "hello" in base64
    const HELLO: &str = "aGVsbG8=";

    #[test]
    fn base64_decodes_standard_input() {
        assert_eq!(decode_base64("aGVsbG8=").unwrap(), b"hello");
        assert_eq!(decode_base64("aGVsbG8h").unwrap(), b"hello!");
        assert_eq!(decode_base64("aGk").unwrap(), b"hi");
        assert!(decode_base64("a*b").is_err());
    }

    #[test]
    fn a_character_gets_only_its_own_files() {
        let s = server();
        s.publish_assets("char-a", vec![(ID_A.into(), "image/png".into(), HELLO.into())]).unwrap();
        s.publish_assets("char-b", vec![(ID_B.into(), "image/jpeg".into(), HELLO.into())]).unwrap();
        let (head, body) = get(s.port, &format!("/api/asset/{ID_A}"), Some("tok-a"));
        assert!(head.starts_with("HTTP/1.1 200") && head.contains("Content-Type: image/png") && head.contains("nosniff"));
        assert_eq!(body, "hello");
        // another character's file looks exactly like a missing one
        assert!(get(s.port, &format!("/api/asset/{ID_B}"), Some("tok-a")).0.starts_with("HTTP/1.1 404"));
        let manifest: serde_json::Value = serde_json::from_str(&get(s.port, "/api/assets", Some("tok-b")).1).unwrap();
        assert_eq!(manifest, serde_json::json!([{ "id": ID_B, "mime": "image/jpeg", "size": 5 }]));
        assert!(get(s.port, "/api/assets", None).0.starts_with("HTTP/1.1 401"));
        assert!(get(s.port, &format!("/api/asset/{ID_A}"), None).0.starts_with("HTTP/1.1 401"));
    }

    #[test]
    fn asset_ids_are_hex_only_and_odd_paths_never_resolve() {
        let s = server();
        s.publish_assets("char-a", vec![(ID_A.into(), "image/png".into(), HELLO.into())]).unwrap();
        for bad in ["../state", "..%2f..%2fstate", "AAAA", "", &ID_A.to_uppercase()] {
            assert!(get(s.port, &format!("/api/asset/{bad}"), Some("tok-a")).0.starts_with("HTTP/1.1 404"), "{bad}");
        }
        assert!(s.publish_assets("char-a", vec![("../x".into(), "image/png".into(), HELLO.into())]).is_err());
    }

    #[test]
    fn unsafe_types_and_oversize_sets_are_rejected_whole() {
        let s = server();
        s.publish_assets("char-a", vec![(ID_A.into(), "image/png".into(), HELLO.into())]).unwrap();
        assert!(s.publish_assets("char-a", vec![(ID_B.into(), "image/svg+xml".into(), HELLO.into())]).is_err());
        assert!(s.publish_assets("char-a", vec![(ID_B.into(), "text/html".into(), HELLO.into())]).is_err());
        assert!(s.publish_assets("char-a", vec![(ID_B.into(), "image/png".into(), String::new())]).is_err());
        let big = "A".repeat((MAX_ASSET + 1) * 4 / 3 + 8);
        assert!(s.publish_assets("char-a", vec![(ID_B.into(), "image/png".into(), big)]).is_err());
        // the earlier set survived every rejection
        assert_eq!(get(s.port, &format!("/api/asset/{ID_A}"), Some("tok-a")).1, "hello");
    }

    #[test]
    fn revoking_a_token_or_a_character_removes_access_and_files() {
        let s = server();
        s.publish_assets("char-a", vec![(ID_A.into(), "image/png".into(), HELLO.into())]).unwrap();
        s.publish(HashMap::from([("tok-b".to_string(), "char-b".to_string())]), HashMap::new()).unwrap();
        assert!(get(s.port, &format!("/api/asset/{ID_A}"), Some("tok-a")).0.starts_with("HTTP/1.1 401"));
        // a token for the same character issued later must not inherit the dropped files
        s.publish(HashMap::from([("tok-a2".to_string(), "char-a".to_string())]), HashMap::new()).unwrap();
        assert!(get(s.port, &format!("/api/asset/{ID_A}"), Some("tok-a2")).0.starts_with("HTTP/1.1 404"));
    }

    #[test]
    fn a_character_sized_request_is_accepted_and_a_larger_one_is_refused() {
        let s = server();
        let sheet = format!("{{\"id\":\"cs-1\",\"payload\":{{\"sheet\":{{\"name\":\"{}\"}}}}}}", "x".repeat(200 * 1024));
        assert!(post(s.port, Some("tok-a"), &sheet).0.starts_with("HTTP/1.1 202"));
        assert_eq!(s.take().unwrap().len(), 1);
        // Declared larger than the limit: refused from the header alone, before any body is read.
        let declared = format!("POST /api/request HTTP/1.1\r\nAuthorization: Bearer tok-a\r\nContent-Length: {}\r\n\r\n", MAX_BODY + 1);
        assert!(call(s.port, &declared).0.starts_with("HTTP/1.1 413"));
    }

    #[test]
    fn the_inbox_stops_taking_requests_when_its_byte_budget_is_spent() {
        let s = server();
        let body = format!("{{\"n\":\"{}\"}}", "x".repeat(300 * 1024));
        let mut refused = false;
        for _ in 0..80 {
            let r = post(s.port, Some("tok-a"), &body);
            if r.0.starts_with("HTTP/1.1 503") { refused = true; break; }
            assert!(r.0.starts_with("HTTP/1.1 202"));
        }
        assert!(refused, "16 MB budget should refuse before 80 x 300 KB");
        // after the GM drains the inbox, requests flow again
        assert!(!s.take().unwrap().is_empty());
        assert!(post(s.port, Some("tok-a"), "{\"id\":\"q\"}").0.starts_with("HTTP/1.1 202"));
    }
}
