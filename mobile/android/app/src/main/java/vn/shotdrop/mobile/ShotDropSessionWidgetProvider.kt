package vn.shotdrop.mobile

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews

class ShotDropSessionWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    val snapshot = ShotDropLiveSessionStore.load(context)
    for (widgetId in appWidgetIds) {
      updateSingleWidget(context, appWidgetManager, widgetId, snapshot)
    }
  }

  companion object {
    fun updateAllWidgets(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val component = ComponentName(context, ShotDropSessionWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      if (ids == null || ids.isEmpty()) return
      val snapshot = ShotDropLiveSessionStore.load(context)
      for (widgetId in ids) {
        updateSingleWidget(context, manager, widgetId, snapshot)
      }
    }

    private fun updateSingleWidget(
      context: Context,
      manager: AppWidgetManager,
      widgetId: Int,
      snapshot: LiveSessionSnapshot
    ) {
      val views = RemoteViews(context.packageName, R.layout.widget_shotdrop_session)

      val openIntent = Intent(
        Intent.ACTION_VIEW,
        Uri.parse("vn.shotdrop.mobile://session"),
        context,
        MainActivity::class.java
      ).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      val pendingOpen = PendingIntent.getActivity(
        context,
        2041,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      views.setOnClickPendingIntent(R.id.widget_root, pendingOpen)

      if (snapshot.widgetEnabled && snapshot.hasSession && snapshot.qrUrl.isNotBlank()) {
        views.setViewVisibility(R.id.widget_active_container, View.VISIBLE)
        views.setViewVisibility(R.id.widget_empty_container, View.GONE)

        val liveLabel = if (snapshot.teamCount > 1) {
          "LIVE • TEAM ${snapshot.teamCount}"
        } else {
          "LIVE"
        }
        views.setTextViewText(R.id.widget_live_badge, liveLabel)
        views.setTextViewText(
          R.id.widget_session_name,
          snapshot.eventName.ifBlank { "Phiên #${snapshot.qrHash}" }
        )
        val displayCode = snapshot.sessionCode.ifBlank { snapshot.qrHash.uppercase() }
        views.setTextViewText(R.id.widget_session_code, "MÃ: $displayCode")

        val metaText = buildString {
          append("${snapshot.photoCount} ảnh")
          if (snapshot.qrHash.isNotBlank()) {
            append(" • #${snapshot.qrHash}")
          }
        }
        views.setTextViewText(R.id.widget_session_meta, metaText)

        val qrBmp = ShotDropLiveSessionStore.generateQrBitmap(snapshot.qrUrl, 360)
        if (qrBmp != null) {
          views.setImageViewBitmap(R.id.widget_qr_image, qrBmp)
        }
      } else {
        views.setViewVisibility(R.id.widget_active_container, View.GONE)
        views.setViewVisibility(R.id.widget_empty_container, View.VISIBLE)
      }

      manager.updateAppWidget(widgetId, views)
    }
  }
}
