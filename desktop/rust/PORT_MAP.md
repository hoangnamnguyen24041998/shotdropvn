# Port map: desktop

3 of 7 units have a Rust port; no original changed since it was recorded.

## Ports

| Unit | Crate | In Rust | Kept in the original | Cases | Last diff | Original |
| --- | --- | --- | --- | ---: | ---: | --- |
| `src/lib/authHelpers.ts` | `rust/authhelpers-rs` | `normalizePhoneVN`, `sanitizeUsername`, `isLikelyPhoneInput`, `parseOAuthCallbackUrl`, `isOAuthProviderEnabled` | `mapAuthErrorMessage` | 1185 | 1185/1185 | unchanged |
| `src/lib/sdxCodecCore.ts` | `rust/sdxcodeccore-rs` | `mimeToCode`, `codeToMimeType`, `hashSecretFnv1a`, `nextXorState`, `isSdxHeaderHex`, `encodeSdxHexWithSalt` | - | 978 | 978/978 | unchanged |
| `src/lib/studioCore.ts` | `rust/studiocore-rs` | `parseDesktopJoinCode`, `isValidDesktopJoinCode`, `isDesktopCollaboratorSession`, `formatVndAmount`, `buildGuestGalleryUrl`, `summarizePhotoCounts` | - | 1198 | 1198/1198 | unchanged |

## Not ported yet

In the order `analyze` suggests.

| Unit | Lines | Exports | Readiness |
| --- | ---: | ---: | ---: |
| `src/types/` | 84 | 0 | 93 |
| `src/main.tsx` | 9 | 0 | 96 |
| `src/App.tsx` | 1816 | 0 | 0 |
| `src/components/` | 2931 | 0 | 0 |

Regenerate with `rust-anything map --write`. Commit this file: when the original changes upstream, the next map marks every port whose recording it outdated.
