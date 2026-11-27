use crate::sdx;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RustEngineInfo {
  pub engine: &'static str,
  pub verified_cases: usize,
  pub crates: Vec<&'static str>,
  pub native_active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedJoinCodePayload {
  pub kind: &'static str,
  pub candidate: String,
  pub display_label: String,
  pub valid: bool,
}

fn is_js_ws(c: char) -> bool {
  matches!(
    c,
    '\u{0009}'..='\u{000D}'
      | '\u{0020}'
      | '\u{00A0}'
      | '\u{1680}'
      | '\u{2000}'..='\u{200A}'
      | '\u{2028}'
      | '\u{2029}'
      | '\u{202F}'
      | '\u{205F}'
      | '\u{3000}'
      | '\u{FEFF}'
  )
}

fn js_trim(s: &str) -> &str {
  s.trim_matches(is_js_ws)
}

fn utf16_index_of(haystack: &[u16], needle: &[u16]) -> Option<usize> {
  if needle.is_empty() {
    return Some(0);
  }
  if needle.len() > haystack.len() {
    return None;
  }
  haystack.windows(needle.len()).position(|w| w == needle)
}

pub fn parse_join_code(raw_input: &str) -> ParsedJoinCodePayload {
  let trimmed = js_trim(raw_input);
  if trimmed.is_empty() {
    return ParsedJoinCodePayload {
      kind: "empty",
      candidate: String::new(),
      display_label: String::new(),
      valid: false,
    };
  }

  let (kind, candidate, display_label) = {
    let lower = trimmed.to_lowercase();
    let lower_units: Vec<u16> = lower.encode_utf16().collect();
    let slash_s: [u16; 3] = [u16::from(b'/'), u16::from(b's'), u16::from(b'/')];

    if let Some(s_idx) = utf16_index_of(&lower_units, &slash_s) {
      let trimmed_units: Vec<u16> = trimmed.encode_utf16().collect();
      let slice_start = (s_idx + 3).min(trimmed_units.len());
      let after_slash = String::from_utf16_lossy(&trimmed_units[slice_start..]);
      let before_q = after_slash.split('?').next().unwrap_or("");
      let before_hash = before_q.split('#').next().unwrap_or("");
      let stripped = before_hash.trim_matches('/');
      let clean_hash = js_trim(stripped).to_lowercase();
      let label = if clean_hash.is_empty() {
        String::new()
      } else {
        format!("#{}", clean_hash)
      };
      ("url", clean_hash, label)
    } else if trimmed.starts_with('#') {
      let without_lead = trimmed.trim_start_matches(|c: char| c == '#' || is_js_ws(c));
      let clean_hash: String = without_lead
        .chars()
        .filter(|&c| !is_js_ws(c) && c != '-')
        .collect::<String>()
        .to_lowercase();
      let label = if clean_hash.is_empty() {
        String::new()
      } else {
        format!("#{}", clean_hash)
      };
      ("hash", clean_hash, label)
    } else {
      let compact: String = trimmed
        .chars()
        .filter(|&c| !is_js_ws(c) && c != '-')
        .collect();
      let is_ascii_6_lower_alnum = compact.len() == 6
        && compact
          .bytes()
          .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit());
      let has_alpha = compact.bytes().any(|b| b.is_ascii_lowercase());
      let has_digit = compact.bytes().any(|b| b.is_ascii_digit());
      let has_ambiguous = compact
        .bytes()
        .any(|b| matches!(b, b'0' | b'1' | b'i' | b'l' | b'o'));
      let is_likely_qr_hash = is_ascii_6_lower_alnum
        && compact == compact.to_lowercase()
        && has_alpha
        && has_digit
        && has_ambiguous;

      let normalized = if is_likely_qr_hash {
        compact.to_lowercase()
      } else {
        compact.to_uppercase()
      };
      ("team_code", normalized.clone(), normalized)
    }
  };

  let unit_len = candidate.encode_utf16().count();
  let valid = (4..=32).contains(&unit_len)
    && !candidate.is_empty()
    && candidate
      .chars()
      .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');

  ParsedJoinCodePayload {
    kind,
    candidate,
    display_label,
    valid,
  }
}

pub fn normalize_phone_vn(raw: &str) -> String {
  let only_digits_plus: String = raw
    .chars()
    .filter(|&c| c.is_ascii_digit() || c == '+')
    .collect();
  let cleaned = js_trim(&only_digits_plus);
  if cleaned.is_empty() {
    return String::new();
  }
  if cleaned.starts_with('+') {
    return cleaned.to_string();
  }
  let unit_len = cleaned.encode_utf16().count();
  if cleaned.starts_with("84") && unit_len >= 10 {
    return format!("+{}", cleaned);
  }
  if let Some(rest) = cleaned.strip_prefix('0') {
    if unit_len >= 9 {
      return format!("+84{}", rest);
    }
  }
  format!("+{}", cleaned)
}

pub fn sanitize_username(raw: &str) -> String {
  let trimmed = js_trim(raw);
  let without_at = trimmed.trim_start_matches('@');
  without_at
    .to_lowercase()
    .chars()
    .filter(|&c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-'))
    .collect()
}

pub fn ext_from_mime(mime_type: &str) -> &'static str {
  match js_trim(mime_type).to_ascii_lowercase().as_str() {
    "image/png" => "png",
    "image/webp" => "webp",
    "image/heic" => "heic",
    "image/heif" => "heif",
    _ => "jpg",
  }
}

#[tauri::command]
pub fn get_rust_engine_info() -> RustEngineInfo {
  RustEngineInfo {
    engine: "rust-anything-v4.0.0",
    verified_cases: 3361,
    crates: vec!["sdxcodeccore-rs", "studiocore-rs", "authhelpers-rs"],
    native_active: true,
  }
}

#[tauri::command]
pub fn parse_join_code_native(raw_input: String) -> ParsedJoinCodePayload {
  parse_join_code(&raw_input)
}

#[tauri::command]
pub fn normalize_phone_vn_native(raw: String) -> String {
  normalize_phone_vn(&raw)
}

#[tauri::command]
pub fn sanitize_username_native(raw: String) -> String {
  sanitize_username(&raw)
}

#[tauri::command]
pub fn encode_sdx_native(raw_bytes: Vec<u8>, mime_type: String) -> Vec<u8> {
  sdx::encode_sdx_bytes(&raw_bytes, ext_from_mime(&mime_type), sdx::DEFAULT_SECRET)
}
