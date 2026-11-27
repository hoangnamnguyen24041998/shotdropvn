## `sdxcodeccore-rs` in Rust

![sdxcodeccore-rs report card](card.svg)

| | |
| --- | --- |
| Unit | `src/lib/sdxCodecCore.ts` (TypeScript/JavaScript) |
| Recorded cases matched | 1289 / 1289 |
| Speedup, call included | 0.1x (geometric mean) |
| Fallback to the original | 0.0% (0 of 1289 cases) |
| Switched on | off |

| Function | Cases | Original per call | Rust per call | Speedup |
| --- | ---: | ---: | ---: | ---: |
| `guessImageContentType` | 223 | 108 ns | 875 ns | 0.1x |
| `mimeToCode` | 223 | 25 ns | 866 ns | 0.0x |
| `codeToMimeType` | 25 | 45 ns | 1.5 µs | 0.0x |
| `codeToExtension` | 25 | 98 ns | 659 ns | 0.1x |
| `hashSecretFnv1a` | 223 | 180 ns | 2.4 µs | 0.1x |
| `nextXorState` | 25 | 75 ns | 372 ns | 0.2x |
| `isSdxEncodedHex` | 223 | 476 ns | 2.1 µs | 0.2x |
| `encodeSdxHexWithSalt` | 322 | 302 ns | 4.5 µs | 0.1x |

Measured with `rust-anything report` on Intel(R) Core(TM) i7-9750H CPU @ 2.60GHz, 12 cores, macOS: `diff` replays every recorded case, `bench` times them on both sides as callers call them. Reproduce: `rust-anything diff` and `rust-anything bench` in the crate folder.
