package vn.shotdrop.mobile

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

class ShotDropStatusWidgetModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ShotDropStatusWidget"

  private fun hasNotificationPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      return NotificationManagerCompat.from(reactApplicationContext)
        .areNotificationsEnabled()
    }
    return ContextCompat.checkSelfPermission(
      reactApplicationContext,
      Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager =
      reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return
    val existing = manager.getNotificationChannel(CHANNEL_ID)
    if (existing != null) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Phiên chụp đang chạy",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Hiển thị phiên QR đang mở, mã Team và số ảnh trên thanh trạng thái"
      setShowBadge(false)
      enableVibration(false)
      setSound(null, null)
    }
    manager.createNotificationChannel(channel)
  }

  private fun updateStatusNotification(snapshot: LiveSessionSnapshot) {
    val nm = NotificationManagerCompat.from(reactApplicationContext)
    if (!snapshot.statusMenuEnabled || !snapshot.hasSession) {
      nm.cancel(NOTIFICATION_ID)
      return
    }
    if (!hasNotificationPermission()) {
      return
    }
    ensureNotificationChannel()

    val openIntent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("vn.shotdrop.mobile://session"),
      reactApplicationContext,
      MainActivity::class.java
    ).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPending = PendingIntent.getActivity(
      reactApplicationContext,
      3041,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val displayCode = snapshot.sessionCode.ifBlank { snapshot.qrHash.uppercase() }
    val copyIntent = Intent(
      reactApplicationContext,
      ShotDropNotificationActionReceiver::class.java
    ).apply {
      action = ShotDropNotificationActionReceiver.ACTION_COPY_CODE
      putExtra(ShotDropNotificationActionReceiver.EXTRA_SESSION_CODE, displayCode)
    }
    val copyPending = PendingIntent.getBroadcast(
      reactApplicationContext,
      3042,
      copyIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val title = "LIVE • ${snapshot.eventName.ifBlank { "Phiên #${snapshot.qrHash}" }}"
    val subtitle = buildString {
      append("Mã: $displayCode • ${snapshot.photoCount} ảnh")
      if (snapshot.teamCount > 1) {
        append(" • Team ${snapshot.teamCount} máy")
      }
    }

    val builder = NotificationCompat.Builder(reactApplicationContext, CHANNEL_ID)
      .setSmallIcon(R.mipmap.ic_launcher_round)
      .setContentTitle(title)
      .setContentText(subtitle)
      .setSubText("ShotDropVN")
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(openPending)
      .addAction(0, "Mở mã QR", openPending)
      .addAction(0, "Sao chép mã", copyPending)

    val qrBitmap = ShotDropLiveSessionStore.generateQrBitmap(snapshot.qrUrl, 256)
    if (qrBitmap != null) {
      builder.setLargeIcon(qrBitmap)
    }

    try {
      nm.notify(NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // Permission revoked concurrently
    }
  }

  @ReactMethod
  fun syncSessionState(payload: ReadableMap, promise: Promise) {
    try {
      val snapshot = LiveSessionSnapshot(
        hasSession = payload.hasKey("hasSession") && !payload.isNull("hasSession") && payload.getBoolean("hasSession"),
        sessionId = if (payload.hasKey("sessionId") && !payload.isNull("sessionId")) payload.getString("sessionId") ?: "" else "",
        eventName = if (payload.hasKey("eventName") && !payload.isNull("eventName")) payload.getString("eventName") ?: "" else "",
        qrHash = if (payload.hasKey("qrHash") && !payload.isNull("qrHash")) payload.getString("qrHash") ?: "" else "",
        sessionCode = if (payload.hasKey("sessionCode") && !payload.isNull("sessionCode")) payload.getString("sessionCode") ?: "" else "",
        qrUrl = if (payload.hasKey("qrUrl") && !payload.isNull("qrUrl")) payload.getString("qrUrl") ?: "" else "",
        photoCount = if (payload.hasKey("photoCount") && !payload.isNull("photoCount")) payload.getInt("photoCount") else 0,
        teamCount = if (payload.hasKey("teamCount") && !payload.isNull("teamCount")) payload.getInt("teamCount").coerceAtLeast(1) else 1,
        isCollaborator = payload.hasKey("isCollaborator") && !payload.isNull("isCollaborator") && payload.getBoolean("isCollaborator"),
        statusMenuEnabled = !payload.hasKey("statusMenuEnabled") || payload.isNull("statusMenuEnabled") || payload.getBoolean("statusMenuEnabled"),
        widgetEnabled = !payload.hasKey("widgetEnabled") || payload.isNull("widgetEnabled") || payload.getBoolean("widgetEnabled"),
        updatedAt = System.currentTimeMillis()
      )

      ShotDropLiveSessionStore.save(reactApplicationContext, snapshot)
      updateStatusNotification(snapshot)
      ShotDropSessionWidgetProvider.updateAllWidgets(reactApplicationContext)
      promise.resolve(true)
    } catch (err: Throwable) {
      promise.reject("STATUS_WIDGET_SYNC_ERROR", err.message, err)
    }
  }

  @ReactMethod
  fun getCapabilities(promise: Promise) {
    val canPin = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = AppWidgetManager.getInstance(reactApplicationContext)
      manager?.isRequestPinAppWidgetSupported == true
    } else {
      false
    }
    val map = Arguments.createMap().apply {
      putString("platform", "android")
      putBoolean("nativeAvailable", true)
      putBoolean("notificationsGranted", hasNotificationPermission())
      putBoolean("supportsLiveActivity", false)
      putBoolean("liveActivityEnabled", false)
      putBoolean("canPinWidget", canPin)
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun requestNotificationPermission(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      promise.resolve(hasNotificationPermission())
      return
    }
    if (hasNotificationPermission()) {
      promise.resolve(true)
      return
    }
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    ActivityCompat.requestPermissions(
      activity,
      arrayOf(Manifest.permission.POST_NOTIFICATIONS),
      REQ_POST_NOTIFICATIONS
    )
    promise.resolve(false)
  }

  @ReactMethod
  fun requestPinWidget(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(false)
      return
    }
    try {
      val manager = AppWidgetManager.getInstance(reactApplicationContext)
      if (manager == null || !manager.isRequestPinAppWidgetSupported) {
        promise.resolve(false)
        return
      }
      val provider = ComponentName(
        reactApplicationContext,
        ShotDropSessionWidgetProvider::class.java
      )
      val requested = manager.requestPinAppWidget(provider, null, null)
      promise.resolve(requested)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  companion object {
    private const val CHANNEL_ID = "shotdrop_live_session_channel"
    private const val NOTIFICATION_ID = 4201
    private const val REQ_POST_NOTIFICATIONS = 4202
  }
}
