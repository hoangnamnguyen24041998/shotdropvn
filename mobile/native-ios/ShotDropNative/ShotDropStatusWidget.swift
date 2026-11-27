import Foundation
import React
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif

@objc(ShotDropStatusWidget)
class ShotDropStatusWidget: NSObject {

  @objc
  static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc(syncSessionState:resolver:rejecter:)
  func syncSessionState(
    _ payload: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let snapshot = ShotDropLiveSessionSnapshot(
      hasSession: (payload["hasSession"] as? Bool) ?? false,
      sessionId: (payload["sessionId"] as? String) ?? "",
      eventName: (payload["eventName"] as? String) ?? "",
      qrHash: (payload["qrHash"] as? String) ?? "",
      sessionCode: (payload["sessionCode"] as? String) ?? "",
      qrUrl: (payload["qrUrl"] as? String) ?? "",
      photoCount: (payload["photoCount"] as? NSNumber)?.intValue ?? 0,
      teamCount: max(1, (payload["teamCount"] as? NSNumber)?.intValue ?? 1),
      isCollaborator: (payload["isCollaborator"] as? Bool) ?? false,
      statusMenuEnabled: (payload["statusMenuEnabled"] as? Bool) ?? true,
      widgetEnabled: (payload["widgetEnabled"] as? Bool) ?? true,
      updatedAt: (payload["updatedAt"] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970 * 1000
    )

    ShotDropWidgetSharedStore.save(snapshot)

    #if canImport(WidgetKit)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
    #endif

    #if canImport(ActivityKit)
    if #available(iOS 16.1, *) {
      Task {
        await self.syncLiveActivity(snapshot: snapshot)
      }
    }
    #endif

    resolve(true)
  }

  #if canImport(ActivityKit)
  @available(iOS 16.1, *)
  private func syncLiveActivity(snapshot: ShotDropLiveSessionSnapshot) async {
    let activeActivities = Activity<ShotDropSessionAttributes>.activities

    if !snapshot.statusMenuEnabled || !snapshot.hasSession || snapshot.sessionId.isEmpty {
      for activity in activeActivities {
        await activity.end(dismissalPolicy: .immediate)
      }
      return
    }

    guard ActivityAuthorizationInfo().areActivitiesEnabled else {
      return
    }

    let state = ShotDropSessionAttributes.ContentState(
      eventName: snapshot.eventName.isEmpty ? "Phiên #\(snapshot.qrHash)" : snapshot.eventName,
      sessionCode: snapshot.sessionCode.isEmpty ? snapshot.qrHash.uppercased() : snapshot.sessionCode,
      qrHash: snapshot.qrHash,
      qrUrl: snapshot.qrUrl,
      photoCount: snapshot.photoCount,
      teamCount: snapshot.teamCount,
      isCollaborator: snapshot.isCollaborator
    )

    if let existing = activeActivities.first(where: { $0.attributes.sessionId == snapshot.sessionId }) {
      for stale in activeActivities where stale.id != existing.id {
        await stale.end(dismissalPolicy: .immediate)
      }
      await existing.update(using: state)
      return
    }

    for stale in activeActivities {
      await stale.end(dismissalPolicy: .immediate)
    }

    let attributes = ShotDropSessionAttributes(sessionId: snapshot.sessionId)
    do {
      _ = try Activity<ShotDropSessionAttributes>.request(
        attributes: attributes,
        contentState: state,
        pushType: nil
      )
    } catch {
      // Ignore if Live Activities are temporarily restricted on device
    }
  }
  #endif

  @objc(getCapabilities:rejecter:)
  func getCapabilities(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    var supportsLiveActivity = false
    var liveActivityEnabled = false

    #if canImport(ActivityKit)
    if #available(iOS 16.1, *) {
      supportsLiveActivity = true
      liveActivityEnabled = ActivityAuthorizationInfo().areActivitiesEnabled
    }
    #endif

    resolve([
      "platform": "ios",
      "nativeAvailable": true,
      "notificationsGranted": true,
      "supportsLiveActivity": supportsLiveActivity,
      "liveActivityEnabled": liveActivityEnabled,
      "canPinWidget": false,
    ])
  }

  @objc(requestNotificationPermission:rejecter:)
  func requestNotificationPermission(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(true)
  }

  @objc(requestPinWidget:rejecter:)
  func requestPinWidget(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(false)
  }
}
