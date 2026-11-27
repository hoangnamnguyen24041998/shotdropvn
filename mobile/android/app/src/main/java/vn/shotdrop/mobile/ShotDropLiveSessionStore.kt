package vn.shotdrop.mobile

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel

data class LiveSessionSnapshot(
  val hasSession: Boolean,
  val sessionId: String,
  val eventName: String,
  val qrHash: String,
  val sessionCode: String,
  val qrUrl: String,
  val photoCount: Int,
  val teamCount: Int,
  val isCollaborator: Boolean,
  val statusMenuEnabled: Boolean,
  val widgetEnabled: Boolean,
  val updatedAt: Long
)

object ShotDropLiveSessionStore {
  private const val PREF_NAME = "shotdrop_live_session_v1"

  fun save(context: Context, snapshot: LiveSessionSnapshot) {
    context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean("hasSession", snapshot.hasSession)
      .putString("sessionId", snapshot.sessionId)
      .putString("eventName", snapshot.eventName)
      .putString("qrHash", snapshot.qrHash)
      .putString("sessionCode", snapshot.sessionCode)
      .putString("qrUrl", snapshot.qrUrl)
      .putInt("photoCount", snapshot.photoCount)
      .putInt("teamCount", snapshot.teamCount)
      .putBoolean("isCollaborator", snapshot.isCollaborator)
      .putBoolean("statusMenuEnabled", snapshot.statusMenuEnabled)
      .putBoolean("widgetEnabled", snapshot.widgetEnabled)
      .putLong("updatedAt", snapshot.updatedAt)
      .apply()
  }

  fun load(context: Context): LiveSessionSnapshot {
    val sp = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
    return LiveSessionSnapshot(
      hasSession = sp.getBoolean("hasSession", false),
      sessionId = sp.getString("sessionId", "") ?: "",
      eventName = sp.getString("eventName", "") ?: "",
      qrHash = sp.getString("qrHash", "") ?: "",
      sessionCode = sp.getString("sessionCode", "") ?: "",
      qrUrl = sp.getString("qrUrl", "") ?: "",
      photoCount = sp.getInt("photoCount", 0),
      teamCount = sp.getInt("teamCount", 1).coerceAtLeast(1),
      isCollaborator = sp.getBoolean("isCollaborator", false),
      statusMenuEnabled = sp.getBoolean("statusMenuEnabled", true),
      widgetEnabled = sp.getBoolean("widgetEnabled", true),
      updatedAt = sp.getLong("updatedAt", 0L)
    )
  }

  fun generateQrBitmap(content: String, sizePx: Int = 360): Bitmap? {
    if (content.isBlank()) return null
    return try {
      val hints = mapOf(
        EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
        EncodeHintType.MARGIN to 1,
        EncodeHintType.CHARACTER_SET to "UTF-8"
      )
      val matrix = QRCodeWriter().encode(
        content,
        BarcodeFormat.QR_CODE,
        sizePx,
        sizePx,
        hints
      )
      val width = matrix.width
      val height = matrix.height
      val pixels = IntArray(width * height)
      for (y in 0 until height) {
        val offset = y * width
        for (x in 0 until width) {
          pixels[offset + x] = if (matrix.get(x, y)) Color.BLACK else Color.WHITE
        }
      }
      val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      bmp.setPixels(pixels, 0, width, 0, 0, width, height)
      bmp
    } catch (_: Throwable) {
      null
    }
  }
}
