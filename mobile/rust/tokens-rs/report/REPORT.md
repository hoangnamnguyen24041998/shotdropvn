## `tokens-rs` in Rust

![tokens-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/theme/tokens.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 1046 / 1046 |
| Speedup, call included | 0.1x (geometric mean) |
| Fallback to the original | 0.0% (0 of 1046 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `normalizeHexColor` | 223 | 194 ns | 742 ns | 0.3x |
| `isDarkThemeMode` | 223 | 21 ns | 1.1 µs | 0.0x |
| `buildThemeColors` | 200 | 2.3 µs | 25.2 µs | 0.1x |
| `formatThemeSummary` | 200 | 342 ns | 3.7 µs | 0.1x |
| `applyGlobalThemeColors` | 200 | 714 ns | 23.3 µs | 0.0x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
