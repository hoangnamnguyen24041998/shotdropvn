# Rust migration plan: mobile (TypeScript/JavaScript)

1 package, 23 source files (16584 lines), 0 test files, 22 UI files, grouped into 11 units.

| Ready | Caution | Blocked | Keep in source language |
| ---: | ---: | ---: | ---: |
| 6 | 2 | 0 | 3 |

## Start here

Best first ports: safe to port (readiness) and worth porting (loops and string work, tests, size).

| # | Unit | Lines | Priority | Readiness | Tests | Bridge | Main risks |
| ---: | --- | ---: | ---: | ---: | ---: | --- | --- |
| 1 | `src/config/` | 164 | 56 | 91 | 0 | napi-rs | - |
| 2 | `src/theme/` | 333 | 50 | 71 | 0 | napi-rs | String offsets and slicing (7); Number semantics (7) |
| 3 | `src/styles/` | 1659 | 30 | 50 | 0 | napi-rs | - |

### `src/config/`

164 lines in 1 file, wave 0, priority 56, readiness 91, bridge **napi-rs**.

- Leaf: imports no other unit.
- No tests found: write characterization tests against the original code first.

### `src/theme/`

333 lines in 1 file, wave 0, priority 50, readiness 71, bridge **napi-rs**.

- Leaf: imports no other unit.
- No tests found: write characterization tests against the original code first.
- String offsets and slicing x7: `src/theme/tokens.ts:141`, `src/theme/tokens.ts:142`, `src/theme/tokens.ts:143`
- Number semantics x7: `src/theme/tokens.ts:141`, `src/theme/tokens.ts:142`, `src/theme/tokens.ts:143`

### `src/styles/`

1659 lines in 1 file, wave 1, priority 30, readiness 50, bridge **napi-rs**.

- 1 npm dependencies not in the crate table: check them by hand.
- No tests found: write characterization tests against the original code first.

## Order by package

Packages come after the workspace packages they use. Inside a package, port by wave: a unit's imports are in earlier waves.

### 1. mobile (`.`, node, 0 test files)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `plugins/` | ready | 97 | 91 | napi-rs | Insertion-ordered maps and object keys (1); Exceptions (1) |
| 0 | `src/config/` | ready | 164 | 91 | napi-rs | - |
| 0 | `src/theme/` | ready | 333 | 71 | napi-rs | String offsets and slicing (7); Number semantics (7) |
| 1 | `src/styles/` | ready | 1659 | 50 | napi-rs | - |
| 1 | `src/lib/` | caution | 908 | 10 | napi-rs | String offsets and slicing (7); Async and promises (37) |
| 2 | `src/types/` | ready | 55 | 93 | napi-rs | - |
| 3 | `src/services/` | caution | 673 | 36 | napi-rs | String offsets and slicing (3); Async and promises (61) |
| 4 | `src/hooks/` | keep | 3982 | 0 | keep | String offsets and slicing (9); Regex features the `regex` crate lacks (1) |
| 5 | `src/components/` | keep | 7803 | 0 | keep | String offsets and slicing (16); Regex features the `regex` crate lacks (1) |
| 6 | `App.tsx` | keep | 903 | 54 | keep | Async and promises (11); Callback-shaped APIs (4) |
| 7 | `index.ts` | ready | 7 | 96 | napi-rs | - |

## npm dependencies

| Package | Units | Rust | Fit | Note |
| --- | ---: | --- | --- | --- |
| `expo` | 2 | ? | unknown |  |
| `expo-file-system` | 2 | ? | unknown |  |
| `react-native` | 2 | ? | unknown |  |
| `@supabase/supabase-js` | 1 | ? | unknown |  |
| `base64-arraybuffer` | 1 | ? | unknown |  |

## Risk guide

- **String offsets and slicing** (High): JS indexes strings in UTF-16 code units, Rust in UTF-8 bytes. Offsets that cross the boundary must be converted, or non-ASCII text gets wrong ranges silently.
- **Regex features the `regex` crate lacks** (High): Lookaround, backreferences and the `y` flag are not in the `regex` crate. Use `fancy-regex` for those patterns, or rewrite them, and test them on non-ASCII text: `\w`, `\b` and case-insensitive matching differ between engines even where a pattern compiles. JS `/i` without `u` never matches a non-ASCII letter to an ASCII one, Rust `(?i)` does (`ſ` matches `s`, the Kelvin sign `K` matches `k`): write `(?i-u)` or compare with `eq_ignore_ascii_case`.
- **Insertion-ordered maps and object keys** (Medium): JS Map, Set and object keys keep insertion order. `HashMap` does not: use `indexmap` wherever order reaches output. With serde_json's `preserve_order`, `Map::remove` swaps the last key into the hole: use `shift_remove` for JS `delete`. Sort with `js::sort` when a comparator can return NaN: the order then depends on V8's algorithm.
- **Exceptions** (Low): Thrown errors become `Result`. Errors crossing the bridge must map back to the same JS error shape.
- **Async and promises** (Medium): Promises become futures. Bridge with napi-rs `async fn` or `wasm-bindgen-futures`, or keep the async shell in JS and port the sync core.
- **Class inheritance** (Medium): Class hierarchies become traits plus composition; `instanceof` checks become enums.
- **Callback-shaped APIs** (Medium): Function-typed parameters and methods cross the bridge on every call. Keep boundaries coarse: pass data in, get data out.
- **Number semantics** (Low): JS numbers are f64; bitwise ops truncate to i32; parseInt is lenient. Pick Rust integer types deliberately. Printing differs: `${n}` gives `1e+21`, `1e-7` and `0` for -0 where Rust's `{}` does not, so use `js::number_to_string`. `Math.round` rounds halves up (-2.5 gives -2), Rust's `round` away from zero: use `js::math_round`. `toFixed` rounds exact halves up ((2.5).toFixed(0) is "3"), Rust's `{:.0}` to even.
- **JSON round-trips** (Low): JSON.stringify key order and number formatting must match `serde_json` output if the result is user-visible.
- **Clock and random numbers** (Low): Results that depend on the time or on random numbers differ on every run, so a plain recording cannot pin them down. Record with `record --pin-clock` (TS/JS with the napi bridge, Python): `Date.now()`, `new Date()` and `Math.random` (`time.time`, `datetime.now` and `random`) then return fixed values during record, diff and gate, and the port reads the same ones from `src/port/pinned.rs` (`now_ms()`, `random()`, a documented mulberry32). Or pass the time and the seed in as parameters.
