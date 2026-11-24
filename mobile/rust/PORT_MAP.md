# Port map: mobile

5 of 13 units have a Rust port; no original changed since it was recorded.

## Ports

| Unit | Crate | In Rust | Kept in the original | Cases | Last diff | Original |
| --- | --- | --- | --- | ---: | ---: | --- |
| `src/config/backendConfig.ts` | `rust/backendconfig-rs` | `isUsablePublicWebOrigin`, `isValidAnonKey`, `getBackendConfig`, `updateBackendConfig` | - | 623 | 623/623 | unchanged |
| `src/lib/authHelpers.ts` | `rust/authhelpers-rs` | `normalizePhoneVN`, `sanitizeUsername`, `isLikelyPhoneInput`, `isOAuthProviderEnabled`, `parseOAuthCallbackUrl` | `mapAuthErrorMessage` | 1179 | 1179/1179 | unchanged |
| `src/lib/sdxCodecCore.ts` | `rust/sdxcodeccore-rs` | `guessImageContentType`, `mimeToCode`, `codeToMimeType`, `codeToExtension`, `hashSecretFnv1a`, `nextXorState`, `isSdxEncodedHex`, `encodeSdxHexWithSalt` | - | 1289 | 1289/1289 | unchanged |
| `src/lib/sessionSchedule.ts` | `rust/sessionschedule-rs` | `isSameLocalDate`, `formatAutoEndDateTime`, `formatAutoEndRemaining` | - | 497 | 497/497 | unchanged |
| `src/theme/tokens.ts` | `rust/tokens-rs` | `normalizeHexColor`, `isDarkThemeMode`, `buildThemeColors`, `formatThemeSummary`, `applyGlobalThemeColors` | - | 1046 | 1046/1046 | unchanged |

## Not ported yet

In the order `analyze` suggests.

| Unit | Lines | Exports | Readiness |
| --- | ---: | ---: | ---: |
| `src/styles/` | 1659 | 1 | 50 |
| `plugins/` | 97 | 0 | 91 |
| `src/types/` | 55 | 0 | 93 |
| `index.ts` | 7 | 0 | 96 |
| `App.tsx` | 903 | 0 | 54 |
| `src/services/` | 673 | 2 | 36 |
| `src/hooks/` | 3982 | 0 | 0 |
| `src/components/` | 7803 | 0 | 0 |

Regenerate with `rust-anything map --write`. Commit this file: when the original changes upstream, the next map marks every port whose recording it outdated.
