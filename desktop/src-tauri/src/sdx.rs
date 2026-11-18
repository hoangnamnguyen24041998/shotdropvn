const MAGIC: [u8; 4] = [0x53, 0x44, 0x58, 0x31]; // "SDX1"
const FORMAT_VERSION: u8 = 1;
const HEADER_SIZE: usize = 14;
pub const DEFAULT_SECRET: &str = "shotdrop-sdx-v1-2026";

pub fn is_sdx_encoded(bytes: &[u8]) -> bool {
  bytes.len() >= HEADER_SIZE && bytes[0..4] == MAGIC && bytes[4] == FORMAT_VERSION
}

fn hash_secret_fnv1a(secret: &str) -> u32 {
  let mut hash: u32 = 0x811c9dc5;
  for unit in secret.encode_utf16() {
    hash ^= unit as u32;
    hash = hash.wrapping_mul(0x01000193);
  }
  if hash == 0 {
    0x9e3779b9
  } else {
    hash
  }
}

fn apply_keystream_xor(src: &[u8], dst: &mut [u8], secret: &str, salt: [u8; 4]) {
  let salt_word = u32::from_le_bytes(salt);
  let mut state = hash_secret_fnv1a(secret) ^ salt_word;
  if state == 0 {
    state = 0x9e3779b9;
  }

  let len = src.len();
  let mut i = 0usize;
  while i + 3 < len {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;

    dst[i] = src[i] ^ (state & 0xff) as u8;
    dst[i + 1] = src[i + 1] ^ ((state >> 8) & 0xff) as u8;
    dst[i + 2] = src[i + 2] ^ ((state >> 16) & 0xff) as u8;
    dst[i + 3] = src[i + 3] ^ ((state >> 24) & 0xff) as u8;
    i += 4;
  }

  if i < len {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    let mut shift = 0u32;
    while i < len {
      dst[i] = src[i] ^ ((state >> shift) & 0xff) as u8;
      i += 1;
      shift += 8;
    }
  }
}

pub fn mime_code_from_ext(ext: &str) -> u8 {
  match ext.trim_start_matches('.').to_ascii_lowercase().as_str() {
    "png" => 2,
    "webp" => 3,
    "heic" => 4,
    "heif" => 5,
    _ => 1,
  }
}

pub fn ext_from_mime_code(code: u8) -> &'static str {
  match code {
    2 => "png",
    3 => "webp",
    4 => "heic",
    5 => "heif",
    _ => "jpg",
  }
}

pub fn encode_sdx_bytes(raw_bytes: &[u8], ext: &str, secret: &str) -> Vec<u8> {
  let nanos = std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|d| d.subsec_nanos())
    .unwrap_or(0x13572468);
  let salt = nanos.to_le_bytes();

  let mut out = vec![0u8; HEADER_SIZE + raw_bytes.len()];
  out[0..4].copy_from_slice(&MAGIC);
  out[4] = FORMAT_VERSION;
  out[5] = mime_code_from_ext(ext);
  out[6..10].copy_from_slice(&salt);
  let len_bytes = (raw_bytes.len() as u32).to_le_bytes();
  out[10..14].copy_from_slice(&len_bytes);

  apply_keystream_xor(raw_bytes, &mut out[HEADER_SIZE..], secret, salt);
  out
}

pub fn decode_sdx_or_passthrough(bytes: &[u8], secret: &str) -> (Vec<u8>, &'static str, bool) {
  if !is_sdx_encoded(bytes) {
    return (bytes.to_vec(), "jpg", false);
  }
  let mime_code = bytes[5];
  let salt = [bytes[6], bytes[7], bytes[8], bytes[9]];
  let expected_len = u32::from_le_bytes([bytes[10], bytes[11], bytes[12], bytes[13]]) as usize;
  let payload = &bytes[HEADER_SIZE..];
  let actual_len = expected_len.min(payload.len());

  let mut out = vec![0u8; actual_len];
  apply_keystream_xor(&payload[..actual_len], &mut out, secret, salt);
  (out, ext_from_mime_code(mime_code), true)
}
