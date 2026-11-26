# Rust Migration Map — ShotDropVN Desktop (`desktop/`)

Goal: Rewrite and verify ShotDropVN Desktop's core logic in Rust using [`erkamyaman/rust-anything`](https://github.com/erkamyaman/rust-anything) (`100%` diff & `gate`), wire native compiled execution into Tauri v2 (`src-tauri`), upgrade the UI with `impeccable` + `ui-ux-pro-max`, and ship the macOS Release bundle.

## ADR Index
- [ADR-001](./DECISIONS.md#adr-001-incremental-verified-port-with-rust-anything--native-tauri-v2-execution)
- [ADR-002](./DECISIONS.md#adr-002-preserve-js-utf-16-string--whitespace-semantics)

## Units Plan & Status

| Wave | Unit | Target Crate | State | Proof |
| ---: | :--- | :--- | :--- | :--- |
| 0 | `src/lib/sdxCodecCore.ts` | `rust/sdxcodeccore-rs` | `done` | `978/978 (100%)` · `100% cov` · `gate passed` |
| 0 | `src/lib/authHelpers.ts` | `rust/authhelpers-rs` | `done` | `1185/1185 (100%)` · `gate passed` |
| 1 | `src/lib/studioCore.ts` | `rust/studiocore-rs` | `done` | `1198/1198 (100%)` · `100% cov` · `gate passed` |
| 2 | Native Tauri Backend (`src-tauri/src/`) | `shotdropvn-desktop` | `done` | `cargo check` + `tauri build` |
| 2 | React Studio Workspace UI (`src/components/`, `src/App.tsx`) | `keep` (invokes native Tauri Rust commands) | `done` | `impeccable detect` + `tauri build` |
