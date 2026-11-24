//! The Rust port of `src/lib/sdxCodecCore.ts`.

#![forbid(unsafe_code)]

const MAGIC: [u8; 4] = [0x53, 0x44, 0x58, 0x31];
const FORMAT_VERSION: u8 = 1;
const HEADER_SIZE: usize = 14;

fn js_trim(s: &str) -> &str {
    s.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

/// Port of `guessImageContentType` (`src/lib/sdxCodecCore.ts:7`).
pub fn guess_image_content_type(filename: String) -> Result<String, String> {
    let lower = filename.to_lowercase();
    if lower.ends_with(".png") {
        return Ok("image/png".to_string());
    }
    if lower.ends_with(".webp") {
        return Ok("image/webp".to_string());
    }
    if lower.ends_with(".heic") {
        return Ok("image/heic".to_string());
    }
    if lower.ends_with(".heif") {
        return Ok("image/heif".to_string());
    }
    Ok("image/jpeg".to_string())
}

/// Port of `mimeToCode` (`src/lib/sdxCodecCore.ts:16`).
pub fn mime_to_code(mime_type: String) -> Result<f64, String> {
    let code = match mime_type.as_str() {
        "image/png" => 2.0,
        "image/webp" => 3.0,
        "image/heic" => 4.0,
        "image/heif" => 5.0,
        _ => 1.0,
    };
    Ok(code)
}

/// Port of `codeToMimeType` (`src/lib/sdxCodecCore.ts:24`).
pub fn code_to_mime_type(code: f64) -> Result<String, String> {
    let mime = if code == 2.0 {
        "image/png"
    } else if code == 3.0 {
        "image/webp"
    } else if code == 4.0 {
        "image/heic"
    } else if code == 5.0 {
        "image/heif"
    } else {
        "image/jpeg"
    };
    Ok(mime.to_string())
}

/// Port of `codeToExtension` (`src/lib/sdxCodecCore.ts:32`).
pub fn code_to_extension(code: f64) -> Result<String, String> {
    let ext = if code == 2.0 {
        "png"
    } else if code == 3.0 {
        "webp"
    } else if code == 4.0 {
        "heic"
    } else if code == 5.0 {
        "heif"
    } else {
        "jpg"
    };
    Ok(ext.to_string())
}

fn hash_secret_u32(secret: &str) -> u32 {
    let mut hash: u32 = 0x811c_9dc5;
    for unit in secret.encode_utf16() {
        hash ^= u32::from(unit);
        hash = hash.wrapping_mul(0x0100_0193);
    }
    if hash == 0 { 0x9e37_79b9 } else { hash }
}

/// Port of `hashSecretFnv1a` (`src/lib/sdxCodecCore.ts:40`).
pub fn hash_secret_fnv1a(secret: String) -> Result<f64, String> {
    Ok(f64::from(hash_secret_u32(&secret)))
}

fn js_to_uint32(n: f64) -> u32 {
    if !n.is_finite() || n == 0.0 {
        return 0;
    }
    let int = n.trunc().rem_euclid(4_294_967_296.0);
    int as u32
}

fn next_xor_u32(state: u32) -> u32 {
    let mut s = state;
    s ^= s << 13;
    s ^= s >> 17;
    s ^= s << 5;
    s
}

/// Port of `nextXorState` (`src/lib/sdxCodecCore.ts:49`).
pub fn next_xor_state(state: f64) -> Result<f64, String> {
    Ok(f64::from(next_xor_u32(js_to_uint32(state))))
}

/// Port of `isSdxEncodedHex` (`src/lib/sdxCodecCore.ts:57`).
pub fn is_sdx_encoded_hex(hex_payload: String) -> Result<bool, String> {
    let cleaned = js_trim(&hex_payload).to_lowercase();
    let utf16_len = cleaned.encode_utf16().count();
    if utf16_len < HEADER_SIZE * 2 || !utf16_len.is_multiple_of(2) {
        return Ok(false);
    }
    Ok(cleaned.starts_with("5344583101"))
}

/// Port of `encodeSdxHexWithSalt` (`src/lib/sdxCodecCore.ts:65`).
pub fn encode_sdx_hex_with_salt(
    raw_hex: String,
    mime_type: String,
    secret: String,
    salt0: f64,
    salt1: f64,
    salt2: f64,
    salt3: f64,
) -> Result<String, String> {
    let cleaned = js_trim(&raw_hex).to_lowercase();
    if !cleaned.len().is_multiple_of(2) || !cleaned.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Ok(String::new());
    }
    let len = cleaned.len() / 2;
    let s0 = (js_to_uint32(salt0) & 0xff) as u8;
    let s1 = (js_to_uint32(salt1) & 0xff) as u8;
    let s2 = (js_to_uint32(salt2) & 0xff) as u8;
    let s3 = (js_to_uint32(salt3) & 0xff) as u8;

    let mut out = vec![0u8; HEADER_SIZE + len];
    out[0] = MAGIC[0];
    out[1] = MAGIC[1];
    out[2] = MAGIC[2];
    out[3] = MAGIC[3];
    out[4] = FORMAT_VERSION;
    out[5] = mime_to_code(mime_type)? as u8;
    out[6] = s0;
    out[7] = s1;
    out[8] = s2;
    out[9] = s3;
    let len_u32 = len as u32;
    out[10] = (len_u32 & 0xff) as u8;
    out[11] = ((len_u32 >> 8) & 0xff) as u8;
    out[12] = ((len_u32 >> 16) & 0xff) as u8;
    out[13] = ((len_u32 >> 24) & 0xff) as u8;

    let salt_word = u32::from_le_bytes([s0, s1, s2, s3]);
    let mut state = hash_secret_u32(&secret) ^ salt_word;
    if state == 0 {
        state = 0x9e37_79b9;
    }

    let mut i = 0usize;
    while i + 3 < len {
        state = next_xor_u32(state);
        let b0 = u8::from_str_radix(&cleaned[i * 2..i * 2 + 2], 16).unwrap_or(0);
        let b1 = u8::from_str_radix(&cleaned[(i + 1) * 2..(i + 1) * 2 + 2], 16).unwrap_or(0);
        let b2 = u8::from_str_radix(&cleaned[(i + 2) * 2..(i + 2) * 2 + 2], 16).unwrap_or(0);
        let b3 = u8::from_str_radix(&cleaned[(i + 3) * 2..(i + 3) * 2 + 2], 16).unwrap_or(0);
        out[HEADER_SIZE + i] = b0 ^ (state & 0xff) as u8;
        out[HEADER_SIZE + i + 1] = b1 ^ ((state >> 8) & 0xff) as u8;
        out[HEADER_SIZE + i + 2] = b2 ^ ((state >> 16) & 0xff) as u8;
        out[HEADER_SIZE + i + 3] = b3 ^ ((state >> 24) & 0xff) as u8;
        i += 4;
    }

    if i < len {
        state = next_xor_u32(state);
        let mut shift = 0u32;
        while i < len {
            let b = u8::from_str_radix(&cleaned[i * 2..i * 2 + 2], 16).unwrap_or(0);
            out[HEADER_SIZE + i] = b ^ ((state >> shift) & 0xff) as u8;
            i += 1;
            shift += 8;
        }
    }

    let mut hex_out = String::with_capacity(out.len() * 2);
    for byte in out {
        hex_out.push_str(&format!("{byte:02x}"));
    }
    Ok(hex_out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_sdx_container_header() {
        let encoded = encode_sdx_hex_with_salt(
            "ffd8ffe000104a464946".to_string(),
            "image/jpeg".to_string(),
            "shotdrop-sdx-v1-2026".to_string(),
            1.0,
            2.0,
            3.0,
            4.0,
        )
        .unwrap_or_default();
        assert_eq!(is_sdx_encoded_hex(encoded.clone()), Ok(true));
        assert!(encoded.starts_with("534458310101010203040a000000"));
    }
}
