## `studiocore-rs` in Rust

![studiocore-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/studioCore.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 1198 / 1198 |
| Speedup, call included | 0.2x (geometric mean) |
| Fallback to the original | 0.0% (0 of 1198 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `parseDesktopJoinCode` | 227 | 502 ns | 3.2 µs | 0.2x |
| `isValidDesktopJoinCode` | 225 | 529 ns | 1.4 µs | 0.4x |
| `isDesktopCollaboratorSession` | 258 | 48 ns | 861 ns | 0.1x |
| `formatVndAmount` | 28 | 184 ns | 541 ns | 0.3x |
| `buildGuestGalleryUrl` | 257 | 339 ns | 1.5 µs | 0.2x |
| `summarizePhotoCounts` | 203 | 156 ns | 2.6 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
