//! The Rust port of `src/config/backendConfig.ts`.

#![forbid(unsafe_code)]

use std::cell::RefCell;

const DEFAULT_SUPABASE_PROJECT_URL: &str = "https://larjhgvrctokpwfhrlpc.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY: &str = "sb_publishable_Xdor_OSHSSVTzoauwrzdyg_eEMr4QeN";
const DEFAULT_MEDIA_CODEC_SECRET: &str = "shotdrop-sdx-v1-2026";
const PRODUCTION_WEB_URL: &str = "https://web-six-alpha-35.vercel.app";

fn js_trim(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

#[derive(Clone, Debug)]
struct RuntimeConfig {
    provider: String,
    codec_mode: String,
    codec_secret: String,
    encoded_upload_mime_type: String,
    supabase_url: String,
    supabase_anon_key: String,
    storage_bucket: String,
    sessions_table: String,
    photos_table: String,
    custom_rest_base_url: String,
    custom_rest_auth_token: String,
    web_origin: String,
}

impl Default for RuntimeConfig {
    fn default() -> Self {
        Self {
            provider: "supabase".to_string(),
            codec_mode: "sdx-v1".to_string(),
            codec_secret: DEFAULT_MEDIA_CODEC_SECRET.to_string(),
            encoded_upload_mime_type: "image/jpeg".to_string(),
            supabase_url: DEFAULT_SUPABASE_PROJECT_URL.to_string(),
            supabase_anon_key: DEFAULT_SUPABASE_PUBLISHABLE_KEY.to_string(),
            storage_bucket: "shotdrop_photos".to_string(),
            sessions_table: "sessions".to_string(),
            photos_table: "photos".to_string(),
            custom_rest_base_url: PRODUCTION_WEB_URL.to_string(),
            custom_rest_auth_token: String::new(),
            web_origin: PRODUCTION_WEB_URL.to_string(),
        }
    }
}

thread_local! {
    static CONFIG: RefCell<RuntimeConfig> = RefCell::new(RuntimeConfig::default());
}

/// Port of `isUsablePublicWebOrigin` (`src/config/backendConfig.ts:54`).
pub fn is_usable_public_web_origin(url: Option<String>) -> Result<bool, String> {
    let raw = url.unwrap_or_default();
    let trimmed = js_trim(&raw);
    let normalized = trimmed.strip_suffix('/').unwrap_or(trimmed);
    if !normalized.starts_with("http://") && !normalized.starts_with("https://") {
        return Ok(false);
    }
    Ok(!normalized.contains("localhost")
        && !normalized.contains("192.168.")
        && !normalized.contains("127.0.0.1")
        && !normalized.contains(".trycloudflare.com")
        && !normalized.contains("shotdropvn-web.onrender.com")
        && !normalized.contains("shotdropvn.onrender.com"))
}

/// Port of `isValidAnonKey` (`src/config/backendConfig.ts:73`).
pub fn is_valid_anon_key(key: Option<String>) -> Result<bool, String> {
    let raw = key.unwrap_or_default();
    let k = js_trim(&raw);
    let utf16_len = k.encode_utf16().count();
    Ok(!k.is_empty()
        && utf16_len > 20
        && !k.contains("PASTE_YOUR_ANON_KEY")
        && !k.contains("placeholder"))
}

/// Port of `getBackendConfig` (`src/config/backendConfig.ts:141`).
pub fn get_backend_config() -> Result<serde_json::Value, String> {
    CONFIG.with(|cell| {
        let cfg = cell.borrow();
        Ok(serde_json::json!({
            "provider": cfg.provider,
            "codec": {
                "mode": cfg.codec_mode,
                "secret": cfg.codec_secret,
                "encodedUploadMimeType": cfg.encoded_upload_mime_type,
            },
            "supabase": {
                "url": cfg.supabase_url,
                "anonKey": cfg.supabase_anon_key,
                "storageBucket": cfg.storage_bucket,
                "sessionsTable": cfg.sessions_table,
                "photosTable": cfg.photos_table,
            },
            "customRest": {
                "baseUrl": cfg.custom_rest_base_url,
                "authToken": cfg.custom_rest_auth_token,
                "endpoints": {
                    "createSession": "/api/sync",
                    "getSession": "/api/sync",
                    "endAllSessions": "/api/sync",
                    "listPhotos": "/api/sync",
                    "uploadPhoto": "/api/sync",
                    "deletePhotos": "/api/sync",
                },
            },
            "webOrigin": cfg.web_origin,
        }))
    })
}

fn non_empty_str<'a>(
    obj: &'a serde_json::Map<String, serde_json::Value>,
    key: &str,
) -> Option<&'a str> {
    obj.get(key)
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
}

/// Port of `updateBackendConfig` (`src/config/backendConfig.ts:145`).
pub fn update_backend_config(patch: serde_json::Value) -> Result<(), String> {
    if patch.is_null() {
        return Err("Cannot read properties of null (reading 'provider')".to_string());
    }
    if crate::js::is_undefined(&patch) {
        return Err("Cannot read properties of undefined (reading 'provider')".to_string());
    }
    let Some(obj) = patch.as_object() else {
        return Ok(());
    };
    CONFIG.with(|cell| {
        let mut cfg = cell.borrow_mut();
        if let Some(p) = non_empty_str(obj, "provider") {
            cfg.provider = p.to_string();
        }
        if let Some(m) = non_empty_str(obj, "codecMode") {
            cfg.codec_mode = m.to_string();
        }
        if let Some(s) = non_empty_str(obj, "codecSecret") {
            cfg.codec_secret = s.to_string();
        }
        if let Some(u) = non_empty_str(obj, "supabaseUrl") {
            cfg.supabase_url = js_trim(u).to_string();
        }
        if let Some(k) = non_empty_str(obj, "supabaseAnonKey")
            && is_valid_anon_key(Some(k.to_string())).unwrap_or(false)
        {
            cfg.supabase_anon_key = js_trim(k).to_string();
        }
        if let Some(b) = non_empty_str(obj, "storageBucket") {
            cfg.storage_bucket = js_trim(b).to_string();
        }
        if let Some(base) = non_empty_str(obj, "customRestBaseUrl") {
            let trimmed = js_trim(base);
            cfg.custom_rest_base_url = trimmed.strip_suffix('/').unwrap_or(trimmed).to_string();
        }
        if let Some(tok_val) = obj.get("customRestAuthToken")
            && !crate::js::is_undefined(tok_val)
            && let Some(tok) = tok_val.as_str()
        {
            cfg.custom_rest_auth_token = js_trim(tok).to_string();
        }
        if let Some(origin) = non_empty_str(obj, "webOrigin") {
            let trimmed = js_trim(origin);
            cfg.web_origin = trimmed.strip_suffix('/').unwrap_or(trimmed).to_string();
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_public_web_origin() {
        assert_eq!(
            is_usable_public_web_origin(Some("https://shotdrop.vn/".to_string())),
            Ok(true)
        );
        assert_eq!(
            is_usable_public_web_origin(Some("http://localhost:3000".to_string())),
            Ok(false)
        );
    }

    #[test]
    fn validates_anon_key() {
        assert_eq!(
            is_valid_anon_key(Some("sb_publishable_12345678901234567890".to_string())),
            Ok(true)
        );
        assert_eq!(is_valid_anon_key(Some("short".to_string())), Ok(false));
    }

    #[test]
    fn updates_and_reads_config() {
        assert!(update_backend_config(serde_json::Value::Null).is_err());
        assert!(get_backend_config().is_ok());
    }
}
