use crate::sdx;
use base64::Engine;
use image::ImageFormat;
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use rusqlite::{params, Connection};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutboxCandidate {
  pub path: String,
  pub filename: String,
  pub size: u64,
  pub sha256: String,
  pub encoded_base64: String,
  pub content_type: String,
  pub was_resized: bool,
  pub thumb_base64: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InboundSavedResult {
  pub saved_path: String,
  pub filename: String,
  pub size: u64,
  pub was_decoded_sdx: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncFoldersStatus {
  pub root_dir: Option<String>,
  pub inbox_dir: Option<String>,
  pub outbox_dir: Option<String>,
  pub watching: bool,
}

pub struct SyncEngine {
  db: Arc<Mutex<Connection>>,
  root_dir: Arc<Mutex<Option<PathBuf>>>,
  watcher: Arc<Mutex<Option<RecommendedWatcher>>>,
}

impl SyncEngine {
  pub fn new(app_data_dir: PathBuf) -> Result<Self, String> {
    std::fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
    let db_path = app_data_dir.join("shotdrop_sync_state.sqlite3");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    conn
      .execute_batch(
        "
        CREATE TABLE IF NOT EXISTS processed_sync (
          key TEXT PRIMARY KEY,
          direction TEXT NOT NULL,
          session_id TEXT NOT NULL,
          filename TEXT NOT NULL,
          local_path TEXT,
          created_at INTEGER NOT NULL
        );
        ",
      )
      .map_err(|e| e.to_string())?;

    Ok(Self {
      db: Arc::new(Mutex::new(conn)),
      root_dir: Arc::new(Mutex::new(None)),
      watcher: Arc::new(Mutex::new(None)),
    })
  }

  pub fn has_processed(&self, key: &str) -> bool {
    let Ok(conn) = self.db.lock() else {
      return false;
    };
    conn
      .query_row(
        "SELECT 1 FROM processed_sync WHERE key = ?1 LIMIT 1",
        params![key],
        |_| Ok(true),
      )
      .unwrap_or(false)
  }

  pub fn mark_processed(
    &self,
    key: &str,
    direction: &str,
    session_id: &str,
    filename: &str,
    local_path: Option<&str>,
  ) {
    let now = std::time::SystemTime::now()
      .duration_since(std::time::UNIX_EPOCH)
      .map(|d| d.as_secs() as i64)
      .unwrap_or(0);
    if let Ok(conn) = self.db.lock() {
      let _ = conn.execute(
        "INSERT OR REPLACE INTO processed_sync (key, direction, session_id, filename, local_path, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![key, direction, session_id, filename, local_path, now],
      );
    }
  }

  pub fn set_root_folder(&self, root: PathBuf) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let inbox = root.join("Inbox");
    let outbox = root.join("Outbox");
    std::fs::create_dir_all(&inbox).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&outbox).map_err(|e| e.to_string())?;
    if let Ok(mut guard) = self.root_dir.lock() {
      *guard = Some(root.clone());
    }
    Ok((root, inbox, outbox))
  }

  pub fn folders(&self) -> SyncFoldersStatus {
    let root = self.root_dir.lock().ok().and_then(|g| g.clone());
    let inbox = root.as_ref().map(|r| r.join("Inbox").to_string_lossy().to_string());
    let outbox = root.as_ref().map(|r| r.join("Outbox").to_string_lossy().to_string());
    let watching = self.watcher.lock().map(|g| g.is_some()).unwrap_or(false);
    SyncFoldersStatus {
      root_dir: root.map(|r| r.to_string_lossy().to_string()),
      inbox_dir: inbox,
      outbox_dir: outbox,
      watching,
    }
  }

  pub fn stop_watcher(&self) -> SyncFoldersStatus {
    if let Ok(mut guard) = self.watcher.lock() {
      *guard = None;
    }
    self.folders()
  }

  pub fn start_watcher(&self, app: AppHandle) -> Result<SyncFoldersStatus, String> {
    let outbox = self
      .root_dir
      .lock()
      .ok()
      .and_then(|g| g.clone())
      .map(|r| r.join("Outbox"))
      .ok_or_else(|| "Chưa chọn thư mục đồng bộ (Inbox / Outbox).".to_string())?;

    std::fs::create_dir_all(&outbox).map_err(|e| e.to_string())?;

    let app_clone = app.clone();
    let mut watcher = RecommendedWatcher::new(
      move |res: Result<Event, notify::Error>| {
        if let Ok(event) = res {
          let relevant = matches!(
            event.kind,
            EventKind::Create(_) | EventKind::Modify(_)
          );
          if !relevant {
            return;
          }
          for path in event.paths {
            if is_supported_image(&path) {
              let _ = app_clone.emit(
                "shotdrop-outbox-file",
                path.to_string_lossy().to_string(),
              );
            }
          }
        }
      },
      Config::default(),
    )
    .map_err(|e| format!("Không khởi tạo được Watcher: {}", e))?;

    watcher
      .watch(&outbox, RecursiveMode::NonRecursive)
      .map_err(|e| format!("Không watch được Outbox: {}", e))?;

    if let Ok(mut guard) = self.watcher.lock() {
      *guard = Some(watcher);
    }
    Ok(self.folders())
  }
}

pub fn is_supported_image(path: &Path) -> bool {
  if !path.is_file() {
    return false;
  }
  let name = path
    .file_name()
    .and_then(|s| s.to_str())
    .unwrap_or("");
  if name.starts_with('.') || name.starts_with("~$") {
    return false;
  }
  let ext = path
    .extension()
    .and_then(|s| s.to_str())
    .unwrap_or("")
    .to_ascii_lowercase();
  matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp")
}

pub fn scan_outbox_files(outbox_dir: &Path) -> Vec<String> {
  let mut list = Vec::new();
  let mut seen = HashSet::new();
  if let Ok(entries) = std::fs::read_dir(outbox_dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if is_supported_image(&path) {
        let s = path.to_string_lossy().to_string();
        if seen.insert(s.clone()) {
          list.push(s);
        }
      }
    }
  }
  list.sort();
  list
}

pub fn prepare_file_for_upload(
  file_path: &Path,
  max_edge_px: Option<u32>,
  encode_sdx: bool,
) -> Result<OutboxCandidate, String> {
  // Small debounce if camera/Lightroom just started writing
  std::thread::sleep(std::time::Duration::from_millis(120));

  let raw_bytes = std::fs::read(file_path).map_err(|e| format!("Không đọc được file: {}", e))?;
  if raw_bytes.is_empty() {
    return Err("File rỗng hoặc đang được ghi dở".to_string());
  }

  let mut hasher = Sha256::new();
  hasher.update(&raw_bytes);
  let sha256 = hex::encode(hasher.finalize());

  let filename = file_path
    .file_name()
    .and_then(|s| s.to_str())
    .unwrap_or("PHOTO.JPG")
    .to_string();
  let ext = file_path
    .extension()
    .and_then(|s| s.to_str())
    .unwrap_or("jpg")
    .to_ascii_lowercase();

  let mut upload_bytes = raw_bytes.clone();
  let mut was_resized = false;
  let mut thumb_base64: Option<String> = None;

  if let Ok(img) = image::load_from_memory(&raw_bytes) {
    let w = img.width();
    let h = img.height();

    if let Some(max_dim) = max_edge_px {
      if w.max(h) > max_dim {
        let resized = img.resize(max_dim, max_dim, image::imageops::FilterType::Lanczos3);
        let mut cursor = Cursor::new(Vec::new());
        if resized.write_to(&mut cursor, ImageFormat::Jpeg).is_ok() {
          upload_bytes = cursor.into_inner();
          was_resized = true;
        }
      }
    }

    // Generate lightweight 640px JPEG thumbnail (~35-60 KB) for instant Web gallery grid loading
    let thumb_img = if w.max(h) > 640 {
      img.resize(640, 640, image::imageops::FilterType::Triangle)
    } else {
      img
    };
    let rgb = thumb_img.to_rgb8();
    let mut thumb_buf = Vec::new();
    let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut thumb_buf, 78);
    if encoder.encode_image(&rgb).is_ok() && !thumb_buf.is_empty() {
      thumb_base64 = Some(base64::engine::general_purpose::STANDARD.encode(&thumb_buf));
    }
  }

  let final_bytes = if encode_sdx {
    sdx::encode_sdx_bytes(&upload_bytes, &ext, sdx::DEFAULT_SECRET)
  } else {
    upload_bytes
  };

  let encoded_base64 = base64::engine::general_purpose::STANDARD.encode(&final_bytes);
  let content_type = if encode_sdx {
    "image/jpeg".to_string()
  } else {
    match ext.as_str() {
      "png" => "image/png".to_string(),
      "webp" => "image/webp".to_string(),
      _ => "image/jpeg".to_string(),
    }
  };

  Ok(OutboxCandidate {
    path: file_path.to_string_lossy().to_string(),
    filename,
    size: final_bytes.len() as u64,
    sha256,
    encoded_base64,
    content_type,
    was_resized,
    thumb_base64,
  })
}
