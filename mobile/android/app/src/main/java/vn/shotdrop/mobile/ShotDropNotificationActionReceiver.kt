package vn.shotdrop.mobile

import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast

class ShotDropNotificationActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_COPY_CODE) {
      val code = intent.getStringExtra(EXTRA_SESSION_CODE)?.trim().orEmpty()
      if (code.isNotEmpty()) {
        val clipboard =
          context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        clipboard?.setPrimaryClip(ClipData.newPlainText("ShotDropVN Code", code))
        Toast.makeText(
          context,
          "Đã sao chép mã phiên: $code",
          Toast.LENGTH_SHORT
        ).show()
      }
    }
  }

  companion object {
    const val ACTION_COPY_CODE = "vn.shotdrop.mobile.ACTION_COPY_SESSION_CODE"
    const val EXTRA_SESSION_CODE = "extra_session_code"
  }
}
