# Architecture Decision Records — ShotDropVN Desktop (`desktop/`)

## ADR-001: Incremental Verified Port with `rust-anything` + Native Tauri v2 Execution
- **Status:** accepted (2026-11-26)
- **Context:** ShotDropVN Desktop is a Tauri v2 application (`desktop/src-tauri/` + `desktop/src/`) for two-way Inbox/Outbox folder sync, built-in camera Wi-Fi FTP reception, SDX-v1 media encoding/decoding, and multi-photographer Team QR collaboration.
- **Decision:** Port every core deterministic TypeScript domain module (`src/lib/authHelpers.ts`, `src/lib/sdxCodecCore.ts`, `src/lib/studioCore.ts`) into verified Rust crates under `desktop/rust/` using `rust-anything` v4.0.0 (`bridge`, `record`, `build`, `diff`, `gate`, `map --write`), AND embed those exact verified Rust implementations directly into the native Tauri v2 Rust backend (`desktop/src-tauri/src/rust_core.rs`) exposed as compiled `#[tauri::command]` endpoints.
- **Consequences:** 100% behavioral equivalence proven against recorded TypeScript characterization suites, plus native compiled Rust execution inside the shipped macOS `.app` and `.dmg` release binary.

## ADR-002: Preserve JS UTF-16 String & Whitespace Semantics
- **Status:** accepted (2026-11-26)
- **Context:** JavaScript `.trim()` strips UTF-8 BOM (`\u{feff}`), and `String.prototype.charCodeAt` iterates UTF-16 code units (`encode_utf16` in Rust), which matters for FNV-1a key hashing in SDX-v1.
- **Decision:** Use `encode_utf16()` for FNV-1a hashing and explicit JS-compatible whitespace trimming (`c.is_whitespace() || c == '\u{feff}'`) across all `port.rs` and `src-tauri` modules.
- **Consequences:** Byte-for-byte parity between Web, Mobile, and Desktop SDX-v1 containers and auth/session parsers across arbitrary Unicode inputs.
