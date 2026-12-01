//! DLNA / UPnP "push to TV". Opt-in, LAN only, no internet.
//!
//! Finds media renderers (many smart TVs) with an SSDP search, reads each one's
//! description and AVTransport control address, then tells the TV to open one
//! image URL served by `cast_server`. The TV pulls that image from this PC, so
//! it only ever receives what the GM sent with "show". Nothing here reads the
//! campaign. Standard library only. Only plain `http://` addresses on private
//! networks are contacted, and a renderer's control address must be on the same
//! host that answered the search, so a rogue reply cannot aim this app at the
//! internet or at other machines.
//!
//! Real TVs differ a lot in what they accept; see docs/design/CASTING-PLAN.md.

use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, ToSocketAddrs, UdpSocket};
use std::time::{Duration, Instant};

const SSDP_ADDR: &str = "239.255.255.250:1900";
const RENDERER_ST: &str = "urn:schemas-upnp-org:device:MediaRenderer:1";
const MAX_RESPONSE: usize = 256 * 1024;

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Renderer {
    /// Stable id for the UI (the device's USN, or its control URL).
    pub id: String,
    pub name: String,
    #[serde(skip)]
    pub control_url: String,
    #[serde(skip)]
    pub service_type: String,
}

pub struct Url {
    pub host: String,
    pub port: u16,
    pub path: String,
}

/// Parse `http://host[:port]/path`. Anything else is refused.
pub fn parse_url(url: &str) -> Result<Url, String> {
    let rest = url.strip_prefix("http://").ok_or("only http:// addresses are supported")?;
    let (authority, path) = match rest.find('/') {
        Some(i) => (&rest[..i], &rest[i..]),
        None => (rest, "/"),
    };
    if authority.contains('@') || authority.is_empty() {
        return Err("bad address".into());
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().map_err(|_| "bad port")?),
        None => (authority, 80),
    };
    Ok(Url { host: host.to_string(), port, path: path.to_string() })
}

/// Private, link-local or loopback IPv4 only: never the internet.
pub fn is_lan_host(host: &str) -> bool {
    match host.parse::<Ipv4Addr>() {
        Ok(ip) => ip.is_private() || ip.is_link_local() || ip.is_loopback(),
        Err(_) => false,
    }
}

fn http(method: &str, url: &str, headers: &[(&str, String)], body: &str) -> Result<(u16, String), String> {
    let u = parse_url(url)?;
    if !is_lan_host(&u.host) {
        return Err("refusing to contact a non-local address".into());
    }
    let addr = (u.host.as_str(), u.port).to_socket_addrs().map_err(|e| e.to_string())?.next().ok_or("no address")?;
    let mut c = TcpStream::connect_timeout(&addr, Duration::from_secs(3)).map_err(|e| e.to_string())?;
    c.set_read_timeout(Some(Duration::from_secs(5))).ok();
    c.set_write_timeout(Some(Duration::from_secs(5))).ok();
    let mut req = format!("{method} {} HTTP/1.1\r\nHost: {}:{}\r\nConnection: close\r\n", u.path, u.host, u.port);
    for (k, v) in headers {
        req.push_str(&format!("{k}: {v}\r\n"));
    }
    req.push_str(&format!("Content-Length: {}\r\n\r\n{body}", body.len()));
    c.write_all(req.as_bytes()).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    let _ = c.take(MAX_RESPONSE as u64).read_to_end(&mut out);
    let text = String::from_utf8_lossy(&out).to_string();
    let status = text.split(' ').nth(1).and_then(|s| s.parse::<u16>().ok()).ok_or("no HTTP response")?;
    let body = text.split_once("\r\n\r\n").map(|x| x.1.to_string()).unwrap_or_default();
    Ok((status, body))
}

/// Text of the first `<tag>…</tag>` in `xml` (namespace prefixes ignored).
pub fn tag_text(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{tag}>");
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&format!("</{tag}>"))? + start;
    Some(xml[start..end].trim().to_string())
}

pub fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&apos;")
}

/// Resolve a control URL (absolute, root-relative or relative) against the description URL.
pub fn resolve(location: &str, control: &str) -> Result<String, String> {
    if control.starts_with("http://") {
        return Ok(control.to_string());
    }
    let u = parse_url(location)?;
    let base = format!("http://{}:{}", u.host, u.port);
    if control.starts_with('/') {
        Ok(format!("{base}{control}"))
    } else {
        let dir = u.path.rsplit_once('/').map(|x| x.0).unwrap_or("");
        Ok(format!("{base}{dir}/{control}"))
    }
}

/// Read a device description and pull out the name and AVTransport service.
pub fn parse_description(location: &str, xml: &str) -> Option<Renderer> {
    let name = tag_text(xml, "friendlyName").unwrap_or_else(|| "TV".to_string());
    let usn = tag_text(xml, "UDN");
    for chunk in xml.split("<service>").skip(1) {
        let svc = chunk.split("</service>").next().unwrap_or("");
        let stype = tag_text(svc, "serviceType")?;
        if stype.contains(":service:AVTransport:") {
            let control = resolve(location, &tag_text(svc, "controlURL")?).ok()?;
            let (a, b) = (parse_url(location).ok()?, parse_url(&control).ok()?);
            // The control address must be on the host that answered the search.
            if a.host != b.host || !is_lan_host(&b.host) {
                return None;
            }
            return Some(Renderer { id: usn.unwrap_or_else(|| control.clone()), name: xml_unescape(&name), control_url: control, service_type: stype });
        }
    }
    None
}

fn xml_unescape(s: &str) -> String {
    s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&")
}

/// LOCATION header of an SSDP reply, if present.
pub fn ssdp_location(reply: &str) -> Option<String> {
    reply.lines().find_map(|l| {
        let (k, v) = l.split_once(':')?;
        k.trim().eq_ignore_ascii_case("location").then(|| v.trim().to_string())
    })
}

/// Search the local network for TVs that accept pushed media. Takes `listen` to finish.
pub fn discover(listen: Duration) -> Result<Vec<Renderer>, String> {
    let sock = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    sock.set_read_timeout(Some(Duration::from_millis(400))).ok();
    sock.set_multicast_ttl_v4(2).ok();
    let msg = format!("M-SEARCH * HTTP/1.1\r\nHOST: {SSDP_ADDR}\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: {RENDERER_ST}\r\n\r\n");
    let target: SocketAddr = SSDP_ADDR.parse().map_err(|_| "bad address")?;
    let _ = sock.send_to(msg.as_bytes(), target);
    let _ = sock.send_to(msg.as_bytes(), target);
    let end = Instant::now() + listen;
    let mut locations: Vec<String> = Vec::new();
    let mut buf = [0u8; 2048];
    while Instant::now() < end {
        if let Ok((n, from)) = sock.recv_from(&mut buf) {
            if !matches!(from.ip(), IpAddr::V4(ip) if is_lan_host(&ip.to_string())) {
                continue;
            }
            if let Some(loc) = ssdp_location(&String::from_utf8_lossy(&buf[..n])) {
                if !locations.contains(&loc) {
                    locations.push(loc);
                }
            }
        }
    }
    let mut found: Vec<Renderer> = Vec::new();
    for loc in locations {
        if let Ok((200, xml)) = http("GET", &loc, &[], "") {
            if let Some(r) = parse_description(&loc, &xml) {
                if !found.iter().any(|f| f.id == r.id) {
                    found.push(r);
                }
            }
        }
    }
    Ok(found)
}

fn soap(r: &Renderer, action: &str, args: &str) -> Result<(), String> {
    let body = format!(
        "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:{action} xmlns:u=\"{}\"><InstanceID>0</InstanceID>{args}</u:{action}></s:Body></s:Envelope>",
        r.service_type
    );
    let headers = [
        ("Content-Type", "text/xml; charset=\"utf-8\"".to_string()),
        ("SOAPACTION", format!("\"{}#{action}\"", r.service_type)),
    ];
    match http("POST", &r.control_url, &headers, &body)? {
        (200, _) => Ok(()),
        (code, resp) => {
            let why = tag_text(&resp, "errorDescription").unwrap_or_default();
            Err(format!("The TV refused {action} (HTTP {code}{}{}).", if why.is_empty() { "" } else { ": " }, why))
        }
    }
}

/// DIDL-Lite metadata describing one image, as TVs expect with SetAVTransportURI.
pub fn didl(url: &str, mime: &str) -> String {
    format!(
        "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\"><item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>Blackbox</dc:title><upnp:class>object.item.imageItem.photo</upnp:class><res protocolInfo=\"http-get:*:{mime}:*\">{}</res></item></DIDL-Lite>",
        xml_escape(url)
    )
}

/// Tell the TV to show the image at `url` (served by this PC) and start it.
pub fn push(r: &Renderer, url: &str, mime: &str) -> Result<(), String> {
    let args = format!("<CurrentURI>{}</CurrentURI><CurrentURIMetaData>{}</CurrentURIMetaData>", xml_escape(url), xml_escape(&didl(url, mime)));
    soap(r, "SetAVTransportURI", &args)?;
    soap(r, "Play", "<Speed>1</Speed>")
}

/// Stop showing (the TV returns to its own screen).
pub fn stop(r: &Renderer) -> Result<(), String> {
    soap(r, "Stop", "")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};
    use std::thread;

    const DESC: &str = r#"<root><URLBase>http://x/</URLBase><device><friendlyName>Living Room &amp; TV</friendlyName><UDN>uuid:abc</UDN>
<serviceList><service><serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType><controlURL>/rc</controlURL></service>
<service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>/avt/ctl</controlURL></service></serviceList></device></root>"#;

    #[test]
    fn parses_urls_and_refuses_the_internet() {
        let u = parse_url("http://192.168.1.5:9197/dmr").unwrap();
        assert_eq!((u.host.as_str(), u.port, u.path.as_str()), ("192.168.1.5", 9197, "/dmr"));
        assert!(parse_url("https://192.168.1.5/").is_err());
        assert!(parse_url("http://user@192.168.1.5/").is_err());
        assert!(is_lan_host("192.168.1.5") && is_lan_host("10.0.0.2") && is_lan_host("169.254.1.1"));
        assert!(!is_lan_host("8.8.8.8") && !is_lan_host("example.com"));
        assert!(http("GET", "http://8.8.8.8/", &[], "").is_err());
    }

    #[test]
    fn reads_ssdp_replies_and_descriptions() {
        let reply = "HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nLocation: http://192.168.1.5:9197/dmr\r\nST: x\r\n\r\n";
        assert_eq!(ssdp_location(reply).as_deref(), Some("http://192.168.1.5:9197/dmr"));
        let r = parse_description("http://192.168.1.5:9197/dmr", DESC).unwrap();
        assert_eq!(r.name, "Living Room & TV");
        assert_eq!(r.control_url, "http://192.168.1.5:9197/avt/ctl");
        assert_eq!(r.id, "uuid:abc");
        // control address on a different host is rejected
        let evil = DESC.replace("/avt/ctl", "http://192.168.1.99/avt");
        assert!(parse_description("http://192.168.1.5:9197/dmr", &evil).is_none());
        assert_eq!(resolve("http://1.2.3.4:80/a/b.xml", "c").unwrap(), "http://1.2.3.4:80/a/c");
    }

    #[test]
    fn escapes_the_image_url_in_metadata() {
        let d = didl("http://192.168.1.2:8787/image.png?k=a&s=1", "image/png");
        assert!(d.contains("k=a&amp;s=1") && d.contains("imageItem") && d.contains("http-get:*:image/png:*"));
    }

    #[test]
    fn push_sends_set_uri_then_play() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let seen: Arc<Mutex<Vec<String>>> = Arc::default();
        let s2 = seen.clone();
        thread::spawn(move || {
            for _ in 0..2 {
                let (mut c, _) = l.accept().unwrap();
                let mut buf = vec![0u8; 16384];
                let n = c.read(&mut buf).unwrap();
                s2.lock().unwrap().push(String::from_utf8_lossy(&buf[..n]).to_string());
                c.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
            }
        });
        let r = Renderer { id: "i".into(), name: "TV".into(), control_url: format!("http://127.0.0.1:{port}/ctl"), service_type: "urn:schemas-upnp-org:service:AVTransport:1".into() };
        push(&r, "http://127.0.0.1:8787/image.png?k=a&s=1", "image/png").unwrap();
        let seen = seen.lock().unwrap();
        assert!(seen[0].contains("AVTransport:1#SetAVTransportURI") && seen[0].contains("CurrentURI>http://127.0.0.1:8787/image.png?k=a&amp;s=1<"));
        assert!(seen[1].contains("#Play"));
    }
}
