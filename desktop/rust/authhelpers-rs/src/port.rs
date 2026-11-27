//! The Rust port of `src/lib/authHelpers.ts`.

#![forbid(unsafe_code)]

use serde_json::{Value, json};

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

fn decode_form_component(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let hi = match bytes[i + 1] {
                    b'0'..=b'9' => Some(bytes[i + 1] - b'0'),
                    b'a'..=b'f' => Some(bytes[i + 1] - b'a' + 10),
                    b'A'..=b'F' => Some(bytes[i + 1] - b'A' + 10),
                    _ => None,
                };
                let lo = match bytes[i + 2] {
                    b'0'..=b'9' => Some(bytes[i + 2] - b'0'),
                    b'a'..=b'f' => Some(bytes[i + 2] - b'a' + 10),
                    b'A'..=b'F' => Some(bytes[i + 2] - b'A' + 10),
                    _ => None,
                };
                if let (Some(h), Some(l)) = (hi, lo) {
                    out.push((h << 4) | l);
                    i += 3;
                } else {
                    out.push(b'%');
                    i += 1;
                }
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_search_params(raw: &str) -> Vec<(String, String)> {
    let stripped = raw.strip_prefix('?').unwrap_or(raw);
    let mut pairs = Vec::new();
    for seg in stripped.split('&') {
        if seg.is_empty() {
            continue;
        }
        let (k, v) = match seg.split_once('=') {
            Some((k, v)) => (k, v),
            None => (seg, ""),
        };
        pairs.push((decode_form_component(k), decode_form_component(v)));
    }
    pairs
}

fn get_param<'a>(pairs: &'a [(String, String)], name: &str) -> Option<&'a str> {
    pairs
        .iter()
        .find(|(k, _)| k == name)
        .map(|(_, v)| v.as_str())
        .filter(|s| !s.is_empty())
}

fn opt_js_str(val: Option<&str>) -> Value {
    match val {
        Some(s) if !s.is_empty() => Value::String(s.to_string()),
        _ => crate::js::undefined(),
    }
}

/// Port of `normalizePhoneVN` (`src/lib/authHelpers.ts:1`).
pub fn normalize_phone_vn(raw: String) -> Result<String, String> {
    let only_digits_plus: String = raw
        .chars()
        .filter(|&c| c.is_ascii_digit() || c == '+')
        .collect();
    let cleaned = js_trim(&only_digits_plus);
    if cleaned.is_empty() {
        return Ok(String::new());
    }
    if cleaned.starts_with('+') {
        return Ok(cleaned.to_string());
    }
    let unit_len = cleaned.encode_utf16().count();
    if cleaned.starts_with("84") && unit_len >= 10 {
        return Ok(format!("+{cleaned}"));
    }
    if let Some(rest) = cleaned.strip_prefix('0')
        && unit_len >= 9
    {
        return Ok(format!("+84{rest}"));
    }
    Ok(format!("+{cleaned}"))
}

/// Port of `sanitizeUsername` (`src/lib/authHelpers.ts:12`).
pub fn sanitize_username(raw: String) -> Result<String, String> {
    let trimmed = js_trim(&raw);
    let without_at = trimmed.trim_start_matches('@');
    let lower = without_at.to_lowercase();
    let cleaned: String = lower
        .chars()
        .filter(|&c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-'))
        .collect();
    Ok(cleaned)
}

/// Port of `isLikelyPhoneInput` (`src/lib/authHelpers.ts:20`).
pub fn is_likely_phone_input(raw: String) -> Result<bool, String> {
    let trimmed = js_trim(&raw);
    if trimmed.is_empty() || trimmed.contains('@') {
        return Ok(false);
    }
    let body = trimmed.strip_prefix('+').unwrap_or(trimmed);
    let mut units = 0usize;
    for ch in body.chars() {
        let valid = ch.is_ascii_digit() || is_js_ws(ch) || ch == '.' || ch == '-';
        if !valid {
            return Ok(false);
        }
        units += ch.len_utf16();
    }
    Ok((9..=15).contains(&units))
}

/// Port of `parseOAuthCallbackUrl` (`src/lib/authHelpers.ts:26`).
pub fn parse_o_auth_callback_url(url: String) -> Result<Value, String> {
    let mut parts = url.splitn(2, '#');
    let base_and_query = parts.next().unwrap_or("");
    let hash_part = parts.next().unwrap_or("");

    let query_str = match base_and_query.find('?') {
        Some(idx) => &base_and_query[idx + 1..],
        None => "",
    };

    let query_params = parse_search_params(query_str);
    let hash_params = parse_search_params(hash_part);

    let code = get_param(&query_params, "code");
    let access_token = get_param(&hash_params, "access_token")
        .or_else(|| get_param(&query_params, "access_token"));
    let refresh_token = get_param(&hash_params, "refresh_token")
        .or_else(|| get_param(&query_params, "refresh_token"));
    let error_description = get_param(&query_params, "error_description")
        .or_else(|| get_param(&hash_params, "error_description"))
        .or_else(|| get_param(&query_params, "error"))
        .or_else(|| get_param(&hash_params, "error"));

    Ok(json!({
        "code": opt_js_str(code),
        "accessToken": opt_js_str(access_token),
        "refreshToken": opt_js_str(refresh_token),
        "errorDescription": opt_js_str(error_description),
    }))
}

/// Port of `isOAuthProviderEnabled` (`src/lib/authHelpers.ts:61`).
pub async fn is_o_auth_provider_enabled(
    _supabase_url: String,
    _anon_key: String,
    _provider: String,
) -> Result<Value, String> {
    Err("window is not defined".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_vn_phone_and_username() {
        assert_eq!(
            normalize_phone_vn("0912 345 678".to_string()).unwrap(),
            "+84912345678"
        );
        assert_eq!(
            sanitize_username("  @@Nam.Studio_98! ".to_string()).unwrap(),
            "nam.studio_98"
        );
    }
}
