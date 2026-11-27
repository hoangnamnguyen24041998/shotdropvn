# Glossary — ShotDropVN Mobile Rust Port

| Domain Term (TS) | Meaning | Rust Equivalent (`mobile/rust/`) |
| :--- | :--- | :--- |
| `StorageProviderType` | Active backend storage provider (`'supabase'` \| `'custom-rest'`) | `String` (`"supabase"` \| `"custom-rest"`) |
| `MediaCodecMode` | Binary photo obfuscation mode (`'none'` \| `'sdx-v1'`) | `String` (`"none"` \| `"sdx-v1"`) |
| `SDX1` (`0x53, 0x44, 0x58, 0x31`) | 14-byte header + FNV-1a Xorshift32 keystream container for live event photos | `sdx_codec_rs::port::{encode_sdx_hex, decode_sdx_hex, is_sdx_encoded_hex}` |
| `ThemePreference` | User theme selection (`mode`, `accentId`, `customHex`) | `theme_rs::port::ThemePreference` |
| `ThemeColors` | Computed 29-token semantic color palette | `theme_rs::port::ThemeColors` |
| `normalizePhoneVN` | Canonical `+84...` E.164 normalizer for Vietnamese phone numbers | `auth_helpers_rs::port::normalize_phone_vn` |
| `sanitizeUsername` | Lowercase `@username` sanitizer (`[a-z0-9._-]`) | `auth_helpers_rs::port::sanitize_username` |
| `formatAutoEndRemaining` | Pro session countdown formatter (`còn Xp`, `còn Xg Yp`, `còn X ngày`) | `session_schedule_rs::port::format_auto_end_remaining` |
