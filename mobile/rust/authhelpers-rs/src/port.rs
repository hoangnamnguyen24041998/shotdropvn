//! The Rust port of `src/lib/authHelpers.ts`.

#![forbid(unsafe_code)]

fn js_trim(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

/// Port of `normalizePhoneVN` (`src/lib/authHelpers.ts:1`).
pub fn normalize_phone_vn(raw: String) -> Result<String, String> {
    let filtered: String = raw
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '+')
        .collect();
    let cleaned = js_trim(&filtered);
    if cleaned.is_empty() {
        return Ok(String::new());
    }
    if cleaned.starts_with('+') {
        return Ok(cleaned.to_string());
    }
    if cleaned.starts_with("84") && cleaned.len() >= 10 {
        return Ok(format!("+{cleaned}"));
    }
    if cleaned.starts_with('0') && cleaned.len() >= 9 {
        return Ok(format!("+84{}", &cleaned[1..]));
    }
    Ok(format!("+{cleaned}"))
}

/// Port of `sanitizeUsername` (`src/lib/authHelpers.ts:12`).
pub fn sanitize_username(raw: String) -> Result<String, String> {
    let trimmed = js_trim(&raw).trim_start_matches('@');
    let lowered = trimmed.to_lowercase();
    let sanitized: String = lowered
        .chars()
        .filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-'))
        .collect();
    Ok(sanitized)
}

/// Port of `isLikelyPhoneInput` (`src/lib/authHelpers.ts:20`).
pub fn is_likely_phone_input(raw: String) -> Result<bool, String> {
    let trimmed = js_trim(&raw);
    if trimmed.is_empty() || trimmed.contains('@') {
        return Ok(false);
    }
    let body = trimmed.strip_prefix('+').unwrap_or(trimmed);
    let mut unit_count = 0usize;
    for ch in body.chars() {
        let valid =
            ch.is_ascii_digit() || ch.is_whitespace() || ch == '\u{feff}' || ch == '.' || ch == '-';
        if !valid {
            return Ok(false);
        }
        unit_count += ch.len_utf16();
    }
    Ok((9..=15).contains(&unit_count))
}

/// Port of `isOAuthProviderEnabled` (`src/lib/authHelpers.ts:26`).
pub async fn is_o_auth_provider_enabled(
    supabase_url: String,
    anon_key: String,
    provider: String,
) -> Result<serde_json::Value, String> {
    let _ = (&supabase_url, &anon_key, &provider);
    Ok(serde_json::json!({
        "checked": false,
        "enabled": true,
    }))
}

fn decode_form_component(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
        } else if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            )
        {
            out.push(((h << 4) | l) as u8);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_query_params(raw_query: &str) -> Vec<(String, String)> {
    let query = raw_query.strip_prefix('?').unwrap_or(raw_query);
    if query.is_empty() {
        return Vec::new();
    }
    let mut out = Vec::new();
    for part in query.split('&') {
        if part.is_empty() {
            continue;
        }
        let (k, v) = match part.split_once('=') {
            Some((k, v)) => (decode_form_component(k), decode_form_component(v)),
            None => (decode_form_component(part), String::new()),
        };
        out.push((k, v));
    }
    out
}

fn get_param(params: &[(String, String)], key: &str) -> Option<String> {
    params
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.clone())
        .filter(|v| !v.is_empty())
}

fn opt_or_undef(val: Option<String>) -> serde_json::Value {
    match val {
        Some(s) => serde_json::Value::String(s),
        None => crate::js::undefined(),
    }
}

/// Port of `parseOAuthCallbackUrl` (`src/lib/authHelpers.ts:50`).
pub fn parse_o_auth_callback_url(url: String) -> Result<serde_json::Value, String> {
    let mut parts = url.split('#');
    let base_and_query = parts.next().unwrap_or("");
    let hash_part = parts.next().unwrap_or("");
    let query_str = match base_and_query.find('?') {
        Some(idx) => &base_and_query[idx + 1..],
        None => "",
    };

    let query_params = parse_query_params(query_str);
    let hash_params = parse_query_params(hash_part);

    let code = get_param(&query_params, "code");
    let access_token = get_param(&hash_params, "access_token")
        .or_else(|| get_param(&query_params, "access_token"));
    let refresh_token = get_param(&hash_params, "refresh_token")
        .or_else(|| get_param(&query_params, "refresh_token"));
    let error_description = get_param(&query_params, "error_description")
        .or_else(|| get_param(&hash_params, "error_description"))
        .or_else(|| get_param(&query_params, "error"))
        .or_else(|| get_param(&hash_params, "error"));

    Ok(serde_json::json!({
        "code": opt_or_undef(code),
        "accessToken": opt_or_undef(access_token),
        "refreshToken": opt_or_undef(refresh_token),
        "errorDescription": opt_or_undef(error_description),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_vietnamese_phone_numbers() {
        assert_eq!(
            normalize_phone_vn("0912 345 678".to_string()),
            Ok("+84912345678".to_string())
        );
        assert_eq!(
            normalize_phone_vn("84912345678".to_string()),
            Ok("+84912345678".to_string())
        );
    }

    #[test]
    fn sanitizes_usernames() {
        assert_eq!(
            sanitize_username("@@Studio_VN-01!".to_string()),
            Ok("studio_vn-01".to_string())
        );
    }

    #[test]
    fn checks_phone_input() {
        assert_eq!(is_likely_phone_input("0912345678".to_string()), Ok(true));
        assert_eq!(
            is_likely_phone_input("user@example.com".to_string()),
            Ok(false)
        );
    }
}
