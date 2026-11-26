//! The Rust port of `src/lib/studioCore.ts`.

#![forbid(unsafe_code)]

use serde_json::json;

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

fn encode_uri_component_js(input: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        let unescaped = matches!(
            b,
            b'A'..=b'Z'
                | b'a'..=b'z'
                | b'0'..=b'9'
                | b'-'
                | b'_'
                | b'.'
                | b'!'
                | b'~'
                | b'*'
                | b'\''
                | b'('
                | b')'
        );
        if unescaped {
            out.push(char::from(b));
        } else {
            out.push('%');
            out.push(char::from(HEX[usize::from(b >> 4)]));
            out.push(char::from(HEX[usize::from(b & 0x0f)]));
        }
    }
    out
}

fn parse_join_internal(raw_input: &str) -> (&'static str, String, String) {
    let trimmed = js_trim(raw_input);
    if trimmed.is_empty() {
        return ("empty", String::new(), String::new());
    }

    let lower = trimmed.to_lowercase();
    let lower_units: Vec<u16> = lower.encode_utf16().collect();
    let slash_s_units: [u16; 3] = [u16::from(b'/'), u16::from(b's'), u16::from(b'/')];
    if let Some(s_idx) = utf16_index_of(&lower_units, &slash_s_units) {
        let trimmed_units: Vec<u16> = trimmed.encode_utf16().collect();
        let slice_start = (s_idx + 3).min(trimmed_units.len());
        let after_slash = String::from_utf16_lossy(&trimmed_units[slice_start..]);
        let before_q = after_slash.split('?').next().unwrap_or("");
        let before_hash = before_q.split('#').next().unwrap_or("");
        let stripped_slashes = before_hash.trim_matches('/');
        let clean_url_hash = js_trim(stripped_slashes).to_lowercase();
        let label = if clean_url_hash.is_empty() {
            String::new()
        } else {
            format!("#{clean_url_hash}")
        };
        return ("url", clean_url_hash, label);
    }

    if trimmed.starts_with('#') {
        let without_lead = trimmed.trim_start_matches(|c: char| c == '#' || is_js_ws(c));
        let clean_hash: String = without_lead
            .chars()
            .filter(|&c| !is_js_ws(c) && c != '-')
            .collect::<String>()
            .to_lowercase();
        let label = if clean_hash.is_empty() {
            String::new()
        } else {
            format!("#{clean_hash}")
        };
        return ("hash", clean_hash, label);
    }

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

/// Port of `parseDesktopJoinCode` (`src/lib/studioCore.ts:15`).
pub fn parse_desktop_join_code(raw_input: String) -> Result<serde_json::Value, String> {
    let (kind, candidate, display_label) = parse_join_internal(&raw_input);
    Ok(json!({
        "kind": kind,
        "candidate": candidate,
        "displayLabel": display_label,
    }))
}

/// Port of `isValidDesktopJoinCode` (`src/lib/studioCore.ts:68`).
pub fn is_valid_desktop_join_code(raw_input: String) -> Result<bool, String> {
    let (_, candidate, _) = parse_join_internal(&raw_input);
    let unit_len = candidate.encode_utf16().count();
    let valid_chars = !candidate.is_empty()
        && candidate
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    Ok((4..=32).contains(&unit_len) && valid_chars)
}

/// Port of `isDesktopCollaboratorSession` (`src/lib/studioCore.ts:77`).
pub fn is_desktop_collaborator_session(
    owner_id: String,
    current_user_id: String,
    joined_via_code: bool,
) -> Result<bool, String> {
    if joined_via_code {
        return Ok(true);
    }
    let clean_owner = js_trim(&owner_id);
    let clean_current = js_trim(&current_user_id);
    Ok(!clean_owner.is_empty() && !clean_current.is_empty() && clean_owner != clean_current)
}

/// Port of `formatVndAmount` (`src/lib/studioCore.ts:88`).
pub fn format_vnd_amount(amount: f64) -> Result<String, String> {
    if !amount.is_finite() {
        return Ok("0đ".to_string());
    }
    let sign = if amount < 0.0 { "-" } else { "" };
    let abs_floor = amount.abs().floor();
    let digits = crate::js::number_to_string(abs_floor);
    let bytes = digits.as_bytes();
    let mut grouped = String::with_capacity(bytes.len() + bytes.len() / 3);
    for (i, &b) in bytes.iter().enumerate() {
        if i > 0 && (bytes.len() - i).is_multiple_of(3) {
            grouped.push('.');
        }
        grouped.push(char::from(b));
    }
    Ok(format!("{sign}{grouped}đ"))
}

/// Port of `buildGuestGalleryUrl` (`src/lib/studioCore.ts:103`).
pub fn build_guest_gallery_url(web_origin: String, qr_code_hash: String) -> Result<String, String> {
    let clean_origin = js_trim(&web_origin).trim_end_matches('/');
    let clean_hash = encode_uri_component_js(js_trim(&qr_code_hash));
    Ok(format!("{clean_origin}/s/{clean_hash}"))
}

/// Port of `summarizePhotoCounts` (`src/lib/studioCore.ts:112`).
pub fn summarize_photo_counts(
    sources: Vec<String>,
    statuses: Vec<String>,
) -> Result<serde_json::Value, String> {
    let len = sources.len().min(statuses.len());
    let mut mobile = 0usize;
    let mut desktop = 0usize;
    let mut ftp = 0usize;
    let mut pending = 0usize;

    for i in 0..len {
        let src = js_trim(&sources[i]).to_lowercase();
        let st = js_trim(&statuses[i]).to_lowercase();
        if st == "pending" {
            pending += 1;
        }
        if src == "desktop" {
            desktop += 1;
        } else if src == "camera_ftp" {
            ftp += 1;
            mobile += 1;
        } else {
            mobile += 1;
        }
    }

    Ok(json!({
        "total": len,
        "mobile": mobile,
        "desktop": desktop,
        "ftp": ftp,
        "pending": pending,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_url_and_team_codes() {
        let url_val =
            parse_desktop_join_code("https://shotdrop.vn/s/8f3k2a?x=1".to_string()).unwrap();
        assert_eq!(url_val["kind"], "url");
        assert_eq!(url_val["candidate"], "8f3k2a");
        assert_eq!(format_vnd_amount(100_000.0).unwrap(), "100.000đ");
    }
}
