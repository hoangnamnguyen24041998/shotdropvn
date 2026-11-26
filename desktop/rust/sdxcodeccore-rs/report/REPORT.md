## `sdxcodeccore-rs` in Rust

![sdxcodeccore-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/sdxCodecCore.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 978 / 978 |
| Speedup, call included | 0.1x (geometric mean) |
| Fallback to the original | 0.0% (0 of 978 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `mimeToCode` | 215 | 117 ns | 684 ns | 0.2x |
| `codeToMimeType` | 25 | 23 ns | 338 ns | 0.1x |
| `hashSecretFnv1a` | 211 | 67 ns | 731 ns | 0.1x |
| `nextXorState` | 25 | 22 ns | 125 ns | 0.2x |
| `isSdxHeaderHex` | 213 | 111 ns | 611 ns | 0.2x |
| `encodeSdxHexWithSalt` | 289 | 107 ns | 1.3 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
