//! Local-network cast page. Opt-in, off by default, no internet.
//!
//! Serves exactly three things on the LAN, all behind a random per-session key
//! in the URL: the viewer page, a tiny state endpoint and the current image.
//! The only data it ever holds is what the GM explicitly sent with "show"
//! (the same payload the local cast window gets), so it can never expose the
//! campaign or the GM Screen. Standard library only: no new dependencies.

use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

const MAX_REQUEST: usize = 8 * 1024;
pub const MAX_IMAGE: usize = 12 * 1024 * 1024;

#[derive(Default)]
pub struct Shown {
    /// Bumps every time the picture changes (including blanking).
    pub seq: u64,
    pub mime: String,
    pub bytes: Vec<u8>,
}

pub struct Server {
    pub port: u16,
    pub key: String,
    stop: Arc<AtomicBool>,
    shown: Arc<Mutex<Shown>>,
}

/// A random 16-hex-digit key. RandomState is seeded from the OS.
fn new_key() -> String {
    let mut out = String::new();
    for _ in 0..2 {
        let mut h = RandomState::new().build_hasher();
        h.write_u64(std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0));
        out.push_str(&format!("{:08x}", h.finish() as u32));
    }
    out
}

/// The address other devices on the Wi-Fi reach this PC at. Sends no packets.
pub fn lan_ip() -> Option<Ipv4Addr> {
    let s = UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect("192.0.2.1:9").ok()?;
    match s.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() && !ip.is_unspecified() => Some(ip),
        _ => None,
    }
}

impl Server {
    pub fn start(preferred_port: u16) -> std::io::Result<Server> {
        let listener = TcpListener::bind(("0.0.0.0", preferred_port)).or_else(|_| TcpListener::bind(("0.0.0.0", 0)))?;
        let port = listener.local_addr()?.port();
        listener.set_nonblocking(true)?;
        let key = new_key();
        let stop = Arc::new(AtomicBool::new(false));
        let shown = Arc::new(Mutex::new(Shown::default()));
        {
            let (stop, shown, key) = (stop.clone(), shown.clone(), key.clone());
            thread::spawn(move || {
                while !stop.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((conn, _)) => {
                            let (shown, key) = (shown.clone(), key.clone());
                            thread::spawn(move || handle(conn, &key, &shown));
                        }
                        Err(_) => thread::sleep(Duration::from_millis(50)),
                    }
                }
            });
        }
        Ok(Server { port, key, stop, shown })
    }

    pub fn show(&self, mime: &str, bytes: Vec<u8>) -> Result<(), String> {
        if !matches!(mime, "image/png" | "image/jpeg" | "image/webp" | "image/gif") {
            return Err("Only PNG, JPEG, WebP or GIF images can be cast.".into());
        }
        if bytes.is_empty() || bytes.len() > MAX_IMAGE {
            return Err("The image is empty or too large.".into());
        }
        let mut s = self.shown.lock().map_err(|e| e.to_string())?;
        s.seq += 1;
        s.mime = mime.to_string();
        s.bytes = bytes;
        Ok(())
    }

    /// Mime type and sequence number of the picture on show, or None when blank.
    pub fn current(&self) -> Option<(u64, String)> {
        let s = self.shown.lock().ok()?;
        (!s.bytes.is_empty()).then(|| (s.seq, s.mime.clone()))
    }

    pub fn blank(&self) {
        if let Ok(mut s) = self.shown.lock() {
            s.seq += 1;
            s.bytes.clear();
        }
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stop();
    }
}

fn respond(conn: &mut TcpStream, status: &str, ctype: &str, body: &[u8]) {
    respond_as(conn, status, ctype, body, false)
}

/// `head_only` answers a HEAD request: same headers, no body (TVs probe with HEAD).
fn respond_as(conn: &mut TcpStream, status: &str, ctype: &str, body: &[u8], head_only: bool) {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: {ctype}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = conn.write_all(head.as_bytes());
    if !head_only {
        let _ = conn.write_all(body);
    }
}

/// Value of query parameter `name` in a request target like `/x?k=1&s=2`.
fn param<'a>(target: &'a str, name: &str) -> Option<&'a str> {
    target.split_once('?')?.1.split('&').find_map(|kv| kv.strip_prefix(name)?.strip_prefix('='))
}

fn handle(mut conn: TcpStream, key: &str, shown: &Mutex<Shown>) {
    let _ = conn.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = conn.set_write_timeout(Some(Duration::from_secs(10)));
    let mut buf = vec![0u8; MAX_REQUEST];
    let mut n = 0;
    while n < buf.len() {
        match conn.read(&mut buf[n..]) {
            Ok(0) | Err(_) => break,
            Ok(m) => {
                n += m;
                if buf[..n].windows(4).any(|w| w == b"\r\n\r\n") {
                    break;
                }
            }
        }
    }
    let text = String::from_utf8_lossy(&buf[..n]);
    let mut parts = text.lines().next().unwrap_or("").split(' ');
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    if method != "GET" && method != "HEAD" {
        return respond(&mut conn, "405 Method Not Allowed", "text/plain", b"GET only");
    }
    let head = method == "HEAD";
    if param(target, "k") != Some(key) {
        return respond(&mut conn, "403 Forbidden", "text/plain", b"Open the address shown in Blackbox GM Command.");
    }
    let path = target.split('?').next().unwrap_or("");
    match path {
        "/" => respond(&mut conn, "200 OK", "text/html; charset=utf-8", VIEWER.as_bytes()),
        "/state" => {
            let (seq, blank) = shown.lock().map(|s| (s.seq, s.bytes.is_empty())).unwrap_or((0, true));
            respond(&mut conn, "200 OK", "application/json", format!("{{\"seq\":{seq},\"blank\":{blank}}}").as_bytes());
        }
        // `/image.png` etc. too: some TVs decide how to show a file from its extension.
        p if p == "/image" || (p.starts_with("/image.") && p.len() <= 12) => {
            let (mime, bytes) = shown.lock().map(|s| (s.mime.clone(), s.bytes.clone())).unwrap_or_default();
            if bytes.is_empty() {
                respond(&mut conn, "404 Not Found", "text/plain", b"blank");
            } else {
                respond_as(&mut conn, "200 OK", &mime, &bytes, head);
            }
        }
        _ => respond(&mut conn, "404 Not Found", "text/plain", b"Not found"),
    }
}

/// Plain ES5 on purpose: runs on old smart-TV browsers. Polls once a second.
const VIEWER: &str = r#"<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blackbox cast</title>
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden;cursor:none}img{position:fixed;left:0;top:0;width:100%;height:100%;object-fit:contain}</style></head>
<body><img id="i" alt="" style="display:none"><script>
var k=location.search.match(/k=([0-9a-f]+)/)[1],last=-1,img=document.getElementById('i');
function poll(){var x=new XMLHttpRequest();x.open('GET','/state?k='+k+'&t='+Date.now());
x.onload=function(){try{var s=JSON.parse(x.responseText);if(s.seq!==last){last=s.seq;
if(s.blank){img.style.display='none'}else{img.src='/image?k='+k+'&s='+s.seq;img.style.display='block'}}}catch(e){}setTimeout(poll,1000)};
x.onerror=function(){setTimeout(poll,2000)};x.send()}poll();
</script></body></html>"#;

#[cfg(test)]
mod tests {
    use super::*;

    fn get(port: u16, target: &str) -> (String, Vec<u8>) {
        let mut c = TcpStream::connect(SocketAddr::from(([127, 0, 0, 1], port))).unwrap();
        write!(c, "GET {target} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
        let mut out = Vec::new();
        c.read_to_end(&mut out).unwrap();
        let split = out.windows(4).position(|w| w == b"\r\n\r\n").unwrap();
        (String::from_utf8_lossy(&out[..split]).to_string(), out[split + 4..].to_vec())
    }

    #[test]
    fn requires_the_key_and_serves_only_what_was_shown() {
        let s = Server::start(0).unwrap();
        assert!(get(s.port, "/").0.starts_with("HTTP/1.1 403"));
        assert!(get(s.port, "/image?k=wrong").0.starts_with("HTTP/1.1 403"));
        let k = s.key.clone();
        assert!(get(s.port, &format!("/?k={k}")).0.starts_with("HTTP/1.1 200"));
        assert_eq!(get(s.port, &format!("/state?k={k}")).1, b"{\"seq\":0,\"blank\":true}");
        assert!(get(s.port, &format!("/image?k={k}")).0.starts_with("HTTP/1.1 404"));
        s.show("image/png", vec![1, 2, 3]).unwrap();
        let (head, body) = get(s.port, &format!("/image?k={k}&s=1"));
        assert!(head.contains("Content-Type: image/png"));
        assert_eq!(body, vec![1, 2, 3]);
        assert_eq!(get(s.port, &format!("/state?k={k}")).1, b"{\"seq\":1,\"blank\":false}");
        s.blank();
        assert_eq!(get(s.port, &format!("/state?k={k}")).1, b"{\"seq\":2,\"blank\":true}");
        assert!(get(s.port, &format!("/other?k={k}")).0.starts_with("HTTP/1.1 404"));
        s.show("image/png", vec![1, 2, 3]).unwrap();
        assert_eq!(s.current().map(|c| c.1), Some("image/png".to_string()));
        // extension alias and HEAD (what a DLNA TV does)
        assert_eq!(get(s.port, &format!("/image.png?k={k}&s=1")).1, vec![1, 2, 3]);
        let mut c = TcpStream::connect(SocketAddr::from(([127, 0, 0, 1], s.port))).unwrap();
        write!(c, "HEAD /image.png?k={k} HTTP/1.1\r\nHost: x\r\n\r\n").unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        assert!(out.contains("Content-Length: 3") && out.ends_with("\r\n\r\n"));
    }

    #[test]
    fn rejects_non_images() {
        let s = Server::start(0).unwrap();
        assert!(s.show("image/svg+xml", vec![1]).is_err());
        assert!(s.show("image/png", vec![]).is_err());
    }
}
