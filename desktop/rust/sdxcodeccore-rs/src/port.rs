//! The Rust port of `src/lib/sdxCodecCore.ts`.

#![forbid(unsafe_code)]

fn js_trim(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

fn js_to_u32(n: f64) -> u32 {
    if !n.is_finite() || n == 0.0 {
        return 0;
    }
    n.trunc().rem_euclid(4_294_967_296.0) as u32
}

fn hash_secret_fnv1a_u32(secret: &str) -> u32 {
    let mut hash: u32 = 0x811c_9dc5;
    for unit in secret.encode_utf16() {
        hash ^= u32::from(unit);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    if hash == 0 { 0x9e37_79b9 } else { hash }
}

fn next_xor_state_u32(state: u32) -> u32 {
    let mut s = state;
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    s
}

fn hex_to_bytes(hex: &str) -> Option<Vec<u8>> {
    let clean = js_trim(hex).to_lowercase();
    let bytes = clean.as_bytes();
    if !bytes.len().is_multiple_of(2) {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 2);
    let mut i = 0;
    while i < bytes.len() {
        let hv = match bytes[i] {
            b'0'..=b'9' => bytes[i] - b'0',
            b'a'..=b'f' => bytes[i] - b'a' + 10,
            _ => return None,
        };
        let lv = match bytes[i + 1] {
            b'0'..=b'9' => bytes[i + 1] - b'0',
            b'a'..=b'f' => bytes[i + 1] - b'a' + 10,
            _ => return None,
        };
        out.push((hv << 4) | lv);
        i += 2;
    }
    Some(out)
}

fn bytes_to_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(char::from(HEX[usize::from(b >> 4)]));
        out.push(char::from(HEX[usize::from(b & 0x0f)]));
    }
    out
}

/// Port of `mimeToCode` (`src/lib/sdxCodecCore.ts:3`).
pub fn mime_to_code(mime_type: String) -> Result<f64, String> {
    let clean = js_trim(&mime_type).to_lowercase();
    let code = match clean.as_str() {
        "image/png" => 2.0,
        "image/webp" => 3.0,
        "image/heic" => 4.0,
        "image/heif" => 5.0,
        _ => 1.0,
    };
    Ok(code)
}

/// Port of `codeToMimeType` (`src/lib/sdxCodecCore.ts:12`).
pub fn code_to_mime_type(code: f64) -> Result<String, String> {
    if !code.is_finite() {
        return Ok("image/jpeg".to_string());
    }
    let t = code.trunc();
    let mime = if t == 2.0 {
        "image/png"
    } else if t == 3.0 {
        "image/webp"
    } else if t == 4.0 {
        "image/heic"
    } else if t == 5.0 {
        "image/heif"
    } else {
        "image/jpeg"
    };
    Ok(mime.to_string())
}

/// Port of `hashSecretFnv1a` (`src/lib/sdxCodecCore.ts:21`).
pub fn hash_secret_fnv1a(secret: String) -> Result<f64, String> {
    Ok(f64::from(hash_secret_fnv1a_u32(&secret)))
}

/// Port of `nextXorState` (`src/lib/nextXorState` in `src/lib/sdxCodecCore.ts:30`).
pub fn next_xor_state(state: f64) -> Result<f64, String> {
    Ok(f64::from(next_xor_state_u32(js_to_u32(state))))
}

/// Port of `isSdxHeaderHex` (`src/lib/sdxCodecCore.ts:73`).
pub fn is_sdx_header_hex(hex: String) -> Result<bool, String> {
    let Some(bytes) = hex_to_bytes(&hex) else {
        return Ok(false);
    };
    Ok(bytes.len() >= 14
        && bytes[0] == 0x53
        && bytes[1] == 0x44
        && bytes[2] == 0x58
        && bytes[3] == 0x31
        && bytes[4] == 1)
}

/// Port of `encodeSdxHexWithSalt` (`src/lib/sdxCodecCore.ts:85`).
pub fn encode_sdx_hex_with_salt(
    raw_hex: String,
    mime_type: String,
    secret: String,
    salt0: f64,
    salt1: f64,
    salt2: f64,
    salt3: f64,
) -> Result<String, String> {
    let Some(raw) = hex_to_bytes(&raw_hex) else {
        return Ok(String::new());
    };

    let s0 = (js_to_u32(salt0) & 0xff) as u8;
    let s1 = (js_to_u32(salt1) & 0xff) as u8;
    let s2 = (js_to_u32(salt2) & 0xff) as u8;
    let s3 = (js_to_u32(salt3) & 0xff) as u8;
    let len = raw.len() as u32;
    let mime_code = mime_to_code(mime_type)? as u8;

    let mut out = vec![0u8; 14 + raw.len()];
    out[0..4].copy_from_slice(&[0x53, 0x44, 0x58, 0x31]);
    out[4] = 1;
    out[5] = mime_code;
    out[6..10].copy_from_slice(&[s0, s1, s2, s3]);
    out[10..14].copy_from_slice(&len.to_le_bytes());

    let salt_word = u32::from_le_bytes([s0, s1, s2, s3]);
    let mut state = hash_secret_fnv1a_u32(&secret) ^ salt_word;
    if state == 0 {
        state = 0x9e37_79b9;
    }

    let mut i = 0usize;
    while i + 3 < raw.len() {
        state = next_xor_state_u32(state);
        out[14 + i] = raw[i] ^ (state & 0xff) as u8;
        out[14 + i + 1] = raw[i + 1] ^ ((state >> 8) & 0xff) as u8;
        out[14 + i + 2] = raw[i + 2] ^ ((state >> 16) & 0xff) as u8;
        out[14 + i + 3] = raw[i + 3] ^ ((state >> 24) & 0xff) as u8;
        i += 4;
    }
    if i < raw.len() {
        state = next_xor_state_u32(state);
        let mut shift = 0u32;
        while i < raw.len() {
            out[14 + i] = raw[i] ^ ((state >> shift) & 0xff) as u8;
            i += 1;
            shift += 8;
        }
    }

    Ok(bytes_to_hex(&out))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_header_detection() {
        let encoded = encode_sdx_hex_with_salt(
            "ffd8ffe00010".to_string(),
            "image/jpeg".to_string(),
            "shotdrop-sdx-v1-2026".to_string(),
            1.0,
            2.0,
            3.0,
            4.0,
        )
        .unwrap_or_default();
        assert!(is_sdx_header_hex(encoded).unwrap_or(false));
    }
}
