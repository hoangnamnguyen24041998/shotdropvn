use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

fn write_http_response(mut stream: TcpStream, status: &str, content_type: &str, body: &str) {
  let resp = format!(
    "HTTP/1.1 {}\r\nContent-Type: {}; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{}",
    status,
    content_type,
    body.len(),
    body
  );
  let _ = stream.write_all(resp.as_bytes());
  let _ = stream.flush();
}

const CALLBACK_HTML: &str = r#"<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ShotDropVN Desktop — Xác thực tài khoản</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F7F7F5;color:#111110;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}
    .card{max-width:420px;width:90%;background:#fff;border:1px solid #E4E4E0;border-radius:20px;padding:28px;text-align:center;box-shadow:0 8px 30px rgba(17,17,16,.06);}
    .badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;background:#DCFCE7;color:#166534;font-size:12px;font-weight:700;margin-bottom:14px;}
    h1{margin:0 0 8px;font-size:19px;font-weight:800;letter-spacing:-0.02em;}
    p{margin:0;font-size:13.5px;color:#4A4945;line-height:1.55;}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge" id="badge">ShotDropVN Studio</div>
    <h1 id="title">Đang hoàn tất đăng nhập...</h1>
    <p id="desc">Bạn có thể đóng tab trình duyệt này và quay lại ứng dụng ShotDropVN Desktop.</p>
  </div>
  <script>
    (function(){
      var search = window.location.search || "";
      var hash = window.location.hash ? window.location.hash.replace(/^#/, "") : "";
      if (search.indexOf("code=") !== -1 || search.indexOf("error=") !== -1) {
        document.getElementById("title").textContent = "Đăng nhập thành công!";
        return;
      }
      if (hash) {
        fetch("/auth/token?" + hash).then(function(){
          document.getElementById("title").textContent = "Đăng nhập thành công!";
        }).catch(function(){
          document.getElementById("title").textContent = "Không chuyển tiếp được phiên đăng nhập.";
        });
      }
    })();
  </script>
</body>
</html>"#;

pub fn start_loopback_listener(app: AppHandle) -> Result<String, String> {
  let listener =
    TcpListener::bind("127.0.0.1:0").map_err(|e| format!("Không mở được cổng OAuth cục bộ: {}", e))?;
  let port = listener
    .local_addr()
    .map_err(|e| format!("Lỗi đọc địa chỉ OAuth: {}", e))?
    .port();
  let _ = listener.set_nonblocking(true);

  std::thread::spawn(move || {
    let deadline = Instant::now() + Duration::from_secs(180);
    let mut handled_token = false;

    while Instant::now() < deadline && !handled_token {
      match listener.accept() {
        Ok((mut stream, _addr)) => {
          let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
          let mut buf = [0u8; 4096];
          let n = stream.read(&mut buf).unwrap_or(0);
          let req = String::from_utf8_lossy(&buf[..n]);
          let first_line = req.lines().next().unwrap_or("");
          let path_and_query = first_line.split_whitespace().nth(1).unwrap_or("/");

          if path_and_query.starts_with("/auth/token") {
            let full_url = format!("http://127.0.0.1:{}{}", port, path_and_query);
            let _ = app.emit("oauth-callback", full_url);
            write_http_response(stream, "200 OK", "text/plain", "OK");
            handled_token = true;
          } else if path_and_query.starts_with("/auth/callback") {
            if path_and_query.contains("code=") || path_and_query.contains("error=") {
              let full_url = format!("http://127.0.0.1:{}{}", port, path_and_query);
              let _ = app.emit("oauth-callback", full_url);
              handled_token = true;
            }
            write_http_response(stream, "200 OK", "text/html", CALLBACK_HTML);
          } else {
            write_http_response(stream, "404 Not Found", "text/plain", "Not Found");
          }
        }
        Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
          std::thread::sleep(Duration::from_millis(80));
        }
        Err(_) => break,
      }
    }
  });

  Ok(format!("http://127.0.0.1:{}/auth/callback", port))
}
