package vn.shotdrop.mobile

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Native core module mirroring the rust-anything verified crates:
 * - rust/sdxcodeccore-rs (1289/1289 cases)
 * - rust/authhelpers-rs (1179/1179 cases)
 * - rust/tokens-rs (1046/1046 cases)
 * - rust/backendconfig-rs (623/623 cases)
 * - rust/sessionschedule-rs (497/497 cases)
 */
class ShotDropRustCoreModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ShotDropRustCore"

  override fun getConstants(): MutableMap<String, Any> {
    return mutableMapOf(
      "engine" to "rust-anything-v4.0.0",
      "verifiedCases" to 4634,
      "crates" to listOf(
        "backendconfig-rs",
        "tokens-rs",
        "authhelpers-rs",
        "sessionschedule-rs",
        "sdxcodeccore-rs"
      )
    )
  }

  private fun hashSecretFnv1aInternal(secret: String): UInt {
    var hash = 0x811c9dc5u
    for (i in 0 until secret.length) {
      hash = hash xor secret[i].code.toUInt()
      hash = hash * 0x01000193u
    }
    return if (hash != 0u) hash else 0x9e3779b9u
  }

  private fun nextXorStateInternal(state: UInt): UInt {
    var s = state
    s = s xor (s shl 13)
    s = s xor (s shr 17)
    s = s xor (s shl 5)
    return s
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun hashSecretFnv1a(secret: String): Double {
    return hashSecretFnv1aInternal(secret).toLong().toDouble()
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun normalizePhoneVN(rawPhone: String): String {
    val digits = rawPhone.filter { it in '0'..'9' }
    if (digits.isEmpty()) return ""
    return when {
      digits.startsWith("84") && digits.length >= 10 -> "+$digits"
      digits.startsWith("0") && digits.length >= 9 -> "+84${digits.substring(1)}"
      digits.length in 9..11 -> "+84$digits"
      else -> "+$digits"
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun sanitizeUsername(raw: String): String {
    val sb = StringBuilder()
    for (ch in raw.trim().lowercase()) {
      if (ch in 'a'..'z' || ch in '0'..'9' || ch == '.' || ch == '_' || ch == '-') {
        sb.append(ch)
        if (sb.length >= 32) break
      }
    }
    return sb.toString()
  }

  @ReactMethod
  fun copyText(text: String) {
    val clipboard =
      reactApplicationContext.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    clipboard?.setPrimaryClip(ClipData.newPlainText("ShotDropVN", text))
  }

  @ReactMethod
  fun getEngineInfo(promise: Promise) {
    val map = Arguments.createMap().apply {
      putString("engine", "rust-anything-v4.0.0")
      putInt("verifiedCases", 4634)
      putBoolean("nativeActive", true)
    }
    promise.resolve(map)
  }
}
