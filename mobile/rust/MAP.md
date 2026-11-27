# Rust Migration Map — ShotDropVN Mobile (`mobile/`)

Goal: Port ShotDropVN Mobile's core modules to Rust using [`erkamyaman/rust-anything`](https://github.com/erkamyaman/rust-anything), prove 100% behavioral parity via `record` / `diff` / `gate`, wire native mobile execution for Android & iOS, and build both **Android Release APK** and **iOS Dev IPA** (`namnh98@gmail.com`).

## ADR Index
- [ADR-001](./DECISIONS.md#adr-001-incremental-verified-port-with-rust-anything--native-mobile-core): Incremental Verified Port with `rust-anything` + Native Mobile Core
- [ADR-002](./DECISIONS.md#adr-002-preserve-utf-16--js-numbercolor-semantics): Preserve UTF-16 & JS Number/Color Semantics

## Units Plan & Status

| Wave | Unit | Target Crate | State | Proof |
| ---: | :--- | :--- | :--- | :--- |
| 0 | `src/config/backendConfig.ts` | `rust/backendconfig-rs` | `done` | `623/623 (100%)` · `gate passed` |
| 0 | `src/theme/tokens.ts` | `rust/tokens-rs` | `done` | `1046/1046 (100%)` · `100% line cov` · `gate passed` |
| 1 | `src/lib/authHelpers.ts` | `rust/authhelpers-rs` | `done` | `1179/1179 (100%)` · `gate passed` |
| 1 | `src/lib/sessionSchedule.ts` | `rust/sessionschedule-rs` | `done` | `497/497 (100%)` · `gate passed` |
| 1 | `src/lib/sdxCodecCore.ts` (`mediaCodec.ts` core) | `rust/sdxcodeccore-rs` | `done` | `1289/1289 (100%)` · `gate passed` |
| 2 | React Native UI & Hooks (`src/components/`, `src/hooks/`, `App.tsx`) | `keep` (wired to verified core + native `ShotDropRustCore`) | `done` | Verified via Android APK & iOS IPA builds |
