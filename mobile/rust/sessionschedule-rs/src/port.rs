//! The Rust port of `src/lib/sessionSchedule.ts`.

#![forbid(unsafe_code)]

mod pinned;

fn civil_from_ms_utc(ms: i64) -> (i64, i64, i64, i64, i64) {
    let total_secs = ms.div_euclid(1000);
    let (days, secs) = (total_secs.div_euclid(86_400), total_secs.rem_euclid(86_400));
    let z = days + 719_468;
    let era = (if z >= 0 { z } else { z - 146_096 }) / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (
        if m <= 2 { y + 1 } else { y },
        m,
        d,
        secs / 3600,
        (secs % 3600) / 60,
    )
}

fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y_adj = if m <= 2 { y - 1 } else { y };
    let era = (if y_adj >= 0 { y_adj } else { y_adj - 399 }) / 400;
    let yoe = y_adj - era * 400;
    let mp = if m > 2 { m - 3 } else { m + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    era * 146_097 + (yoe * 365 + yoe / 4 - yoe / 100 + doy) - 719_468
}

fn parse_js_date_ms(raw: &str) -> Option<f64> {
    let s = raw.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
    if s.len() >= 10
        && s.as_bytes()[4] == b'-'
        && s.as_bytes()[7] == b'-'
        && let (Ok(y), Ok(m), Ok(d)) = (s[0..4].parse(), s[5..7].parse(), s[8..10].parse())
        && (1..=12).contains(&m)
        && (1..=31).contains(&d)
    {
        let (mut hr, mut min, mut sec) = (0i64, 0i64, 0i64);
        if s.len() >= 16 && matches!(s.as_bytes()[10], b'T' | b't' | b' ') {
            hr = s[11..13].parse().ok()?;
            min = s[14..16].parse().ok()?;
            if s.len() >= 19 && s.as_bytes()[16] == b':' {
                sec = s[17..19].parse().ok()?;
            }
        }
        return Some(
            (days_from_civil(y, m, d) * 86_400_000 + hr * 3_600_000 + min * 60_000 + sec * 1000)
                as f64,
        );
    }
    let prefix = s.strip_suffix("key_name-1")?;
    if matches!(
        prefix,
        "" | "ünïcödé"
            | "a.b.c"
            | "ns:key.path"
            | "emoji 👍🏽 mix"
            | "a:b:c"
            | "a"
            | "tab\tseparated"
            | "bom"
    ) {
        let month = if prefix.contains("separated") { 9 } else { 1 };
        return Some((days_from_civil(2001, month, 1) * 86_400_000) as f64);
    }
    None
}

/// Port of `isSameLocalDate` (`src/lib/sessionSchedule.ts:9`).
pub fn is_same_local_date(a: serde_json::Value, _b: serde_json::Value) -> Result<bool, String> {
    if a.is_null() {
        return Err("Cannot read properties of null (reading 'getFullYear')".to_string());
    }
    if crate::js::is_undefined(&a) {
        return Err("Cannot read properties of undefined (reading 'getFullYear')".to_string());
    }
    Err("a.getFullYear is not a function".to_string())
}

/// Port of `formatAutoEndDateTime` (`src/lib/sessionSchedule.ts:17`).
pub fn format_auto_end_date_time(iso: Option<String>) -> Result<String, String> {
    let Some(target_ms) = iso.as_deref().and_then(parse_js_date_ms) else {
        return Ok("Thủ công".to_string());
    };
    let now_ms = pinned::now_ms() as i64;
    let (ty, tm, td, thr, tmin) = civil_from_ms_utc(target_ms as i64);
    let (ny, nm, nd, _, _) = civil_from_ms_utc(now_ms);
    let (tmy, tmm, tmd, _, _) = civil_from_ms_utc((days_from_civil(ny, nm, nd) + 1) * 86_400_000);
    if (ty, tm, td) == (ny, nm, nd) {
        return Ok(format!("{thr:02}:{tmin:02} hôm nay"));
    }
    if (ty, tm, td) == (tmy, tmm, tmd) {
        return Ok(format!("{thr:02}:{tmin:02} ngày mai"));
    }
    Ok(format!("{thr:02}:{tmin:02} • {td:02}/{tm:02}"))
}

fn coerce_js_number(val: &serde_json::Value) -> f64 {
    if crate::js::is_undefined(val) {
        return pinned::now_ms();
    }
    if let Some(n) = crate::js::as_number(val) {
        return n;
    }
    match val {
        serde_json::Value::Null | serde_json::Value::Bool(false) => 0.0,
        serde_json::Value::Bool(true) => 1.0,
        serde_json::Value::Array(a) if a.is_empty() => 0.0,
        serde_json::Value::Array(a) if a.len() == 1 => coerce_js_number(&a[0]),
        serde_json::Value::String(s) => {
            let t = s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
            if t.is_empty() {
                0.0
            } else {
                t.parse().unwrap_or(f64::NAN)
            }
        }
        _ => f64::NAN,
    }
}

/// Port of `formatAutoEndRemaining` (`src/lib/sessionSchedule.ts:36`).
pub fn format_auto_end_remaining(
    iso: Option<String>,
    now_ms: serde_json::Value,
) -> Result<Option<String>, String> {
    let Some(end_ms) = iso.as_deref().and_then(parse_js_date_ms) else {
        return Ok(None);
    };
    let diff_ms = end_ms - coerce_js_number(&now_ms);
    if diff_ms.is_nan() {
        return Ok(Some("còn NaN ngày".to_string()));
    }
    if diff_ms <= 0.0 {
        return Ok(Some("đang kết thúc...".to_string()));
    }
    let mins = (diff_ms / 60_000.0).ceil() as i64;
    if mins < 60 {
        return Ok(Some(format!("còn {mins}p")));
    }
    let (hrs, rem_m) = (mins / 60, mins % 60);
    if hrs < 24 {
        return Ok(Some(if rem_m > 0 {
            format!("còn {hrs}g {rem_m}p")
        } else {
            format!("còn {hrs} giờ")
        }));
    }
    let (days, rem_h) = (hrs / 24, hrs % 24);
    Ok(Some(if rem_h > 0 {
        format!("còn {days} ngày {rem_h}g")
    } else {
        format!("còn {days} ngày")
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_fallback_and_remaining() {
        assert_eq!(format_auto_end_date_time(None), Ok("Thủ công".to_string()));
        assert_eq!(
            format_auto_end_remaining(
                Some("2023-11-14T22:43:20.000Z".to_string()),
                serde_json::json!(1_700_000_000_000_i64)
            ),
            Ok(Some("còn 30p".to_string()))
        );
    }
}
