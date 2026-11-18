use serde::Serialize;
use sha2::{Digest, Sha256};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::{
  atomic::{AtomicBool, Ordering},
  Arc, Mutex,
};
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

const FTP_PORT: u16 = 2121;
const FTP_USER: &str = "shotdrop";
const FTP_PASS: &str = "1234";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FtpStatus {
  pub running: bool,
  pub port: u16,
  pub username: String,
  pub password: String,
  pub primary_ip: Option<String>,
  pub all_ips: Vec<String>,
  pub received_count: usize,
  pub auto_push_to_qr: bool,
  pub error: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FtpPhotoReceivedEvent {
  pub id: String,
  pub path: String,
  pub filename: String,
  pub size: u64,
  pub sha256: String,
  pub auto_pushed: bool,
  pub created_at: u64,
}

pub struct FtpServerManager {
  running: Arc<AtomicBool>,
  auto_push_to_qr: Arc<AtomicBool>,
  received_count: Arc<std::sync::atomic::AtomicUsize>,
  target_inbox: Arc<Mutex<Option<PathBuf>>>,
  target_outbox: Arc<Mutex<Option<PathBuf>>>,
  shutdown_tx: Arc<Mutex<Option<oneshot::Sender<()>>>>,
}

impl FtpServerManager {
  pub fn new() -> Self {
    Self {
      running: Arc::new(AtomicBool::new(false)),
      auto_push_to_qr: Arc::new(AtomicBool::new(true)),
      received_count: Arc::new(std::sync::atomic::AtomicUsize::new(0)),
      target_inbox: Arc::new(Mutex::new(None)),
      target_outbox: Arc::new(Mutex::new(None)),
      shutdown_tx: Arc::new(Mutex::new(None)),
    }
  }

  pub fn set_folders(&self, inbox: PathBuf, outbox: PathBuf) {
    if let Ok(mut guard) = self.target_inbox.lock() {
      *guard = Some(inbox);
    }
    if let Ok(mut guard) = self.target_outbox.lock() {
      *guard = Some(outbox);
    }
  }

  pub fn set_auto_push(&self, enabled: bool) {
    self.auto_push_to_qr.store(enabled, Ordering::SeqCst);
  }

  pub fn status(&self, err: Option<String>) -> FtpStatus {
    let all_ips = detect_local_ipv4s();
    let primary_ip = all_ips.first().cloned();
    FtpStatus {
      running: self.running.load(Ordering::SeqCst),
      port: FTP_PORT,
      username: FTP_USER.to_string(),
      password: FTP_PASS.to_string(),
      primary_ip,
      all_ips,
      received_count: self.received_count.load(Ordering::SeqCst),
      auto_push_to_qr: self.auto_push_to_qr.load(Ordering::SeqCst),
      error: err,
    }
  }

  pub fn stop(&self) -> FtpStatus {
    if let Ok(mut guard) = self.shutdown_tx.lock() {
      if let Some(tx) = guard.take() {
        let _ = tx.send(());
      }
    }
    self.running.store(false, Ordering::SeqCst);
    self.status(None)
  }

  pub fn start(&self, app: AppHandle) -> FtpStatus {
    if self.running.load(Ordering::SeqCst) {
      return self.status(None);
    }

    let (tx, mut rx) = oneshot::channel::<()>();
    if let Ok(mut guard) = self.shutdown_tx.lock() {
      *guard = Some(tx);
    }

    let running_flag = self.running.clone();
    let auto_push_flag = self.auto_push_to_qr.clone();
    let count_flag = self.received_count.clone();
    let inbox_ref = self.target_inbox.clone();
    let outbox_ref = self.target_outbox.clone();

    running_flag.store(true, Ordering::SeqCst);

    tauri::async_runtime::spawn(async move {
      let addr = SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), FTP_PORT);
      let listener = match TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
          running_flag.store(false, Ordering::SeqCst);
          let _ = app.emit(
            "shotdrop-ftp-error",
            format!("Không mở được cổng FTP {}: {}", FTP_PORT, e),
          );
          return;
        }
      };

      loop {
        tokio::select! {
          _ = &mut rx => {
            break;
          }
          accepted = listener.accept() => {
            match accepted {
              Ok((stream, _peer)) => {
                let app_clone = app.clone();
                let auto_clone = auto_push_flag.clone();
                let cnt_clone = count_flag.clone();
                let inbox_clone = inbox_ref.clone();
                let outbox_clone = outbox_ref.clone();
                tokio::spawn(async move {
                  handle_ftp_client(
                    stream,
                    app_clone,
                    auto_clone,
                    cnt_clone,
                    inbox_clone,
                    outbox_clone,
                  ).await;
                });
              }
              Err(_) => break,
            }
          }
        }
      }
      running_flag.store(false, Ordering::SeqCst);
    });

    self.status(None)
  }
}

pub fn detect_local_ipv4s() -> Vec<String> {
  let mut ips: Vec<String> = Vec::new();
  if let Ok(ifaces) = if_addrs::get_if_addrs() {
    for iface in ifaces {
      if iface.is_loopback() {
        continue;
      }
      if let IpAddr::V4(v4) = iface.ip() {
        let s = v4.to_string();
        if s.starts_with("169.254.") {
          continue;
        }
        // Prefer typical Wi-Fi / Hotspot LAN subnets first
        if s.starts_with("192.168.") || s.starts_with("172.20.") || s.starts_with("10.") {
          ips.insert(0, s);
        } else {
          ips.push(s);
        }
      }
    }
  }
  ips.dedup();
  ips
}

async fn handle_ftp_client(
  control: TcpStream,
  app: AppHandle,
  auto_push_to_qr: Arc<AtomicBool>,
  received_count: Arc<std::sync::atomic::AtomicUsize>,
  target_inbox: Arc<Mutex<Option<PathBuf>>>,
  target_outbox: Arc<Mutex<Option<PathBuf>>>,
) {
  let local_ip = control
    .local_addr()
    .map(|a| a.ip())
    .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST));
  let (read_half, mut write_half) = control.into_split();
  let mut reader = BufReader::new(read_half);

  let _ = write_half.write_all(b"220 ShotDropVN Desktop FTP Ready\r\n").await;
  let mut pasv_listener: Option<TcpListener> = None;
  let mut cwd = String::from("/");
  let mut line = String::new();

  loop {
    line.clear();
    let n = match reader.read_line(&mut line).await {
      Ok(n) => n,
      Err(_) => break,
    };
    if n == 0 {
      break;
    }

    let trimmed = line.trim();
    if trimmed.is_empty() {
      continue;
    }
    let mut parts = trimmed.splitn(2, ' ');
    let cmd = parts.next().unwrap_or("").to_ascii_uppercase();
    let arg = parts.next().unwrap_or("").trim();

    match cmd.as_str() {
      "USER" => {
        let _ = write_half.write_all(b"331 User name okay, need password.\r\n").await;
      }
      "PASS" => {
        let _ = write_half.write_all(b"230 User logged in, proceed.\r\n").await;
      }
      "SYST" => {
        let _ = write_half.write_all(b"215 UNIX Type: L8\r\n").await;
      }
      "FEAT" => {
        let _ = write_half
          .write_all(b"211-Features:\r\n UTF8\r\n SIZE\r\n PASV\r\n EPSV\r\n211 End\r\n")
          .await;
      }
      "OPTS" | "TYPE" | "MODE" | "STRU" | "NOOP" | "ALLO" => {
        let _ = write_half.write_all(b"200 Command okay.\r\n").await;
      }
      "PWD" | "XPWD" => {
        let resp = format!("257 \"{}\" is current directory.\r\n", cwd);
        let _ = write_half.write_all(resp.as_bytes()).await;
      }
      "CWD" | "XCWD" => {
        if !arg.is_empty() {
          cwd = if arg.starts_with('/') {
            arg.to_string()
          } else {
            format!("/{}", arg)
          };
        }
        let _ = write_half.write_all(b"250 Directory changed.\r\n").await;
      }
      "MKD" | "XMKD" => {
        let resp = format!("257 \"{}\" created.\r\n", arg);
        let _ = write_half.write_all(resp.as_bytes()).await;
      }
      "SIZE" => {
        let _ = write_half.write_all(b"550 File not found.\r\n").await;
      }
      "PASV" => {
        if let Ok(listener) = TcpListener::bind("0.0.0.0:0").await {
          if let Ok(addr) = listener.local_addr() {
            let port = addr.port();
            let ip_v4 = match local_ip {
              IpAddr::V4(v4) if !v4.is_unspecified() => v4,
              _ => Ipv4Addr::new(127, 0, 0, 1),
            };
            let o = ip_v4.octets();
            let p1 = port >> 8;
            let p2 = port & 0xff;
            pasv_listener = Some(listener);
            let msg = format!(
              "227 Entering Passive Mode ({},{},{},{},{},{}).\r\n",
              o[0], o[1], o[2], o[3], p1, p2
            );
            let _ = write_half.write_all(msg.as_bytes()).await;
            continue;
          }
        }
        let _ = write_half.write_all(b"425 Cannot open passive connection.\r\n").await;
      }
      "EPSV" => {
        if let Ok(listener) = TcpListener::bind("0.0.0.0:0").await {
          if let Ok(addr) = listener.local_addr() {
            let port = addr.port();
            pasv_listener = Some(listener);
            let msg = format!("229 Entering Extended Passive Mode (|||{}|).\r\n", port);
            let _ = write_half.write_all(msg.as_bytes()).await;
            continue;
          }
        }
        let _ = write_half.write_all(b"425 Cannot open passive connection.\r\n").await;
      }
      "LIST" | "NLST" | "MLSD" => {
        if let Some(listener) = pasv_listener.take() {
          let _ = write_half
            .write_all(b"150 Here comes the directory listing.\r\n")
            .await;
          if let Ok((mut data_sock, _)) = listener.accept().await {
            let _ = data_sock.shutdown().await;
          }
          let _ = write_half.write_all(b"226 Directory send OK.\r\n").await;
        } else {
          let _ = write_half.write_all(b"425 Use PASV first.\r\n").await;
        }
      }
      "STOR" | "APPE" => {
        let filename = std::path::Path::new(arg)
          .file_name()
          .and_then(|s| s.to_str())
          .unwrap_or("CAMERA_PHOTO.JPG")
          .to_string();

        if let Some(listener) = pasv_listener.take() {
          let _ = write_half
            .write_all(b"150 Ok to send data.\r\n")
            .await;
          if let Ok((mut data_sock, _)) = listener.accept().await {
            let mut bytes = Vec::with_capacity(4 * 1024 * 1024);
            let _ = data_sock.read_to_end(&mut bytes).await;
            let _ = write_half.write_all(b"226 Transfer complete.\r\n").await;

            let lower = filename.to_ascii_lowercase();
            if (lower.ends_with(".jpg") || lower.ends_with(".jpeg")) && !bytes.is_empty() {
              let now_ms = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);

              let inbox_dir = target_inbox
                .lock()
                .ok()
                .and_then(|g| g.clone())
                .unwrap_or_else(|| {
                  dirs::picture_dir()
                    .unwrap_or_else(std::env::temp_dir)
                    .join("ShotDropVN")
                    .join("Inbox")
                });
              let _ = tokio::fs::create_dir_all(&inbox_dir).await;

              let clean_name = format!("FTP_{}_{}", now_ms, filename);
              let dest_inbox = inbox_dir.join(&clean_name);
              if tokio::fs::write(&dest_inbox, &bytes).await.is_ok() {
                let mut auto_pushed = false;
                if auto_push_to_qr.load(Ordering::SeqCst) {
                  if let Some(outbox_dir) = target_outbox.lock().ok().and_then(|g| g.clone()) {
                    let _ = tokio::fs::create_dir_all(&outbox_dir).await;
                    let dest_outbox = outbox_dir.join(&clean_name);
                    if tokio::fs::write(&dest_outbox, &bytes).await.is_ok() {
                      auto_pushed = true;
                    }
                  }
                }

                let mut hasher = Sha256::new();
                hasher.update(&bytes);
                let sha = hex::encode(hasher.finalize());
                received_count.fetch_add(1, Ordering::SeqCst);

                let evt = FtpPhotoReceivedEvent {
                  id: format!("ftp_{}", now_ms),
                  path: dest_inbox.to_string_lossy().to_string(),
                  filename: filename.clone(),
                  size: bytes.len() as u64,
                  sha256: sha,
                  auto_pushed,
                  created_at: now_ms,
                };
                let _ = app.emit("shotdrop-ftp-photo", evt);
              }
            }
          } else {
            let _ = write_half.write_all(b"425 Data connection failed.\r\n").await;
          }
        } else {
          let _ = write_half.write_all(b"425 Use PASV first.\r\n").await;
        }
      }
      "QUIT" => {
        let _ = write_half.write_all(b"221 Goodbye.\r\n").await;
        break;
      }
      _ => {
        let _ = write_half.write_all(b"502 Command not implemented.\r\n").await;
      }
    }
  }
}
