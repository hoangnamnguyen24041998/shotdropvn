mod ftp_server;
mod rust_core;
mod sdx;
mod sync_engine;

use ftp_server::{FtpServerManager, FtpStatus};
use rust_core::{
  encode_sdx_native, get_rust_engine_info, normalize_phone_vn_native, parse_join_code_native,
  sanitize_username_native,
};
use std::path::PathBuf;
use std::sync::Arc;
use sync_engine::{
  prepare_file_for_upload, scan_outbox_files, InboundSavedResult, OutboxCandidate, SyncEngine,
  SyncFoldersStatus,
};
use tauri::{
  menu::{Menu, MenuItem},
  tray::TrayIconBuilder,
  AppHandle, Emitter, Manager, State,
};
use tauri_plugin_deep_link::DeepLinkExt;

struct AppState {
  sync: Arc<SyncEngine>,
  ftp: Arc<FtpServerManager>,
}

#[tauri::command]
fn set_sync_root_folder(state: State<'_, AppState>, path: String) -> Result<SyncFoldersStatus, String> {
  let root = PathBuf::from(path);
  let (_root, inbox, outbox) = state.sync.set_root_folder(root)?;
  state.ftp.set_folders(inbox, outbox);
  Ok(state.sync.folders())
}

#[tauri::command]
fn get_sync_folders(state: State<'_, AppState>) -> SyncFoldersStatus {
  state.sync.folders()
}

#[tauri::command]
fn start_outbox_watcher(app: AppHandle, state: State<'_, AppState>) -> Result<SyncFoldersStatus, String> {
  state.sync.start_watcher(app)
}

#[tauri::command]
fn stop_outbox_watcher(state: State<'_, AppState>) -> SyncFoldersStatus {
  state.sync.stop_watcher()
}

#[tauri::command]
fn scan_outbox_now(state: State<'_, AppState>) -> Vec<String> {
  let Some(outbox) = state.sync.folders().outbox_dir else {
    return Vec::new();
  };
  scan_outbox_files(&PathBuf::from(outbox))
}

#[tauri::command]
fn prepare_upload_file(
  state: State<'_, AppState>,
  session_id: String,
  file_path: String,
  max_edge_px: Option<u32>,
  encode_sdx: bool,
  skip_if_processed: bool,
) -> Result<Option<OutboxCandidate>, String> {
  let p = PathBuf::from(&file_path);
  let candidate = prepare_file_for_upload(&p, max_edge_px, encode_sdx)?;
  let key = format!("up:{}:{}", session_id, candidate.sha256);
  if skip_if_processed && state.sync.has_processed(&key) {
    return Ok(None);
  }
  Ok(Some(candidate))
}

#[tauri::command]
fn mark_upload_done(
  state: State<'_, AppState>,
  session_id: String,
  sha256: String,
  filename: String,
  file_path: String,
) {
  let key = format!("up:{}:{}", session_id, sha256);
  state
    .sync
    .mark_processed(&key, "outbound", &session_id, &filename, Some(&file_path));
}

#[tauri::command]
async fn save_inbound_photo(
  state: State<'_, AppState>,
  session_id: String,
  photo_id: String,
  image_url: String,
  filename_hint: Option<String>,
) -> Result<Option<InboundSavedResult>, String> {
  let key = format!("down:{}:{}", session_id, photo_id);
  if state.sync.has_processed(&key) {
    return Ok(None);
  }

  let inbox_dir = state
    .sync
    .folders()
    .inbox_dir
    .map(PathBuf::from)
    .ok_or_else(|| "Chưa chọn thư mục đồng bộ (Inbox).".to_string())?;

  tokio::fs::create_dir_all(&inbox_dir)
    .await
    .map_err(|e| e.to_string())?;

  let resp = reqwest::get(&image_url)
    .await
    .map_err(|e| format!("Lỗi tải ảnh về Inbox: {}", e))?;
  if !resp.status().is_success() {
    return Err(format!("HTTP {} khi tải ảnh", resp.status()));
  }
  let raw = resp.bytes().await.map_err(|e| e.to_string())?;
  let (decoded, ext, was_sdx) = sdx::decode_sdx_or_passthrough(&raw, sdx::DEFAULT_SECRET);

  let safe_base = filename_hint
    .unwrap_or_else(|| format!("SHOT_{}", photo_id.chars().take(8).collect::<String>()))
    .replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
  let final_name = if safe_base.to_ascii_lowercase().ends_with(&format!(".{}", ext)) {
    safe_base
  } else {
    format!("{}.{}", safe_base, ext)
  };
  let dest = inbox_dir.join(&final_name);
  tokio::fs::write(&dest, &decoded)
    .await
    .map_err(|e| format!("Không ghi được vào Inbox: {}", e))?;

  let dest_str = dest.to_string_lossy().to_string();
  state
    .sync
    .mark_processed(&key, "inbound", &session_id, &final_name, Some(&dest_str));

  Ok(Some(InboundSavedResult {
    saved_path: dest_str,
    filename: final_name,
    size: decoded.len() as u64,
    was_decoded_sdx: was_sdx,
  }))
}

#[tauri::command]
fn start_ftp_server(app: AppHandle, state: State<'_, AppState>) -> FtpStatus {
  if let Some(inbox) = state.sync.folders().inbox_dir {
    if let Some(outbox) = state.sync.folders().outbox_dir {
      state.ftp.set_folders(PathBuf::from(inbox), PathBuf::from(outbox));
    }
  }
  state.ftp.start(app)
}

#[tauri::command]
fn stop_ftp_server(state: State<'_, AppState>) -> FtpStatus {
  state.ftp.stop()
}

#[tauri::command]
fn get_ftp_status(state: State<'_, AppState>) -> FtpStatus {
  state.ftp.status(None)
}

#[tauri::command]
fn set_ftp_auto_push(state: State<'_, AppState>, enabled: bool) -> FtpStatus {
  state.ftp.set_auto_push(enabled);
  state.ftp.status(None)
}

#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), String> {
  #[cfg(target_os = "macos")]
  {
    std::process::Command::new("open")
      .arg(&path)
      .spawn()
      .map_err(|e| e.to_string())?;
  }
  #[cfg(target_os = "windows")]
  {
    std::process::Command::new("explorer")
      .arg(&path)
      .spawn()
      .map_err(|e| e.to_string())?;
  }
  #[cfg(all(unix, not(target_os = "macos")))]
  {
    std::process::Command::new("xdg-open")
      .arg(&path)
      .spawn()
      .map_err(|e| e.to_string())?;
  }
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
      if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.set_focus();
      }
    }))
    .plugin(tauri_plugin_deep_link::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_shell::init())
    .setup(|app| {
      #[cfg(any(target_os = "linux", windows))]
      {
        let _ = app.deep_link().register_all();
      }

      let deep_link_handle = app.handle().clone();
      app.deep_link().on_open_url(move |event| {
        for url in event.urls() {
          let _ = deep_link_handle.emit("oauth-callback", url.to_string());
        }
        if let Some(win) = deep_link_handle.get_webview_window("main") {
          let _ = win.show();
          let _ = win.set_focus();
        }
      });

      let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("shotdropvn-desktop"));

      let sync = Arc::new(SyncEngine::new(data_dir)?);
      let ftp = Arc::new(FtpServerManager::new());

      // Auto-initialize default folder ~/Pictures/ShotDropVN so 2-way sync is immediately ready
      if let Some(pics) = dirs::picture_dir() {
        let default_root = pics.join("ShotDropVN");
        if let Ok((_root, inbox, outbox)) = sync.set_root_folder(default_root) {
          ftp.set_folders(inbox, outbox);
        }
      }

      app.manage(AppState { sync, ftp });

      // Setup lightweight System Tray menu
      let show_i = MenuItem::with_id(app, "show", "Mở ShotDropVN Desktop", true, None::<&str>)?;
      let quit_i = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
      let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

      let mut tray_builder = TrayIconBuilder::new().menu(&menu);
      if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
      }
      let _tray = tray_builder
        .on_menu_event(|app, event| match event.id.as_ref() {
          "show" => {
            if let Some(win) = app.get_webview_window("main") {
              let _ = win.show();
              let _ = win.set_focus();
            }
          }
          "quit" => {
            app.exit(0);
          }
          _ => {}
        })
        .build(app)?;

      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      set_sync_root_folder,
      get_sync_folders,
      start_outbox_watcher,
      stop_outbox_watcher,
      scan_outbox_now,
      prepare_upload_file,
      mark_upload_done,
      save_inbound_photo,
      start_ftp_server,
      stop_ftp_server,
      get_ftp_status,
      set_ftp_auto_push,
      reveal_in_folder,
      get_rust_engine_info,
      parse_join_code_native,
      normalize_phone_vn_native,
      sanitize_username_native,
      encode_sdx_native
    ])
    .run(tauri::generate_context!())
    .expect("error while running ShotDropVN Desktop");
}
