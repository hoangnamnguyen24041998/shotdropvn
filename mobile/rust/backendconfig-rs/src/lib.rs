//! JS bindings for `src/config/backendConfig.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;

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

/// `isUsablePublicWebOrigin`.
#[napi(js_name = "isUsablePublicWebOrigin")]
pub fn is_usable_public_web_origin(url: Option<String>) -> napi::Result<bool> {
    run(move || {
        let out = port::is_usable_public_web_origin(url)?;
        Ok(out)
    })
}

/// `isValidAnonKey`.
#[napi(js_name = "isValidAnonKey")]
pub fn is_valid_anon_key(key: Option<String>) -> napi::Result<bool> {
    run(move || {
        let out = port::is_valid_anon_key(key)?;
        Ok(out)
    })
}

/// `getBackendConfig`.
#[napi(js_name = "getBackendConfig")]
pub fn get_backend_config() -> napi::Result<String> {
    run(move || {
        let out = port::get_backend_config()?;
        crate::js::to_json(&out)
    })
}

/// `updateBackendConfig`.
#[napi(js_name = "updateBackendConfig")]
pub fn update_backend_config(patch: String) -> napi::Result<()> {
    run(move || {
        let patch = crate::js::from_json(&patch)?;
        port::update_backend_config(patch)?;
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

/// `isUsablePublicWebOrigin` over the binary wire.
#[napi(js_name = "isUsablePublicWebOriginWire")]
pub fn is_usable_public_web_origin_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let url: Option<String> = r.opt_js(|r| r.string16())?;
        let out = &port::is_usable_public_web_origin(url)?;
        w.bool(*out);
        Ok(())
    })
}

/// `isValidAnonKey` over the binary wire.
#[napi(js_name = "isValidAnonKeyWire")]
pub fn is_valid_anon_key_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let key: Option<String> = r.opt_js(|r| r.string16())?;
        let out = &port::is_valid_anon_key(key)?;
        w.bool(*out);
        Ok(())
    })
}

static S_GET_BACKEND_CONFIG_OUT: wire::Schema = wire::Schema::Obj(&[
    ("provider", wire::Schema::Str16),
    (
        "codec",
        wire::Schema::Obj(&[
            ("mode", wire::Schema::Str16),
            ("secret", wire::Schema::Str16),
            ("encodedUploadMimeType", wire::Schema::Str16),
        ]),
    ),
    (
        "supabase",
        wire::Schema::Obj(&[
            ("url", wire::Schema::Str16),
            ("anonKey", wire::Schema::Str16),
            ("storageBucket", wire::Schema::Str16),
            ("sessionsTable", wire::Schema::Str16),
            ("photosTable", wire::Schema::Str16),
        ]),
    ),
    (
        "customRest",
        wire::Schema::Obj(&[
            ("baseUrl", wire::Schema::Str16),
            ("authToken", wire::Schema::Str16),
            (
                "endpoints",
                wire::Schema::Obj(&[
                    ("createSession", wire::Schema::Str16),
                    ("getSession", wire::Schema::Str16),
                    ("endAllSessions", wire::Schema::Str16),
                    ("listPhotos", wire::Schema::Str16),
                    ("uploadPhoto", wire::Schema::Str16),
                    ("deletePhotos", wire::Schema::Str16),
                ]),
            ),
        ]),
    ),
    ("webOrigin", wire::Schema::Str16),
]);

/// `getBackendConfig` over the binary wire.
#[napi(js_name = "getBackendConfigWire")]
pub fn get_backend_config_wire() -> napi::Result<f64> {
    wire_io(|_r, w| {
        let out = &port::get_backend_config()?;
        wire::write_value(w, out, &S_GET_BACKEND_CONFIG_OUT)?;
        Ok(())
    })
}

static S_UPDATE_BACKEND_CONFIG_0: wire::Schema = wire::Schema::Dyn;

/// `updateBackendConfig` over the binary wire.
#[napi(js_name = "updateBackendConfigWire")]
pub fn update_backend_config_wire() -> napi::Result<f64> {
    wire_io(|r, _w| {
        let patch: serde_json::Value = wire::read_value(r, &S_UPDATE_BACKEND_CONFIG_0)?;
        let () = port::update_backend_config(patch)?;
        Ok(())
    })
}
