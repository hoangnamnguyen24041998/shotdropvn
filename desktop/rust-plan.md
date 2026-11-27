# Rust migration plan: desktop (TypeScript/JavaScript)

1 package, 7 source files (4860 lines), 0 test files, 7 UI files, grouped into 5 units.

| Ready | Caution | Blocked | Keep in source language |
| ---: | ---: | ---: | ---: |
| 1 | 1 | 0 | 3 |

## Start here

Best first ports: safe to port (readiness) and worth porting (loops and string work, tests, size).

| # | Unit | Lines | Priority | Readiness | Tests | Bridge | Main risks |
| ---: | --- | ---: | ---: | ---: | ---: | --- | --- |
| 1 | `src/lib/` | 670 | 30 | 38 | 0 | wasm-bindgen | String offsets and slicing (9); Async and promises (19); Insertion-ordered maps and object keys (2) |

### `src/lib/`

670 lines in 6 files, wave 1, priority 30, readiness 38, bridge **wasm-bindgen**.

- 2 npm dependencies not in the crate table: check them by hand.
- No tests found: write characterization tests against the original code first.
- Portable code: wasm-bindgen keeps it running in browsers and Node. It needs the wasm32-unknown-unknown target and wasm-bindgen; `bridge --kind napi` runs with what Node already has.
- String offsets and slicing x9: `src/lib/authHelpers.ts:7`, `src/lib/authHelpers.ts:34`, `src/lib/authHelpers.ts:35`
- Async and promises x19: `src/lib/authHelpers.ts:61`, `src/lib/authHelpers.ts:69`, `src/lib/authHelpers.ts:74`
- Insertion-ordered maps and object keys x2: `src/lib/mediaDecoder.ts:87`, `src/lib/mediaDecoder.ts:88`
- Number semantics x91: `src/lib/mediaDecoder.ts:26`, `src/lib/mediaDecoder.ts:27`, `src/lib/mediaDecoder.ts:33`
- Clock and random numbers x5: `src/lib/mediaDecoder.ts:62`, `src/lib/mediaDecoder.ts:63`, `src/lib/mediaDecoder.ts:64`
- Exceptions x4: `src/lib/authHelpers.ts:32`, `src/lib/authHelpers.ts:68`, `src/lib/mediaDecoder.ts:92`

## Order by package

Packages come after the workspace packages they use. Inside a package, port by wave: a unit's imports are in earlier waves.

### 1. shotdropvn-desktop (`.`, portable, 0 test files)

| Wave | Unit | Status | Lines | Readiness | Bridge | Main risks |
| ---: | --- | --- | ---: | ---: | --- | --- |
| 0 | `src/types/` | ready | 83 | 93 | wasm-bindgen | - |
| 1 | `src/lib/` | caution | 670 | 38 | wasm-bindgen | String offsets and slicing (9); Async and promises (19) |
| 2 | `src/components/` | keep | 2529 | 0 | keep | String offsets and slicing (3); Callback-shaped APIs (36) |
| 3 | `src/App.tsx` | keep | 1569 | 7 | keep | String offsets and slicing (11); Async and promises (99) |
| 4 | `src/main.tsx` | keep | 9 | 96 | keep | - |

## npm dependencies

| Package | Units | Rust | Fit | Note |
| --- | ---: | --- | --- | --- |
| `@supabase/supabase-js` | 1 | ? | unknown |  |
| `@tauri-apps/api` | 1 | ? | unknown |  |

## Risk guide

- **String offsets and slicing** (High): JS indexes strings in UTF-16 code units, Rust in UTF-8 bytes. Offsets that cross the boundary must be converted, or non-ASCII text gets wrong ranges silently.
- **Insertion-ordered maps and object keys** (Medium): JS Map, Set and object keys keep insertion order. `HashMap` does not: use `indexmap` wherever order reaches output. With serde_json's `preserve_order`, `Map::remove` swaps the last key into the hole: use `shift_remove` for JS `delete`. Sort with `js::sort` when a comparator can return NaN: the order then depends on V8's algorithm.
- **Exceptions** (Low): Thrown errors become `Result`. Errors crossing the bridge must map back to the same JS error shape.
- **Async and promises** (Medium): Promises become futures. Bridge with napi-rs `async fn` or `wasm-bindgen-futures`, or keep the async shell in JS and port the sync core.
- **Callback-shaped APIs** (Medium): Function-typed parameters and methods cross the bridge on every call. Keep boundaries coarse: pass data in, get data out.
- **Number semantics** (Low): JS numbers are f64; bitwise ops truncate to i32; parseInt is lenient. Pick Rust integer types deliberately. Printing differs: `${n}` gives `1e+21`, `1e-7` and `0` for -0 where Rust's `{}` does not, so use `js::number_to_string`. `Math.round` rounds halves up (-2.5 gives -2), Rust's `round` away from zero: use `js::math_round`. `toFixed` rounds exact halves up ((2.5).toFixed(0) is "3"), Rust's `{:.0}` to even.
- **Clock and random numbers** (Low): Results that depend on the time or on random numbers differ on every run, so a plain recording cannot pin them down. Record with `record --pin-clock` (TS/JS with the napi bridge, Python): `Date.now()`, `new Date()` and `Math.random` (`time.time`, `datetime.now` and `random`) then return fixed values during record, diff and gate, and the port reads the same ones from `src/port/pinned.rs` (`now_ms()`, `random()`, a documented mulberry32). Or pass the time and the seed in as parameters.
