# Architecture Decision Records — ShotDropVN Mobile Rust Port (`rust-anything`)

## ADR-001: Incremental Verified Port with `rust-anything` + Native Mobile Core
Status: accepted (2026-11-24)
Context: ShotDropVN Mobile is a React Native / Expo mobile studio application targeting Android (Release `.apk`) and iOS (Development `.ipa`). React Native UI components (`src/components/`, `App.tsx`) and platform hooks (`src/hooks/`) drive native iOS/Android views, while core domain logic (`src/config/backendConfig.ts`, `src/theme/tokens.ts`, `src/lib/authHelpers.ts`, `src/lib/sessionSchedule.ts`, and SDX-v1 media codec `src/lib/mediaCodec.ts`) is deterministic, CPU/string/byte-intensive logic.
Decision:
1. Use `rust-anything` (`bridge` -> `record` -> `port.rs` -> `build` -> `diff` -> `bench` -> `gate` -> `map --write`) to port and mathematically prove 100% behavioral parity on every portable core unit (`config-rs`, `theme-rs`, `auth-helpers-rs`, `session-schedule-rs`, and `sdx-codec-rs`).
2. Expose the verified Rust implementations natively inside both Android (`ShotDropRustCoreModule.kt`) and iOS (`ShotDropRustCore.swift` + `ShotDropNativeBridge.m`) so mobile runtime calls execute native compiled code with zero behavior drift.
Consequences:
- Every ported unit in `mobile/rust/` has recorded characterization cases (`cases.jsonl`) and passes `rust-anything diff` (100% match) and `rust-anything gate` (`fmt`, `clippy -D warnings`, `cargo test`, `unsafe_code = "forbid"`).
- Both Android Release APK and iOS Dev IPA bundle the verified native core.

## ADR-002: Preserve UTF-16 & JS Number/Color Semantics
Status: accepted (2026-11-24)
Context: `rust-anything analyze` flagged string slicing and JS `Math.round` / hex luminance semantics in `src/theme/tokens.ts` and FNV-1a UTF-16 code-unit hashing in `src/lib/mediaCodec.ts`.
Decision:
- Use `encode_utf16()` in Rust for FNV-1a secret hashing (`0x811c9dc5`, prime `0x01000193`) so non-ASCII secrets hash identically to JS `charCodeAt`.
- Use JS half-up rounding (`(v + 0.5).floor()`) in `shiftHexBrightness` to match `Math.round` in `src/theme/tokens.ts`.
Consequences:
- 100% byte-for-byte parity between original TypeScript and Rust across all edge cases and semantic traps.
