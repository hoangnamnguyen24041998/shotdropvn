//! The Rust port of `src/theme/tokens.ts`.

#![forbid(unsafe_code)]

fn js_trim(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

fn is_hex3(s: &str) -> bool {
    s.len() == 3 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

fn is_hex6(s: &str) -> bool {
    s.len() == 6 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Port of `normalizeHexColor` (`src/theme/tokens.ts:122`).
pub fn normalize_hex_color(raw: String) -> Result<Option<String>, String> {
    let trimmed = js_trim(&raw);
    let cleaned = trimmed.strip_prefix('#').unwrap_or(trimmed);
    if is_hex3(cleaned) {
        let mut out = String::with_capacity(7);
        out.push('#');
        for ch in cleaned.chars() {
            let up = ch.to_ascii_uppercase();
            out.push(up);
            out.push(up);
        }
        return Ok(Some(out));
    }
    if is_hex6(cleaned) {
        return Ok(Some(format!("#{}", cleaned.to_ascii_uppercase())));
    }
    Ok(None)
}

/// Port of `isDarkThemeMode` (`src/theme/tokens.ts:285`).
pub fn is_dark_theme_mode(mode: String) -> Result<bool, String> {
    Ok(mode == "dark" || mode == "slate")
}

fn parse_hex_rgb(norm_hex: &str) -> (u8, u8, u8) {
    let r = u8::from_str_radix(&norm_hex[1..3], 16).unwrap_or(0);
    let g = u8::from_str_radix(&norm_hex[3..5], 16).unwrap_or(0);
    let b = u8::from_str_radix(&norm_hex[5..7], 16).unwrap_or(0);
    (r, g, b)
}

fn is_light_hex(hex: &str) -> bool {
    let Ok(Some(norm)) = normalize_hex_color(hex.to_string()) else {
        return false;
    };
    let (r, g, b) = parse_hex_rgb(&norm);
    let luminance = (0.299 * f64::from(r) + 0.587 * f64::from(g) + 0.114 * f64::from(b)) / 255.0;
    luminance > 0.64
}

fn shift_hex_brightness(hex: &str, amount: i32) -> String {
    let norm = normalize_hex_color(hex.to_string())
        .ok()
        .flatten()
        .unwrap_or_else(|| "#111110".to_string());
    let (r0, g0, b0) = parse_hex_rgb(&norm);
    let clamp = |v: i32| v.clamp(0, 255) as u8;
    let r = clamp(i32::from(r0) + amount);
    let g = clamp(i32::from(g0) + amount);
    let b = clamp(i32::from(b0) + amount);
    format!("#{r:02X}{g:02X}{b:02X}")
}

fn accent_preset_hex(id: &str) -> Option<&'static str> {
    match id {
        "ink" => Some("#111110"),
        "emerald" => Some("#059669"),
        "indigo" => Some("#4F46E5"),
        "rose" => Some("#E11D48"),
        "amber" => Some("#D97706"),
        "violet" => Some("#7C3AED"),
        "cyan" => Some("#0284C7"),
        _ => None,
    }
}

fn accent_preset_label(id: &str) -> &'static str {
    match id {
        "ink" => "Mặc định",
        "emerald" => "Xanh Ngọc",
        "indigo" => "Xanh Chàm",
        "rose" => "Đỏ Hồng",
        "amber" => "Hổ Phách",
        "violet" => "Tím Studio",
        "cyan" => "Xanh Biển",
        _ => "Mặc định",
    }
}

fn mode_preset_label(mode: &str) -> &'static str {
    match mode {
        "light" => "Studio Sáng",
        "dark" => "Studio Tối",
        "cream" => "Giấy Kem",
        "slate" => "Midnight Navy",
        _ => "Studio Sáng",
    }
}

fn base_palette(mode: &str) -> serde_json::Value {
    match mode {
        "dark" => serde_json::json!({
            "canvas": "#0F0F0E",
            "surface": "#1B1B19",
            "surfaceElevated": "#232320",
            "subtle": "#282825",
            "subtlePressed": "#343430",
            "border": "#2E2E2B",
            "borderStrong": "#40403B",
            "textPrimary": "#F5F5F3",
            "textSecondary": "#C2C1BC",
            "textMuted": "#92918B",
            "textInverse": "#111110",
            "textInverseMuted": "#3F3F3A",
            "accent": "#F5F5F3",
            "accentSoft": "#DCDCD7",
            "live": "#22C55E",
            "liveDark": "#86EFAC",
            "liveSoft": "#0F2E1C",
            "liveBorder": "#166534",
            "warning": "#F59E0B",
            "warningDark": "#FCD34D",
            "warningSoft": "#33220A",
            "warningBorder": "#78350F",
            "syncing": "#FB923C",
            "syncingSoft": "#3A1F0B",
            "error": "#F87171",
            "errorSoft": "#3B1416",
            "errorBorder": "#7F1D1D",
            "badgeOverlay": "rgba(0, 0, 0, 0.78)",
            "scrimStrong": "rgba(0, 0, 0, 0.86)"
        }),
        "cream" => serde_json::json!({
            "canvas": "#F5EFE6",
            "surface": "#FFFDF9",
            "surfaceElevated": "#FAF4EB",
            "subtle": "#EDE4D6",
            "subtlePressed": "#E2D6C5",
            "border": "#E5DAC9",
            "borderStrong": "#D2C3AD",
            "textPrimary": "#261E18",
            "textSecondary": "#5B4E42",
            "textMuted": "#7E6F60",
            "textInverse": "#FFFDF9",
            "textInverseMuted": "#DFD4C4",
            "accent": "#2D221B",
            "accentSoft": "#44352B",
            "live": "#15803D",
            "liveDark": "#166534",
            "liveSoft": "#DCFCE7",
            "liveBorder": "#86EFAC",
            "warning": "#B45309",
            "warningDark": "#92400E",
            "warningSoft": "#FEF3C7",
            "warningBorder": "#FDE68A",
            "syncing": "#C2410C",
            "syncingSoft": "#FFEDD5",
            "error": "#DC2626",
            "errorSoft": "#FEE2E2",
            "errorBorder": "#FECACA",
            "badgeOverlay": "rgba(38, 30, 24, 0.78)",
            "scrimStrong": "rgba(38, 30, 24, 0.84)"
        }),
        "slate" => serde_json::json!({
            "canvas": "#0B1120",
            "surface": "#131C31",
            "surfaceElevated": "#1A2540",
            "subtle": "#1E293B",
            "subtlePressed": "#293548",
            "border": "#25324B",
            "borderStrong": "#334155",
            "textPrimary": "#F1F5F9",
            "textSecondary": "#CBD5E1",
            "textMuted": "#94A3B8",
            "textInverse": "#0F172A",
            "textInverseMuted": "#334155",
            "accent": "#F1F5F9",
            "accentSoft": "#CBD5E1",
            "live": "#22C55E",
            "liveDark": "#86EFAC",
            "liveSoft": "#0D2E20",
            "liveBorder": "#166534",
            "warning": "#F59E0B",
            "warningDark": "#FCD34D",
            "warningSoft": "#2E200B",
            "warningBorder": "#78350F",
            "syncing": "#FB923C",
            "syncingSoft": "#351D0D",
            "error": "#F87171",
            "errorSoft": "#38151B",
            "errorBorder": "#7F1D1D",
            "badgeOverlay": "rgba(11, 17, 32, 0.82)",
            "scrimStrong": "rgba(11, 17, 32, 0.88)"
        }),
        _ => serde_json::json!({
            "canvas": "#F7F7F5",
            "surface": "#FFFFFF",
            "surfaceElevated": "#FAFAF8",
            "subtle": "#EFEFEC",
            "subtlePressed": "#E4E4DF",
            "border": "#E4E4E0",
            "borderStrong": "#CFCEC8",
            "textPrimary": "#111110",
            "textSecondary": "#4A4945",
            "textMuted": "#686761",
            "textInverse": "#FFFFFF",
            "textInverseMuted": "#D6D6D1",
            "accent": "#111110",
            "accentSoft": "#262624",
            "live": "#16A34A",
            "liveDark": "#166534",
            "liveSoft": "#DCFCE7",
            "liveBorder": "#86EFAC",
            "warning": "#D97706",
            "warningDark": "#92400E",
            "warningSoft": "#FEF3C7",
            "warningBorder": "#FDE68A",
            "syncing": "#EA580C",
            "syncingSoft": "#FFEDD5",
            "error": "#DC2626",
            "errorSoft": "#FEE2E2",
            "errorBorder": "#FECACA",
            "badgeOverlay": "rgba(17, 17, 16, 0.78)",
            "scrimStrong": "rgba(17, 17, 16, 0.82)"
        }),
    }
}

/// Port of `buildThemeColors` (`src/theme/tokens.ts:289`).
pub fn build_theme_colors(pref: serde_json::Value) -> Result<serde_json::Value, String> {
    if pref.is_null() {
        return Err("Cannot read properties of null (reading 'mode')".to_string());
    }
    if crate::js::is_undefined(&pref) {
        return Err("Cannot read properties of undefined (reading 'mode')".to_string());
    }
    let mode = pref
        .as_object()
        .and_then(|o| o.get("mode"))
        .and_then(|v| v.as_str())
        .unwrap_or("light");
    let accent_id = pref
        .as_object()
        .and_then(|o| o.get("accentId"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let mut base = base_palette(mode);
    if accent_id == "ink" {
        return Ok(base);
    }

    let accent_hex: Option<String> = if accent_id == "custom" {
        let custom_val = pref.as_object().and_then(|o| o.get("customHex"));
        match custom_val {
            Some(serde_json::Value::String(s)) => normalize_hex_color(s.clone())?,
            Some(v) if v.is_null() || crate::js::is_undefined(v) => {
                return Err("Cannot read properties of undefined (reading 'trim')".to_string());
            }
            None => return Err("Cannot read properties of undefined (reading 'trim')".to_string()),
            _ => return Err("raw.trim is not a function".to_string()),
        }
    } else {
        accent_preset_hex(accent_id).map(ToString::to_string)
    };

    let Some(hex) = accent_hex else {
        return Ok(base);
    };

    let light_accent = is_light_hex(&hex);
    let accent_soft = shift_hex_brightness(&hex, if light_accent { -18 } else { 22 });
    if let Some(obj) = base.as_object_mut() {
        obj.insert("accent".to_string(), serde_json::Value::String(hex));
        obj.insert(
            "accentSoft".to_string(),
            serde_json::Value::String(accent_soft),
        );
        obj.insert(
            "textInverse".to_string(),
            serde_json::Value::String(if light_accent { "#111110" } else { "#FFFFFF" }.to_string()),
        );
        obj.insert(
            "textInverseMuted".to_string(),
            serde_json::Value::String(if light_accent { "#4A4945" } else { "#E5E7EB" }.to_string()),
        );
    }
    Ok(base)
}

/// Port of `formatThemeSummary` (`src/theme/tokens.ts:315`).
pub fn format_theme_summary(pref: serde_json::Value) -> Result<String, String> {
    if pref.is_null() {
        return Err("Cannot read properties of null (reading 'mode')".to_string());
    }
    if crate::js::is_undefined(&pref) {
        return Err("Cannot read properties of undefined (reading 'mode')".to_string());
    }
    let mode = pref
        .as_object()
        .and_then(|o| o.get("mode"))
        .and_then(|v| v.as_str())
        .unwrap_or("light");
    let accent_id = pref
        .as_object()
        .and_then(|o| o.get("accentId"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let mode_label = mode_preset_label(mode);
    if accent_id == "custom" {
        let custom_val = pref.as_object().and_then(|o| o.get("customHex"));
        let raw_custom = match custom_val {
            Some(serde_json::Value::String(s)) => s.clone(),
            _ => return Err("Cannot read properties of undefined (reading 'trim')".to_string()),
        };
        let hex = normalize_hex_color(raw_custom.clone())?.unwrap_or(raw_custom);
        return Ok(format!("{mode_label} • {hex}"));
    }
    let accent_label = accent_preset_label(accent_id);
    Ok(format!("{mode_label} • {accent_label}"))
}

/// Port of `applyGlobalThemeColors` (`src/theme/tokens.ts:329`).
pub fn apply_global_theme_colors(_next: serde_json::Value) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_short_and_long_hex() {
        assert_eq!(
            normalize_hex_color("#0f9".to_string()),
            Ok(Some("#00FF99".to_string()))
        );
        assert_eq!(
            normalize_hex_color("059669".to_string()),
            Ok(Some("#059669".to_string()))
        );
        assert_eq!(normalize_hex_color("invalid".to_string()), Ok(None));
    }

    #[test]
    fn builds_theme_colors_and_summary() {
        let pref = serde_json::json!({
            "mode": "dark",
            "accentId": "emerald",
            "customHex": "#059669"
        });
        let colors = build_theme_colors(pref.clone());
        assert!(colors.is_ok());
        assert_eq!(
            format_theme_summary(pref),
            Ok("Studio Tối • Xanh Ngọc".to_string())
        );
    }
}
