//! JS bindings for `src/lib/sdxCodecCore.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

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

/// `guessImageContentType`.
#[napi(js_name = "guessImageContentType")]
pub fn guess_image_content_type(filename: String) -> napi::Result<String> {
    run(move || {
        let out = port::guess_image_content_type(filename)?;
        Ok(out)
    })
}

/// `mimeToCode`.
#[napi(js_name = "mimeToCode")]
pub fn mime_to_code(mime_type: String) -> napi::Result<f64> {
    run(move || {
        let out = port::mime_to_code(mime_type)?;
        Ok(out)
    })
}

/// `codeToMimeType`.
#[napi(js_name = "codeToMimeType")]
pub fn code_to_mime_type(code: f64) -> napi::Result<String> {
    run(move || {
        let out = port::code_to_mime_type(code)?;
        Ok(out)
    })
}

/// `codeToExtension`.
#[napi(js_name = "codeToExtension")]
pub fn code_to_extension(code: f64) -> napi::Result<String> {
    run(move || {
        let out = port::code_to_extension(code)?;
        Ok(out)
    })
}

/// `hashSecretFnv1a`.
#[napi(js_name = "hashSecretFnv1a")]
pub fn hash_secret_fnv1a(secret: String) -> napi::Result<f64> {
    run(move || {
        let out = port::hash_secret_fnv1a(secret)?;
        Ok(out)
    })
}

/// `nextXorState`.
#[napi(js_name = "nextXorState")]
pub fn next_xor_state(state: f64) -> napi::Result<f64> {
    run(move || {
        let out = port::next_xor_state(state)?;
        Ok(out)
    })
}

/// `isSdxEncodedHex`.
#[napi(js_name = "isSdxEncodedHex")]
pub fn is_sdx_encoded_hex(hex_payload: String) -> napi::Result<bool> {
    run(move || {
        let out = port::is_sdx_encoded_hex(hex_payload)?;
        Ok(out)
    })
}

/// `encodeSdxHexWithSalt`.
#[napi(js_name = "encodeSdxHexWithSalt")]
pub fn encode_sdx_hex_with_salt(
    raw_hex: String,
    mime_type: String,
    secret: String,
    salt0: f64,
    salt1: f64,
    salt2: f64,
    salt3: f64,
) -> napi::Result<String> {
    run(move || {
        let out =
            port::encode_sdx_hex_with_salt(raw_hex, mime_type, secret, salt0, salt1, salt2, salt3)?;
        Ok(out)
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

/// `guessImageContentType` over the binary wire.
#[napi(js_name = "guessImageContentTypeWire")]
pub fn guess_image_content_type_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let filename: String = r.string16()?;
        let out = &port::guess_image_content_type(filename)?;
        w.string16(out);
        Ok(())
    })
}

/// `mimeToCode` over the binary wire.
#[napi(js_name = "mimeToCodeWire")]
pub fn mime_to_code_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let mime_type: String = r.string16()?;
        let out = &port::mime_to_code(mime_type)?;
        w.f64(*out);
        Ok(())
    })
}

/// `codeToMimeType` over the binary wire.
#[napi(js_name = "codeToMimeTypeWire")]
pub fn code_to_mime_type_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let code: f64 = r.f64()?;
        let out = &port::code_to_mime_type(code)?;
        w.string16(out);
        Ok(())
    })
}

/// `codeToExtension` over the binary wire.
#[napi(js_name = "codeToExtensionWire")]
pub fn code_to_extension_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let code: f64 = r.f64()?;
        let out = &port::code_to_extension(code)?;
        w.string16(out);
        Ok(())
    })
}

/// `hashSecretFnv1a` over the binary wire.
#[napi(js_name = "hashSecretFnv1aWire")]
pub fn hash_secret_fnv1a_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let secret: String = r.string16()?;
        let out = &port::hash_secret_fnv1a(secret)?;
        w.f64(*out);
        Ok(())
    })
}

/// `nextXorState` over the binary wire.
#[napi(js_name = "nextXorStateWire")]
pub fn next_xor_state_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let state: f64 = r.f64()?;
        let out = &port::next_xor_state(state)?;
        w.f64(*out);
        Ok(())
    })
}

/// `isSdxEncodedHex` over the binary wire.
#[napi(js_name = "isSdxEncodedHexWire")]
pub fn is_sdx_encoded_hex_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let hex_payload: String = r.string16()?;
        let out = &port::is_sdx_encoded_hex(hex_payload)?;
        w.bool(*out);
        Ok(())
    })
}

/// `encodeSdxHexWithSalt` over the binary wire.
#[napi(js_name = "encodeSdxHexWithSaltWire")]
pub fn encode_sdx_hex_with_salt_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let raw_hex: String = r.string16()?;
        let mime_type: String = r.string16()?;
        let secret: String = r.string16()?;
        let salt0: f64 = r.f64()?;
        let salt1: f64 = r.f64()?;
        let salt2: f64 = r.f64()?;
        let salt3: f64 = r.f64()?;
        let out = &port::encode_sdx_hex_with_salt(
            raw_hex, mime_type, secret, salt0, salt1, salt2, salt3,
        )?;
        w.string16(out);
        Ok(())
    })
}
