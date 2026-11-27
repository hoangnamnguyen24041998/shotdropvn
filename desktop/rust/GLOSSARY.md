# Domain Glossary — ShotDropVN Desktop (`desktop/`)

| Original TS Term | Meaning | Rust Equivalent (`desktop/rust/` & `src-tauri`) |
| :--- | :--- | :--- |
| `SDX1` (`sdxCodecCore.ts`) | 14-byte header + FNV-1a/XOR stream container for media | `sdxcodeccore_rs::port` / `sdx` |
| `pairing_code` / `qr_code_hash` | 6-char Team/Desktop room code or 6-char guest QR hash | `studiocore_rs::port::parse_desktop_join_code` |
| `SessionRecord` | Active event QR session owned by Host or joined by Collaborator | `studiocore_rs::port::is_desktop_collaborator_session` |
| `normalizePhoneVN` | Vietnamese E.164 phone normalizer (`+84...`) | `authhelpers_rs::port::normalize_phone_vn` |
| `Outbox` / `Inbox` | Watched local folder pushing to QR / receiving from Mobile | `sync_engine::SyncEngine` (`src-tauri`) |
