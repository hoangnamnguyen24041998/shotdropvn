## `backendconfig-rs` in Rust

![backendconfig-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/config/backendConfig.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 623 / 623 |
| Speedup, call included | 0.1x (geometric mean) |
| Fallback to the original | 0.0% (0 of 623 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `isUsablePublicWebOrigin` | 211 | 294 ns | 1.3 µs | 0.2x |
| `isValidAnonKey` | 211 | 63 ns | 902 ns | 0.1x |
| `getBackendConfig` | 1 | 142 ns | 16.8 µs | 0.0x |
| `updateBackendConfig` | 200 | 681 ns | 7.4 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
