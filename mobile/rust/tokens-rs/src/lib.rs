//! JS bindings for `src/theme/tokens.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `normalizeHexColor`.
#[napi(js_name = "normalizeHexColor")]
pub fn normalize_hex_color(raw: String) -> napi::Result<napi::bindgen_prelude::Either<String, ()>> {
    run(move || {
        let out = port::normalize_hex_color(raw)?;
        Ok(out.map_or(
            napi::bindgen_prelude::Either::B(()),
            napi::bindgen_prelude::Either::A,
        ))
    })
}

/// `isDarkThemeMode`.
#[napi(js_name = "isDarkThemeMode")]
pub fn is_dark_theme_mode(mode: String) -> napi::Result<bool> {
    run(move || {
        let out = port::is_dark_theme_mode(mode)?;
        Ok(out)
    })
}

/// `buildThemeColors`.
#[napi(js_name = "buildThemeColors")]
pub fn build_theme_colors(pref: String) -> napi::Result<String> {
    run(move || {
        let pref = crate::js::from_json(&pref)?;
        let out = port::build_theme_colors(pref)?;
        crate::js::to_json(&out)
    })
}

/// `formatThemeSummary`.
#[napi(js_name = "formatThemeSummary")]
pub fn format_theme_summary(pref: String) -> napi::Result<String> {
    run(move || {
        let pref = crate::js::from_json(&pref)?;
        let out = port::format_theme_summary(pref)?;
        Ok(out)
    })
}

/// `applyGlobalThemeColors`.
#[napi(js_name = "applyGlobalThemeColors")]
pub fn apply_global_theme_colors(next: String) -> napi::Result<()> {
    run(move || {
        let next = crate::js::from_json(&next)?;
        port::apply_global_theme_colors(next)?;
        Ok(())
    })
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| *w.borrow_mut() = Some((input, output, len)));
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

/// `normalizeHexColor` over the binary wire.
#[napi(js_name = "normalizeHexColorWire")]
pub fn normalize_hex_color_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let raw: String = r.string16()?;
        let out = &port::normalize_hex_color(raw)?;
        match out {
            Some(x0) => {
                w.tag(1);
                w.string16(x0);
            }
            None => w.tag(2),
        }
        Ok(())
    })
}

/// `isDarkThemeMode` over the binary wire.
#[napi(js_name = "isDarkThemeModeWire")]
pub fn is_dark_theme_mode_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let mode: String = r.string16()?;
        let out = &port::is_dark_theme_mode(mode)?;
        w.bool(*out);
        Ok(())
    })
}

static S_BUILD_THEME_COLORS_0: wire::Schema = wire::Schema::Dyn;
static S_BUILD_THEME_COLORS_OUT: wire::Schema = wire::Schema::Obj(&[
    ("canvas", wire::Schema::Str16),
    ("surface", wire::Schema::Str16),
    ("surfaceElevated", wire::Schema::Str16),
    ("subtle", wire::Schema::Str16),
    ("subtlePressed", wire::Schema::Str16),
    ("border", wire::Schema::Str16),
    ("borderStrong", wire::Schema::Str16),
    ("textPrimary", wire::Schema::Str16),
    ("textSecondary", wire::Schema::Str16),
    ("textMuted", wire::Schema::Str16),
    ("textInverse", wire::Schema::Str16),
    ("textInverseMuted", wire::Schema::Str16),
    ("accent", wire::Schema::Str16),
    ("accentSoft", wire::Schema::Str16),
    ("live", wire::Schema::Str16),
    ("liveDark", wire::Schema::Str16),
    ("liveSoft", wire::Schema::Str16),
    ("liveBorder", wire::Schema::Str16),
    ("warning", wire::Schema::Str16),
    ("warningDark", wire::Schema::Str16),
    ("warningSoft", wire::Schema::Str16),
    ("warningBorder", wire::Schema::Str16),
    ("syncing", wire::Schema::Str16),
    ("syncingSoft", wire::Schema::Str16),
    ("error", wire::Schema::Str16),
    ("errorSoft", wire::Schema::Str16),
    ("errorBorder", wire::Schema::Str16),
    ("badgeOverlay", wire::Schema::Str16),
    ("scrimStrong", wire::Schema::Str16),
]);

/// `buildThemeColors` over the binary wire.
#[napi(js_name = "buildThemeColorsWire")]
pub fn build_theme_colors_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let pref: serde_json::Value = wire::read_value(r, &S_BUILD_THEME_COLORS_0)?;
        let out = &port::build_theme_colors(pref)?;
        wire::write_value(w, out, &S_BUILD_THEME_COLORS_OUT)?;
        Ok(())
    })
}

static S_FORMAT_THEME_SUMMARY_0: wire::Schema = wire::Schema::Dyn;

/// `formatThemeSummary` over the binary wire.
#[napi(js_name = "formatThemeSummaryWire")]
pub fn format_theme_summary_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let pref: serde_json::Value = wire::read_value(r, &S_FORMAT_THEME_SUMMARY_0)?;
        let out = &port::format_theme_summary(pref)?;
        w.string16(out);
        Ok(())
    })
}

static S_APPLY_GLOBAL_THEME_COLORS_0: wire::Schema = wire::Schema::Dyn;

/// `applyGlobalThemeColors` over the binary wire.
#[napi(js_name = "applyGlobalThemeColorsWire")]
pub fn apply_global_theme_colors_wire() -> napi::Result<f64> {
    wire_io(|r, _w| {
        let next: serde_json::Value = wire::read_value(r, &S_APPLY_GLOBAL_THEME_COLORS_0)?;
        let () = port::apply_global_theme_colors(next)?;
        Ok(())
    })
}
