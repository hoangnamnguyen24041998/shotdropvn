import Foundation
import ImageIO
import React
import UIKit
import UniformTypeIdentifiers

@objc(ShotDropUsbOtg)
class ShotDropUsbOtg: RCTEventEmitter, UIDocumentPickerDelegate {
  private struct ScannedFileItem {
    let handle: Int
    let url: URL
    let filename: String
    let size: Int64
    let modifiedMs: Int64
    let cameraKey: String
  }

  private static let usbChangedEvent = "ShotDropUsbOtgChanged"
  private static let maxCachedInboxFiles = 80
  private static let maxCachedThumbFiles = 180

  private let workQueue = DispatchQueue(label: "vn.shotdrop.usbOtg.ios", qos: .userInitiated)
  private let lock = NSLock()

  private var hasListeners = false
  private var selectedFolderUrl: URL?
  private var isSecurityScopedActive = false
  private var isBaselineInitialized = false
  private var knownHandles = Set<Int>()
  private var handleLookup: [Int: ScannedFileItem] = [:]
  private var pendingPickerResolve: RCTPromiseResolveBlock?

  private lazy var cachesRoot: URL = {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
  }()

  private lazy var otgInboxDir: URL = {
    let dir = cachesRoot.appendingPathComponent("otg_ios_inbox", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  private lazy var otgThumbDir: URL = {
    let dir = cachesRoot.appendingPathComponent("otg_ios_thumbs", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  override static func requiresMainQueueSetup() -> Bool {
    return true
  }

  override func supportedEvents() -> [String]! {
    return [Self.usbChangedEvent]
  }

  override func startObserving() {
    lock.lock()
    hasListeners = true
    lock.unlock()
  }

  override func stopObserving() {
    lock.lock()
    hasListeners = false
    lock.unlock()
  }

  deinit {
    releaseSecurityScope()
  }

  @objc(scanAndConnectCamera:rejecter:)
  func scanAndConnectCamera(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    workQueue.async { [weak self] in
      guard let self else {
        resolve(Self.makeStatus(connected: false, usbAttached: false, status: "NO_USB_DEVICE", deviceName: nil, total: 0))
        return
      }
      let result = self.performSyncInternal(manualRequest: true, fetchRecentCount: 0)
      resolve(result["status"])
    }
  }

  @objc(pollNewPhotosFromCamera:resolver:rejecter:)
  func pollNewPhotosFromCamera(
    _ fetchRecentCount: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    workQueue.async { [weak self] in
      guard let self else {
        resolve([])
        return
      }
      let result = self.performSyncInternal(manualRequest: false, fetchRecentCount: fetchRecentCount.intValue)
      resolve(result["newPhotos"] ?? [])
    }
  }

  @objc(syncUsbCamera:fetchRecentCount:resolver:rejecter:)
  func syncUsbCamera(
    _ manualRequest: Bool,
    fetchRecentCount: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    workQueue.async { [weak self] in
      guard let self else {
        resolve([
          "status": Self.makeStatus(connected: false, usbAttached: false, status: "NO_USB_DEVICE", deviceName: nil, total: 0),
          "newPhotos": [],
        ])
        return
      }
      resolve(self.performSyncInternal(manualRequest: manualRequest, fetchRecentCount: fetchRecentCount.intValue))
    }
  }

  @objc(getCameraPhotosSummary:resolver:rejecter:)
  func getCameraPhotosSummary(
    _ maxItems: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    workQueue.async { [weak self] in
      guard let self else {
        resolve(["totalCount": 0, "photos": [], "error": "Chưa chọn thư mục/thẻ nhớ OTG trên iOS"])
        return
      }
      self.lock.lock()
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      guard let folderUrl else {
        resolve([
          "totalCount": 0,
          "photos": [],
          "error": "Chưa chọn thư mục thẻ nhớ OTG — hãy cắm đầu đọc thẻ và bấm \"Chọn thư mục OTG\"",
        ])
        return
      }

      let scanned = self.scanJpegs(in: folderUrl)
      let total = scanned.count
      let limit = maxItems.intValue
      let slice = limit > 0 ? Array(scanned.suffix(limit).reversed()) : Array(scanned.reversed())

      var photos: [[String: Any]] = []
      photos.reserveCapacity(slice.count)
      for item in slice {
        let thumbPath = self.otgThumbDir.appendingPathComponent("thumb_\(item.handle).jpg")
        let thumbUri: Any = FileManager.default.fileExists(atPath: thumbPath.path) ? thumbPath.absoluteString : NSNull()
        photos.append([
          "handle": item.handle,
          "filename": item.filename,
          "size": Double(item.size),
          "cameraKey": item.cameraKey,
          "thumbUri": thumbUri,
        ])
      }

      resolve([
        "totalCount": total,
        "photos": photos,
      ])
    }
  }

  @objc(getCameraPhotoThumbnail:resolver:rejecter:)
  func getCameraPhotoThumbnail(
    _ handle: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let h = handle.intValue
    workQueue.async { [weak self] in
      guard let self else {
        resolve(["uri": NSNull()])
        return
      }

      let dest = self.otgThumbDir.appendingPathComponent("thumb_\(h).jpg")
      if FileManager.default.fileExists(atPath: dest.path) {
        resolve(["uri": dest.absoluteString])
        return
      }

      self.lock.lock()
      var item = self.handleLookup[h]
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      if item == nil, let folderUrl {
        _ = self.scanJpegs(in: folderUrl)
        self.lock.lock()
        item = self.handleLookup[h]
        self.lock.unlock()
      }

      guard let target = item else {
        resolve(["uri": NSNull()])
        return
      }

      let srcOpts: [CFString: Any] = [kCGImageSourceShouldCache: false]
      guard let source = CGImageSourceCreateWithURL(target.url as CFURL, srcOpts as CFDictionary) else {
        resolve(["uri": NSNull()])
        return
      }
      let thumbOpts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: 360,
        kCGImageSourceCreateThumbnailWithTransform: true,
      ]
      guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOpts as CFDictionary),
            let jpegData = UIImage(cgImage: cgImage).jpegData(compressionQuality: 0.72) else {
        resolve(["uri": NSNull()])
        return
      }

      do {
        try jpegData.write(to: dest, options: .atomic)
        Self.pruneOldFiles(in: self.otgThumbDir, maxKeep: Self.maxCachedThumbFiles)
        resolve(["uri": dest.absoluteString])
      } catch {
        resolve(["uri": NSNull()])
      }
    }
  }

  @objc(importCameraHandles:resolver:rejecter:)
  func importCameraHandles(
    _ handles: [NSNumber],
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let intHandles = handles.map { $0.intValue }
    workQueue.async { [weak self] in
      guard let self else {
        resolve(["photos": [], "error": "OTG module không khả dụng"])
        return
      }

      self.lock.lock()
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      if let folderUrl {
        _ = self.scanJpegs(in: folderUrl)
      }

      var imported: [[String: Any]] = []
      for h in intHandles {
        self.lock.lock()
        let item = self.handleLookup[h]
        self.lock.unlock()
        if let item, let dict = self.copyScannedItemToInbox(item) {
          imported.append(dict)
        }
      }

      resolve(["photos": imported])
    }
  }

  @objc(selectOtgDirectory:rejecter:)
  func selectOtgDirectory(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async { [weak self] in
      guard let self else {
        resolve(["granted": false])
        return
      }
      guard let presenter = Self.topViewController() else {
        resolve(["granted": false, "error": "Không tìm thấy màn hình hiện tại để mở trình chọn thư mục"])
        return
      }

      self.pendingPickerResolve = resolve
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
      picker.delegate = self
      picker.allowsMultipleSelection = false
      presenter.present(picker, animated: true)
    }
  }

  @objc(listOtgDirectoryJpegs:resolver:rejecter:)
  func listOtgDirectoryJpegs(
    _ directoryUri: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    workQueue.async { [weak self] in
      guard let self else {
        resolve([])
        return
      }
      self.lock.lock()
      let folderUrl = self.selectedFolderUrl ?? URL(string: directoryUri)
      self.lock.unlock()

      guard let targetUrl = folderUrl else {
        resolve([])
        return
      }
      let items = self.scanJpegs(in: targetUrl)
      resolve(items.map { $0.url.absoluteString })
    }
  }

  @objc(getSystemInsets:rejecter:)
  func getSystemInsets(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      let bottomInset = Self.keyWindowBottomInset()
      resolve(["bottom": Double(bottomInset)])
    }
  }

  // MARK: - UIDocumentPickerDelegate

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    pendingPickerResolve?(["granted": false])
    pendingPickerResolve = nil
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let picked = urls.first else {
      pendingPickerResolve?(["granted": false])
      pendingPickerResolve = nil
      return
    }

    let resolve = pendingPickerResolve
    pendingPickerResolve = nil

    workQueue.async { [weak self] in
      guard let self else {
        resolve?(["granted": false])
        return
      }

      self.releaseSecurityScope()
      let accessed = picked.startAccessingSecurityScopedResource()
      self.lock.lock()
      self.selectedFolderUrl = picked
      self.isSecurityScopedActive = accessed
      self.isBaselineInitialized = false
      self.knownHandles.removeAll()
      self.lock.unlock()

      let scanned = self.scanJpegs(in: picked)
      self.lock.lock()
      self.isBaselineInitialized = true
      for item in scanned {
        self.knownHandles.insert(item.handle)
      }
      self.lock.unlock()

      self.emitUsbChanged()
      resolve?([
        "granted": true,
        "directoryUri": picked.absoluteString,
        "deviceName": picked.lastPathComponent.isEmpty ? "Thẻ nhớ OTG" : picked.lastPathComponent,
        "photoCount": scanned.count,
      ])
    }
  }

  // MARK: - Internal Helpers

  private func performSyncInternal(manualRequest: Bool, fetchRecentCount: Int) -> [String: Any] {
    lock.lock()
    let folderUrl = selectedFolderUrl
    lock.unlock()

    guard let folderUrl else {
      let status = Self.makeStatus(
        connected: false,
        usbAttached: manualRequest,
        status: manualRequest ? "MASS_STORAGE" : "NO_USB_DEVICE",
        deviceName: manualRequest ? "Đầu đọc thẻ / USB iOS" : nil,
        total: 0,
        diagnosticInfo: "iOS Sandbox không mở cổng USB PTP thô; dùng đầu đọc thẻ nhớ qua nút Chọn thư mục OTG hoặc Wi-Fi Canon FTP.",
        error: manualRequest ? "Trên iPhone/iPad hãy cắm đầu đọc thẻ nhớ USB-C/Lightning rồi bấm \"Chọn thư mục OTG\" (chọn DCIM), hoặc dùng tab Wi-Fi." : nil
      )
      return [
        "status": status,
        "newPhotos": [],
      ]
    }

    let scanned = scanJpegs(in: folderUrl)
    let total = scanned.count
    let folderName = folderUrl.lastPathComponent.isEmpty ? "Thẻ nhớ OTG" : folderUrl.lastPathComponent

    var newItemsToImport: [ScannedFileItem] = []
    lock.lock()
    if !isBaselineInitialized {
      isBaselineInitialized = true
      if fetchRecentCount > 0 {
        newItemsToImport = Array(scanned.suffix(fetchRecentCount))
      }
      for item in scanned {
        knownHandles.insert(item.handle)
      }
    } else if fetchRecentCount > 0 {
      newItemsToImport = Array(scanned.suffix(fetchRecentCount))
      for item in newItemsToImport {
        knownHandles.insert(item.handle)
      }
    } else if fetchRecentCount == 0 {
      for item in scanned where !knownHandles.contains(item.handle) {
        knownHandles.insert(item.handle)
        newItemsToImport.append(item)
      }
    }
    lock.unlock()

    let imported = newItemsToImport.compactMap { copyScannedItemToInbox($0) }
    let status = Self.makeStatus(
      connected: true,
      usbAttached: true,
      status: "CONNECTED",
      deviceName: folderName,
      total: total,
      diagnosticInfo: "iOS Files/OTG • \(folderName)"
    )
    return [
      "status": status,
      "newPhotos": imported,
    ]
  }

  private func scanJpegs(in folderUrl: URL) -> [ScannedFileItem] {
    var items: [ScannedFileItem] = []
    let keys: [URLResourceKey] = [.isRegularFileKey, .fileSizeKey, .contentModificationDateKey]
    guard let enumerator = FileManager.default.enumerator(
      at: folderUrl,
      includingPropertiesForKeys: keys,
      options: [.skipsHiddenFiles]
    ) else {
      return []
    }

    let rootPath = folderUrl.path
    for case let fileUrl as URL in enumerator {
      let ext = fileUrl.pathExtension.lowercased()
      guard ext == "jpg" || ext == "jpeg" else { continue }
      guard let vals = try? fileUrl.resourceValues(forKeys: Set(keys)),
            vals.isRegularFile == true else { continue }
      let fileSize = Int64(vals.fileSize ?? 0)
      guard fileSize >= 128 else { continue }

      let modMs = Int64((vals.contentModificationDate ?? Date()).timeIntervalSince1970 * 1000)
      let relPath = fileUrl.path.replacingOccurrences(of: rootPath, with: "")
      let handle = Self.stableHandle(for: relPath)
      let filename = fileUrl.lastPathComponent
      let cameraKey = "ios-otg:\(filename.lowercased())#\(fileSize)"
      items.append(ScannedFileItem(
        handle: handle,
        url: fileUrl,
        filename: filename,
        size: fileSize,
        modifiedMs: modMs,
        cameraKey: cameraKey
      ))
    }

    items.sort {
      if $0.modifiedMs != $1.modifiedMs { return $0.modifiedMs < $1.modifiedMs }
      return $0.filename < $1.filename
    }

    lock.lock()
    for item in items {
      handleLookup[item.handle] = item
    }
    lock.unlock()

    return items
  }

  private func copyScannedItemToInbox(_ item: ScannedFileItem) -> [String: Any]? {
    let safeName = item.filename.replacingOccurrences(of: "[^a-zA-Z0-9._-]", with: "_", options: .regularExpression)
    let dest = otgInboxDir.appendingPathComponent("\(item.handle)_\(safeName)")
    do {
      if FileManager.default.fileExists(atPath: dest.path) {
        try FileManager.default.removeItem(at: dest)
      }
      try FileManager.default.copyItem(at: item.url, to: dest)
      Self.pruneOldFiles(in: otgInboxDir, maxKeep: Self.maxCachedInboxFiles)
      return [
        "id": "otg-ios-\(item.handle)",
        "uri": dest.absoluteString,
        "filename": item.filename,
        "handle": item.handle,
        "size": Double(item.size),
        "cameraKey": item.cameraKey,
        "creationTime": Double(item.modifiedMs),
      ]
    } catch {
      return nil
    }
  }

  private func releaseSecurityScope() {
    lock.lock()
    let active = isSecurityScopedActive
    let url = selectedFolderUrl
    isSecurityScopedActive = false
    selectedFolderUrl = nil
    lock.unlock()
    if active, let url {
      url.stopAccessingSecurityScopedResource()
    }
  }

  private func emitUsbChanged() {
    lock.lock()
    let shouldEmit = hasListeners
    lock.unlock()
    if shouldEmit {
      sendEvent(withName: Self.usbChangedEvent, body: nil)
    }
  }

  private static func stableHandle(for key: String) -> Int {
    var hash: UInt32 = 2166136261
    for byte in key.utf8 {
      hash ^= UInt32(byte)
      hash = hash &* 16777619
    }
    let masked = Int(hash & 0x7FFF_FFFF)
    return masked == 0 ? 1 : masked
  }

  private static func makeStatus(
    connected: Bool,
    usbAttached: Bool,
    status: String,
    deviceName: String?,
    total: Int,
    diagnosticInfo: String = "",
    error: String? = nil
  ) -> [String: Any] {
    var dict: [String: Any] = [
      "connected": connected,
      "usbAttached": usbAttached,
      "status": status,
      "deviceName": deviceName ?? NSNull(),
      "totalPhotosOnCard": total,
      "isCanonEos": false,
      "diagnosticInfo": diagnosticInfo,
    ]
    if let error, !error.isEmpty {
      dict["error"] = error
    }
    return dict
  }

  private static func pruneOldFiles(in dir: URL, maxKeep: Int) {
    guard let urls = try? FileManager.default.contentsOfDirectory(
      at: dir,
      includingPropertiesForKeys: [.isRegularFileKey, .contentModificationDateKey]
    ) else { return }

    let files = urls.filter { (try? $0.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true }
      .sorted { lhs, rhs in
        let d1 = (try? lhs.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
        let d2 = (try? rhs.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
        return d1 > d2
      }
    if files.count > maxKeep {
      for extra in files.dropFirst(maxKeep) {
        try? FileManager.default.removeItem(at: extra)
      }
    }
  }

  private static func topViewController() -> UIViewController? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let keyWindow = scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first
    var top = keyWindow?.rootViewController
    while let presented = top?.presentedViewController {
      top = presented
    }
    return top
  }

  private static func keyWindowBottomInset() -> CGFloat {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let keyWindow = scenes.flatMap { $0.windows }.first(where: { $0.isKeyWindow }) ?? scenes.first?.windows.first
    return keyWindow?.safeAreaInsets.bottom ?? 0
  }
}
