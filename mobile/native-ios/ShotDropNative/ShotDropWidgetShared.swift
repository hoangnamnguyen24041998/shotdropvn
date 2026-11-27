import Foundation
import Security
import CoreImage
import UIKit
#if canImport(ActivityKit)
import ActivityKit
#endif

public struct ShotDropLiveSessionSnapshot: Codable, Equatable {
  public var hasSession: Bool
  public var sessionId: String
  public var eventName: String
  public var qrHash: String
  public var sessionCode: String
  public var qrUrl: String
  public var photoCount: Int
  public var teamCount: Int
  public var isCollaborator: Bool
  public var statusMenuEnabled: Bool
  public var widgetEnabled: Bool
  public var updatedAt: Double

  public static let empty = ShotDropLiveSessionSnapshot(
    hasSession: false,
    sessionId: "",
    eventName: "",
    qrHash: "",
    sessionCode: "",
    qrUrl: "",
    photoCount: 0,
    teamCount: 1,
    isCollaborator: false,
    statusMenuEnabled: true,
    widgetEnabled: true,
    updatedAt: 0
  )
}

#if canImport(ActivityKit)
@available(iOS 16.1, *)
public struct ShotDropSessionAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var eventName: String
    public var sessionCode: String
    public var qrHash: String
    public var qrUrl: String
    public var photoCount: Int
    public var teamCount: Int
    public var isCollaborator: Bool

    public init(
      eventName: String,
      sessionCode: String,
      qrHash: String,
      qrUrl: String,
      photoCount: Int,
      teamCount: Int,
      isCollaborator: Bool
    ) {
      self.eventName = eventName
      self.sessionCode = sessionCode
      self.qrHash = qrHash
      self.qrUrl = qrUrl
      self.photoCount = photoCount
      self.teamCount = teamCount
      self.isCollaborator = isCollaborator
    }
  }

  public var sessionId: String

  public init(sessionId: String) {
    self.sessionId = sessionId
  }
}
#endif

public enum ShotDropWidgetSharedStore {
  private static let service = "vn.shotdrop.mobile.live_session"
  private static let account = "snapshot_v1"
  private static let defaultsKey = "shotdrop_live_session_snapshot_v1"

  private static var accessGroup: String? {
    if let raw = Bundle.main.object(forInfoDictionaryKey: "ShotDropKeychainGroup") as? String {
      let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
      if !trimmed.isEmpty && !trimmed.contains("$(") {
        return trimmed
      }
    }
    return nil
  }

  public static func save(_ snapshot: ShotDropLiveSessionSnapshot) {
    guard let data = try? JSONEncoder().encode(snapshot) else { return }

    // 1. Always keep a local UserDefaults backup
    UserDefaults.standard.set(data, forKey: defaultsKey)

    // 2. Write to shared Keychain access group (works across Main App & WidgetKit even on Personal Teams!)
    var baseQuery: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
    ]
    if let group = accessGroup {
      baseQuery[kSecAttrAccessGroup as String] = group
    }

    SecItemDelete(baseQuery as CFDictionary)

    var addQuery = baseQuery
    addQuery[kSecValueData as String] = data
    addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
    SecItemAdd(addQuery as CFDictionary, nil)
  }

  public static func load() -> ShotDropLiveSessionSnapshot {
    var query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: account,
      kSecReturnData as String: true,
      kSecMatchLimit as String: kSecMatchLimitOne,
    ]
    if let group = accessGroup {
      query[kSecAttrAccessGroup as String] = group
    }

    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecSuccess,
       let data = item as? Data,
       let decoded = try? JSONDecoder().decode(ShotDropLiveSessionSnapshot.self, from: data) {
      return decoded
    }

    if let data = UserDefaults.standard.data(forKey: defaultsKey),
       let decoded = try? JSONDecoder().decode(ShotDropLiveSessionSnapshot.self, from: data) {
      return decoded
    }

    return .empty
  }

  public static func generateQrImage(from string: String, scale: CGFloat = 8) -> UIImage? {
    guard !string.isEmpty, let data = string.data(using: .utf8) else { return nil }
    guard let filter = CIFilter(name: "CIQRCodeGenerator") else { return nil }
    filter.setValue(data, forKey: "inputMessage")
    filter.setValue("M", forKey: "inputCorrectionLevel")
    guard let outputImage = filter.outputImage else { return nil }
    let transformed = outputImage.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    let context = CIContext(options: nil)
    guard let cgImage = context.createCGImage(transformed, from: transformed.extent) else {
      return nil
    }
    return UIImage(cgImage: cgImage)
  }
}
