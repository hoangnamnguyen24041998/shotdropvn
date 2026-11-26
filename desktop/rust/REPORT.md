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

Wrote /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/sdxcodeccore-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/sdxcodeccore-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/studiocore-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/studiocore-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/authhelpers-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/desktop/rust/authhelpers-rs/report/card.svg
