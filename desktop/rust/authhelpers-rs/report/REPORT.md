## `authhelpers-rs` in Rust

![authhelpers-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/authHelpers.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 1185 / 1185 |
| Speedup, call included | 0.3x (geometric mean) |
| Fallback to the original | 0.0% (0 of 1185 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `normalizePhoneVN` | 226 | 418 ns | 568 ns | 0.7x |
| `sanitizeUsername` | 223 | 550 ns | 1.0 µs | 0.5x |
| `isLikelyPhoneInput` | 224 | 93 ns | 601 ns | 0.2x |
| `parseOAuthCallbackUrl` | 225 | 375 ns | 3.9 µs | 0.1x |
| `isOAuthProviderEnabled` | 287 | 5.6 µs | 26.1 µs | 0.2x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
