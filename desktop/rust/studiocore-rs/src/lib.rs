//! JS bindings for `src/lib/studioCore.ts`: generated from the signatures in `port.rs` by rust-anything.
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

/// `parseDesktopJoinCode`.
#[napi(js_name = "parseDesktopJoinCode")]
pub fn parse_desktop_join_code(raw_input: String) -> napi::Result<String> {
    run(move || {
        let out = port::parse_desktop_join_code(raw_input)?;
        crate::js::to_json(&out)
    })
}

/// `isValidDesktopJoinCode`.
#[napi(js_name = "isValidDesktopJoinCode")]
pub fn is_valid_desktop_join_code(raw_input: String) -> napi::Result<bool> {
    run(move || {
        let out = port::is_valid_desktop_join_code(raw_input)?;
        Ok(out)
    })
}

/// `isDesktopCollaboratorSession`.
#[napi(js_name = "isDesktopCollaboratorSession")]
pub fn is_desktop_collaborator_session(
    owner_id: String,
    current_user_id: String,
    joined_via_code: bool,
) -> napi::Result<bool> {
    run(move || {
        let out =
            port::is_desktop_collaborator_session(owner_id, current_user_id, joined_via_code)?;
        Ok(out)
    })
}

/// `formatVndAmount`.
#[napi(js_name = "formatVndAmount")]
pub fn format_vnd_amount(amount: f64) -> napi::Result<String> {
    run(move || {
        let out = port::format_vnd_amount(amount)?;
        Ok(out)
    })
}

/// `buildGuestGalleryUrl`.
#[napi(js_name = "buildGuestGalleryUrl")]
pub fn build_guest_gallery_url(web_origin: String, qr_code_hash: String) -> napi::Result<String> {
    run(move || {
        let out = port::build_guest_gallery_url(web_origin, qr_code_hash)?;
        Ok(out)
    })
}

/// `summarizePhotoCounts`.
#[napi(js_name = "summarizePhotoCounts")]
pub fn summarize_photo_counts(sources: Vec<String>, statuses: Vec<String>) -> napi::Result<String> {
    run(move || {
        let out = port::summarize_photo_counts(sources, statuses)?;
        crate::js::to_json(&out)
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

static S_PARSE_DESKTOP_JOIN_CODE_OUT: wire::Schema = wire::Schema::Obj(&[
    ("kind", wire::Schema::Str16),
    ("candidate", wire::Schema::Str16),
    ("displayLabel", wire::Schema::Str16),
]);

/// `parseDesktopJoinCode` over the binary wire.
#[napi(js_name = "parseDesktopJoinCodeWire")]
pub fn parse_desktop_join_code_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let raw_input: String = r.string16()?;
        let out = &port::parse_desktop_join_code(raw_input)?;
        wire::write_value(w, out, &S_PARSE_DESKTOP_JOIN_CODE_OUT)?;
        Ok(())
    })
}

/// `isValidDesktopJoinCode` over the binary wire.
#[napi(js_name = "isValidDesktopJoinCodeWire")]
pub fn is_valid_desktop_join_code_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let raw_input: String = r.string16()?;
        let out = &port::is_valid_desktop_join_code(raw_input)?;
        w.bool(*out);
        Ok(())
    })
}

/// `isDesktopCollaboratorSession` over the binary wire.
#[napi(js_name = "isDesktopCollaboratorSessionWire")]
pub fn is_desktop_collaborator_session_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let owner_id: String = r.string16()?;
        let current_user_id: String = r.string16()?;
        let joined_via_code: bool = r.bool()?;
        let out =
            &port::is_desktop_collaborator_session(owner_id, current_user_id, joined_via_code)?;
        w.bool(*out);
        Ok(())
    })
}

/// `formatVndAmount` over the binary wire.
#[napi(js_name = "formatVndAmountWire")]
pub fn format_vnd_amount_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let amount: f64 = r.f64()?;
        let out = &port::format_vnd_amount(amount)?;
        w.string16(out);
        Ok(())
    })
}

/// `buildGuestGalleryUrl` over the binary wire.
#[napi(js_name = "buildGuestGalleryUrlWire")]
pub fn build_guest_gallery_url_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let web_origin: String = r.string16()?;
        let qr_code_hash: String = r.string16()?;
        let out = &port::build_guest_gallery_url(web_origin, qr_code_hash)?;
        w.string16(out);
        Ok(())
    })
}

static S_SUMMARIZE_PHOTO_COUNTS_OUT: wire::Schema = wire::Schema::Obj(&[
    ("total", wire::Schema::Num),
    ("mobile", wire::Schema::Num),
    ("desktop", wire::Schema::Num),
    ("ftp", wire::Schema::Num),
    ("pending", wire::Schema::Num),
]);

/// `summarizePhotoCounts` over the binary wire.
#[napi(js_name = "summarizePhotoCountsWire")]
pub fn summarize_photo_counts_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let sources: Vec<String> = r.list(|r| r.string16())?;
        let statuses: Vec<String> = r.list(|r| r.string16())?;
        let out = &port::summarize_photo_counts(sources, statuses)?;
        wire::write_value(w, out, &S_SUMMARIZE_PHOTO_COUNTS_OUT)?;
        Ok(())
    })
}
