## `sessionschedule-rs` in Rust

![sessionschedule-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/sessionSchedule.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 497 / 497 |
| Speedup, call included | 0.2x (geometric mean) |
| Fallback to the original | 0.0% (0 of 497 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `isSameLocalDate` | 83 | 22.6 µs | 16.3 µs | 1.4x |
| `formatAutoEndDateTime` | 200 | 794 ns | 14.7 µs | 0.1x |
| `formatAutoEndRemaining` | 214 | 455 ns | 3.6 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
