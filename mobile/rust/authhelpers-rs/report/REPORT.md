## `authhelpers-rs` in Rust

![authhelpers-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/authHelpers.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 1179 / 1179 |
| Speedup, call included | 0.3x (geometric mean) |
| Fallback to the original | 0.0% (0 of 1179 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `normalizePhoneVN` | 223 | 506 ns | 594 ns | 0.9x |
| `sanitizeUsername` | 223 | 442 ns | 1.3 µs | 0.3x |
| `isLikelyPhoneInput` | 223 | 155 ns | 829 ns | 0.2x |
| `isOAuthProviderEnabled` | 287 | 89.1 µs | 74.7 µs | 1.2x |
| `parseOAuthCallbackUrl` | 223 | 431 ns | 5.5 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
