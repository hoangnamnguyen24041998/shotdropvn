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

Wrote /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/backendconfig-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/backendconfig-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/tokens-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/tokens-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/authhelpers-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/authhelpers-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/sessionschedule-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/sessionschedule-rs/report/card.svg

---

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

Wrote /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/sdxcodeccore-rs/report/REPORT.md and /Users/namnguyenne/Desktop/shotdropvn/mobile/rust/sdxcodeccore-rs/report/card.svg
