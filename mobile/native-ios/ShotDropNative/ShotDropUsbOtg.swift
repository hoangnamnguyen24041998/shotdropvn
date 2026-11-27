import Foundation
import ImageCaptureCore
import ImageIO
import React
import UIKit
import UniformTypeIdentifiers

// MARK: - iOS Canon EOS PTP Session over ImageCaptureCore

private final class IosCanonPtpSession {
  struct ObjectRecord {
    let handle: UInt32
    let format: UInt16
    let size: Int64
    let filename: String
    let needsTransferComplete: Bool
  }

  struct TransactionResult {
    let responseCode: UInt16
    let data: Data
    let ok: Bool
  }

  // Standard PTP Operation Codes
  private static let ocGetDeviceInfo: UInt16 = 0x1001
  private static let ocGetStorageIds: UInt16 = 0x1004
  private static let ocGetObjectHandles: UInt16 = 0x1007
  private static let ocGetObjectInfo: UInt16 = 0x1008
  private static let ocGetObject: UInt16 = 0x1009
  private static let ocGetThumb: UInt16 = 0x100A

  // Standard PTP Response Codes
  static let rcOk: UInt16 = 0x2001
  private static let rcGeneralError: UInt16 = 0x2002
  private static let rcDeviceBusy: UInt16 = 0x2019
  private static let rcCanonNotReady: UInt16 = 0xA102

  // Standard PTP Object Formats
  static let formatExifJpeg: UInt16 = 0x3801
  static let formatJfif: UInt16 = 0x3808
  static let formatAssociation: UInt16 = 0x3001

  // Canon EOS Vendor Operation Codes (0x91xx)
  private static let ocCanonGetPartialObject: UInt16 = 0x9107
  private static let ocCanonSetDevicePropValueEx: UInt16 = 0x9110
  private static let ocCanonSetRemoteMode: UInt16 = 0x9114
  private static let ocCanonSetEventMode: UInt16 = 0x9115
  private static let ocCanonGetEvent: UInt16 = 0x9116
  private static let ocCanonTransferComplete: UInt16 = 0x9117
  private static let ocCanonCancelTransfer: UInt16 = 0x9118
  private static let ocCanonPcHddCapacity: UInt16 = 0x911A

  // Canon EOS Event Codes (0xC1xx)
  private static let ecCanonObjectAddedEx: UInt32 = 0xC181
  private static let ecCanonObjectInfoChangedEx: UInt32 = 0xC182
  private static let ecCanonRequestObjectTransfer: UInt32 = 0xC186
  private static let ecCanonPropValueChanged: UInt32 = 0xC189
  private static let ecCanonObjectAddedEx64: UInt32 = 0xC1A7
  private static let ecCanonRequestObjectTransfer64: UInt32 = 0xC1A9

  // Canon EOS Device Property & Capture Destination
  private static let dpcCanonCaptureDestination: UInt32 = 0xD11C
  private static let captureDestHd: UInt32 = 0x04

  weak var camera: ICCameraDevice?
  private(set) var modelName: String?
  private(set) var isCanonEos: Bool = false
  private(set) var isInitialized: Bool = false
  private(set) var hasMemoryCard: Bool = true
  private(set) var captureDestination: UInt32 = 0
  private(set) var ptpSupported: Bool = false

  private var supportedOperations = Set<UInt16>()
  private var useCompactHeader: Bool = true
  private var nextTransactionId: UInt32 = 1

  init(camera: ICCameraDevice) {
    self.camera = camera
  }

  func initialize() -> Bool {
    guard let camera, camera.hasOpenSession else { return false }
    guard camera.capabilities.contains(ICDeviceCapability.cameraDeviceCanAcceptPTPCommands.rawValue) else {
      ptpSupported = false
      return false
    }

    // Auto-negotiate PTP command header format on read-only GetDeviceInfo (0x1001):
    // Try Apple's compact PTP buffer ([UInt16 opCode, ...UInt32 params]) first,
    // then fall back to ISO 15740 12-byte USB bulk container if needed.
    useCompactHeader = true
    var devInfo = sendRawCommand(opCode: Self.ocGetDeviceInfo, params: [], outData: nil, timeout: 3.0)
    if !(devInfo.ok && devInfo.responseCode == Self.rcOk && devInfo.data.count >= 12) {
      useCompactHeader = false
      devInfo = sendRawCommand(opCode: Self.ocGetDeviceInfo, params: [], outData: nil, timeout: 3.0)
    }

    guard devInfo.ok && devInfo.responseCode == Self.rcOk && devInfo.data.count >= 12 else {
      ptpSupported = false
      return false
    }

    ptpSupported = true
    parseDeviceInfo(devInfo.data)

    let nameLower = (modelName ?? camera.name ?? "").lowercased()
    isCanonEos = supportedOperations.contains(Self.ocCanonGetEvent)
      || supportedOperations.contains(Self.ocCanonSetRemoteMode)
      || ((camera.usbVendorID == 0x04A9 || nameLower.contains("canon") || nameLower.contains("eos"))
        && supportedOperations.contains(Self.ocCanonGetPartialObject))

    if isCanonEos {
      ensureCanonRemoteInitialized()
    } else {
      let storages = getStorageIds()
      hasMemoryCard = !storages.isEmpty
    }

    isInitialized = true
    return true
  }

  func shutdown() {
    if isInitialized && isCanonEos && supportedOperations.contains(Self.ocCanonSetRemoteMode) {
      _ = sendRawCommand(opCode: Self.ocCanonSetRemoteMode, params: [0], outData: nil, timeout: 1.5)
    }
    isInitialized = false
  }

  private func ensureCanonRemoteInitialized() {
    if supportedOperations.contains(Self.ocCanonSetRemoteMode) {
      _ = executeWithBusyRetry(opCode: Self.ocCanonSetRemoteMode, params: [1], maxAttempts: 5)
    }
    if supportedOperations.contains(Self.ocCanonSetEventMode) {
      _ = executeWithBusyRetry(opCode: Self.ocCanonSetEventMode, params: [1], maxAttempts: 5)
    }
    if supportedOperations.contains(Self.ocCanonPcHddCapacity) {
      _ = executeWithBusyRetry(
        opCode: Self.ocCanonPcHddCapacity,
        params: [0x0FFF_FFFF, 0x0000_1000, 0x0000_0001],
        maxAttempts: 3
      )
    }

    // Drain initial event property dump
    _ = drainCanonEvents()

    // If camera has no memory card installed, route shots directly to Host/SDRAM
    _ = ensureHostCaptureWhenNoCard()
  }

  @discardableResult
  func ensureHostCaptureWhenNoCard() -> Bool {
    let storages = getStorageIds()
    hasMemoryCard = !storages.isEmpty
    if !hasMemoryCard && supportedOperations.contains(Self.ocCanonSetDevicePropValueEx) {
      let rc = setCanonPropertyUInt32(propCode: Self.dpcCanonCaptureDestination, value: Self.captureDestHd)
      if rc == Self.rcOk {
        captureDestination = Self.captureDestHd
      }
    }
    return hasMemoryCard
  }

  func drainCanonEvents() -> [ObjectRecord] {
    guard isCanonEos, supportedOperations.contains(Self.ocCanonGetEvent) else {
      return []
    }

    var collected: [ObjectRecord] = []
    for _ in 0..<6 {
      let res = sendRawCommand(opCode: Self.ocCanonGetEvent, params: [], outData: nil, timeout: 2.0)
      if !res.ok || res.responseCode != Self.rcOk || res.data.isEmpty {
        break
      }
      let beforeCount = collected.count
      let hasAnyRecord = parseCanonEventsBuffer(res.data, into: &collected)
      if !hasAnyRecord && collected.count == beforeCount {
        break
      }
      if res.data.count <= 16 {
        break
      }
    }
    return collected
  }

  func transferComplete(handle: UInt32) {
    guard isCanonEos, supportedOperations.contains(Self.ocCanonTransferComplete) else { return }
    _ = executeWithBusyRetry(opCode: Self.ocCanonTransferComplete, params: [handle], maxAttempts: 4)
  }

  /// Releases non-JPEG (e.g. CR2/CR3 RAW) SDRAM buffer objects so Canon never stalls without SD card.
  func releaseSkippedObject(handle: UInt32) {
    guard isCanonEos else { return }
    if supportedOperations.contains(Self.ocCanonCancelTransfer) {
      let rc = executeWithBusyRetry(opCode: Self.ocCanonCancelTransfer, params: [handle], maxAttempts: 3)
      if rc == Self.rcOk { return }
    }
    transferComplete(handle: handle)
  }

  func getStorageIds() -> [UInt32] {
    let res = sendRawCommand(opCode: Self.ocGetStorageIds, params: [], outData: nil, timeout: 3.0)
    guard res.ok, res.responseCode == Self.rcOk, res.data.count >= 4 else {
      hasMemoryCard = false
      return []
    }
    let count = Int(Self.readUInt32LE(res.data, at: 0))
    guard count > 0, count <= 64, res.data.count >= 4 + count * 4 else {
      hasMemoryCard = false
      return []
    }
    var ids: [UInt32] = []
    ids.reserveCapacity(count)
    for i in 0..<count {
      ids.append(Self.readUInt32LE(res.data, at: 4 + i * 4))
    }
    hasMemoryCard = !ids.isEmpty
    return ids
  }

  func getAllJpegHandles(
    knownJpegs: Set<UInt32>,
    ignoredNonJpegs: inout Set<UInt32>
  ) -> [UInt32] {
    var storages = getStorageIds()
    if storages.isEmpty {
      Thread.sleep(forTimeInterval: 0.2)
      storages = getStorageIds()
    }
    guard !storages.isEmpty else { return [] }

    var result: [UInt32] = []
    for storageId in storages {
      let jpegRes = sendRawCommand(
        opCode: Self.ocGetObjectHandles,
        params: [storageId, UInt32(Self.formatExifJpeg), 0],
        outData: nil,
        timeout: 5.0
      )
      if jpegRes.ok && jpegRes.responseCode == Self.rcOk && jpegRes.data.count >= 4 {
        let handles = Self.unpackUInt32Array(jpegRes.data)
        if !handles.isEmpty {
          result.append(contentsOf: handles)
          continue
        }
      }

      let allRes = sendRawCommand(
        opCode: Self.ocGetObjectHandles,
        params: [storageId, 0, 0],
        outData: nil,
        timeout: 6.0
      )
      if allRes.ok && allRes.responseCode == Self.rcOk && allRes.data.count >= 4 {
        let handles = Self.unpackUInt32Array(allRes.data)
        for h in handles {
          if knownJpegs.contains(h) {
            result.append(h)
            continue
          }
          if ignoredNonJpegs.contains(h) {
            continue
          }
          if let info = getObjectInfo(handle: h) {
            let lower = info.filename.lowercased()
            if info.format == Self.formatExifJpeg
              || info.format == Self.formatJfif
              || lower.hasSuffix(".jpg")
              || lower.hasSuffix(".jpeg")
            {
              result.append(h)
            } else {
              ignoredNonJpegs.insert(h)
            }
          }
        }
      }
    }
    return result
  }

  func getObjectInfo(handle: UInt32) -> (format: UInt16, size: Int64, filename: String)? {
    let res = sendRawCommand(opCode: Self.ocGetObjectInfo, params: [handle], outData: nil, timeout: 3.0)
    guard res.ok, res.responseCode == Self.rcOk, res.data.count >= 53 else { return nil }
    let format = Self.readUInt16LE(res.data, at: 4)
    let size = Int64(Self.readUInt32LE(res.data, at: 8))
    let (filename, _) = Self.readPtpString(res.data, at: 52)
    return (format, size, filename)
  }

  func getObjectThumb(handle: UInt32) -> Data? {
    let res = sendRawCommand(opCode: Self.ocGetThumb, params: [handle], outData: nil, timeout: 2.5)
    guard res.ok, res.responseCode == Self.rcOk, !res.data.isEmpty else { return nil }
    return res.data
  }

  func downloadObject(
    handle: UInt32,
    to destUrl: URL,
    expectedSize: Int64,
    needsTransferComplete: Bool
  ) -> Bool {
    let tmpUrl = destUrl.appendingPathExtension("part")
    try? FileManager.default.removeItem(at: tmpUrl)

    var ok = false
    if isCanonEos && expectedSize > 1_048_576 && supportedOperations.contains(Self.ocCanonGetPartialObject) {
      ok = downloadChunkedPartial(handle: handle, totalSize: expectedSize, to: tmpUrl)
    }

    if !ok {
      let res = sendRawCommand(opCode: Self.ocGetObject, params: [handle], outData: nil, timeout: 15.0)
      if res.ok && res.responseCode == Self.rcOk && !res.data.isEmpty {
        do {
          try res.data.write(to: tmpUrl, options: .atomic)
          ok = true
        } catch {
          ok = false
        }
      }
    }

    if needsTransferComplete {
      transferComplete(handle: handle)
    }

    if ok,
       let attrs = try? FileManager.default.attributesOfItem(atPath: tmpUrl.path),
       let fileSize = attrs[.size] as? Int64,
       fileSize > 0
    {
      try? FileManager.default.removeItem(at: destUrl)
      do {
        try FileManager.default.moveItem(at: tmpUrl, to: destUrl)
        return true
      } catch {
        try? FileManager.default.removeItem(at: tmpUrl)
        return false
      }
    }

    try? FileManager.default.removeItem(at: tmpUrl)
    return false
  }

  func isJpegObject(_ obj: ObjectRecord) -> Bool {
    let lower = obj.filename.lowercased()
    return obj.format == Self.formatExifJpeg
      || obj.format == Self.formatJfif
      || lower.hasSuffix(".jpg")
      || lower.hasSuffix(".jpeg")
  }

  // MARK: - Low-level PTP transport via ICCameraDevice.requestSendPTPCommand

  private func downloadChunkedPartial(handle: UInt32, totalSize: Int64, to destUrl: URL) -> Bool {
    let chunkLimit: Int64 = 1_048_576
    var offset: Int64 = 0
    FileManager.default.createFile(atPath: destUrl.path, contents: nil)
    guard let fh = try? FileHandle(forWritingTo: destUrl) else { return false }
    defer { try? fh.close() }

    while offset < totalSize {
      let toRead = UInt32(min(chunkLimit, totalSize - offset))
      let res = sendRawCommand(
        opCode: Self.ocCanonGetPartialObject,
        params: [handle, UInt32(offset), toRead],
        outData: nil,
        timeout: 8.0
      )
      guard res.ok, res.responseCode == Self.rcOk, !res.data.isEmpty else {
        return false
      }
      fh.write(res.data)
      offset += Int64(res.data.count)
    }
    return true
  }

  private func setCanonPropertyUInt32(propCode: UInt32, value: UInt32) -> UInt16 {
    var payload = Data(capacity: 12)
    Self.appendUInt32LE(&payload, 12)
    Self.appendUInt32LE(&payload, propCode)
    Self.appendUInt32LE(&payload, value)

    for _ in 0..<5 {
      let res = sendRawCommand(
        opCode: Self.ocCanonSetDevicePropValueEx,
        params: [],
        outData: payload,
        timeout: 3.0
      )
      if res.ok && res.responseCode != Self.rcDeviceBusy && res.responseCode != Self.rcCanonNotReady {
        return res.responseCode
      }
      Thread.sleep(forTimeInterval: 0.1)
    }
    return Self.rcDeviceBusy
  }

  private func executeWithBusyRetry(opCode: UInt16, params: [UInt32], maxAttempts: Int) -> UInt16 {
    for _ in 0..<maxAttempts {
      let res = sendRawCommand(opCode: opCode, params: params, outData: nil, timeout: 3.0)
      if res.ok && res.responseCode != Self.rcDeviceBusy && res.responseCode != Self.rcCanonNotReady {
        return res.responseCode
      }
      Thread.sleep(forTimeInterval: 0.11)
    }
    return Self.rcDeviceBusy
  }

  private func buildCommandBuffer(opCode: UInt16, params: [UInt32]) -> Data {
    var buf = Data()
    if useCompactHeader {
      // Apple ImageCaptureCore compact PTP command buffer: [UInt16 opCode, ...UInt32 params]
      Self.appendUInt16LE(&buf, opCode)
      for p in params {
        Self.appendUInt32LE(&buf, p)
      }
    } else {
      // Standard ISO 15740 USB PTP Command Container (12-byte header + params)
      let totalLen = UInt32(12 + params.count * 4)
      let txId = nextTransactionId
      nextTransactionId &+= 1
      Self.appendUInt32LE(&buf, totalLen)
      Self.appendUInt16LE(&buf, 1) // Container Type = Command
      Self.appendUInt16LE(&buf, opCode)
      Self.appendUInt32LE(&buf, txId)
      for p in params {
        Self.appendUInt32LE(&buf, p)
      }
    }
    return buf
  }

  private func parseResponseCode(from ptpResponse: Data) -> UInt16 {
    if ptpResponse.count >= 12 && Self.readUInt16LE(ptpResponse, at: 4) == 3 {
      return Self.readUInt16LE(ptpResponse, at: 6)
    }
    if ptpResponse.count >= 2 {
      return Self.readUInt16LE(ptpResponse, at: 0)
    }
    return Self.rcGeneralError
  }

  private func sendRawCommand(
    opCode: UInt16,
    params: [UInt32],
    outData: Data?,
    timeout: TimeInterval
  ) -> TransactionResult {
    guard let camera, camera.hasOpenSession else {
      return TransactionResult(responseCode: Self.rcGeneralError, data: Data(), ok: false)
    }

    let cmd = buildCommandBuffer(opCode: opCode, params: params)
    let sem = DispatchSemaphore(value: 0)
    var outResponseCode: UInt16 = Self.rcGeneralError
    var outPayload = Data()
    var didSucceed = false

    camera.requestSendPTPCommand(cmd, outData: outData) { responseData, ptpResponseData, error in
      if error == nil {
        let rcFromPtp = self.parseResponseCode(from: ptpResponseData)
        let rcFromResp = self.parseResponseCode(from: responseData)
        // ImageCaptureCore block API passes (responseData = data-phase, ptpResponseData = PTP response block),
        // but we also guard against empty/inverted parameter orders across iOS revisions.
        if !ptpResponseData.isEmpty && (rcFromPtp == Self.rcOk || (rcFromPtp & 0xF000) == 0x2000 || (rcFromPtp & 0xF000) == 0xA000) {
          outPayload = responseData
          outResponseCode = rcFromPtp
          didSucceed = true
        } else if !responseData.isEmpty && ptpResponseData.count > responseData.count &&
                    (rcFromResp == Self.rcOk || (rcFromResp & 0xF000) == 0x2000 || (rcFromResp & 0xF000) == 0xA000) {
          outPayload = ptpResponseData
          outResponseCode = rcFromResp
          didSucceed = true
        } else if !ptpResponseData.isEmpty {
          outPayload = responseData
          outResponseCode = rcFromPtp
          didSucceed = true
        } else if !responseData.isEmpty {
          outPayload = Data()
          outResponseCode = rcFromResp
          didSucceed = true
        }
      }
      sem.signal()
    }

    if sem.wait(timeout: .now() + timeout) == .timedOut {
      return TransactionResult(responseCode: Self.rcGeneralError, data: Data(), ok: false)
    }

    return TransactionResult(responseCode: outResponseCode, data: outPayload, ok: didSucceed)
  }

  // MARK: - Binary Parsers

  private func parseDeviceInfo(_ data: Data) {
    var pos = 0
    guard data.count >= 10 else { return }
    pos += 2 // StandardVersion
    pos += 4 // VendorExtensionID
    pos += 2 // VendorExtensionVersion
    pos = Self.readPtpString(data, at: pos).nextOffset // VendorExtensionDesc
    pos += 2 // FunctionalMode

    guard pos + 4 <= data.count else { return }
    let opCount = min(Int(Self.readUInt32LE(data, at: pos)), 512)
    pos += 4
    supportedOperations.removeAll()
    for _ in 0..<opCount {
      guard pos + 2 <= data.count else { return }
      supportedOperations.insert(Self.readUInt16LE(data, at: pos))
      pos += 2
    }

    // Skip EventsSupported, DevicePropertiesSupported, CaptureFormats, ImageFormats
    for _ in 0..<4 {
      guard pos + 4 <= data.count else { return }
      let cnt = min(max(Int(Self.readUInt32LE(data, at: pos)), 0), 512)
      pos += 4 + cnt * 2
    }

    let afterMfg = Self.readPtpString(data, at: pos).nextOffset
    let (model, _) = Self.readPtpString(data, at: afterMfg)
    let trimmed = model.trimmingCharacters(in: .whitespacesAndNewlines)
    if !trimmed.isEmpty {
      modelName = trimmed
    }
  }

  private func parseCanonEventsBuffer(_ data: Data, into output: inout [ObjectRecord]) -> Bool {
    var offset = 0
    var sawValidRecord = false

    while offset + 8 <= data.count {
      let size = Int(Self.readUInt32LE(data, at: offset))
      let code = Self.readUInt32LE(data, at: offset + 4)

      if size == 8 && code == 0 { break }
      if size < 8 || offset + size > data.count { break }

      sawValidRecord = true
      switch code {
      case Self.ecCanonObjectAddedEx, Self.ecCanonObjectInfoChangedEx:
        if size >= 0x29 {
          let handle = Self.readUInt32LE(data, at: offset + 0x08)
          let format = Self.readUInt16LE(data, at: offset + 0x10)
          let objSize = Int64(Self.readUInt32LE(data, at: offset + 0x1C))
          let rawName = Self.readCString(data, start: offset + 0x28, limit: offset + size)
          let filename = rawName.isEmpty ? "CANON_\(handle).JPG" : rawName
          if code == Self.ecCanonObjectAddedEx && format != Self.formatAssociation {
            output.append(ObjectRecord(
              handle: handle,
              format: format,
              size: objSize,
              filename: filename,
              needsTransferComplete: false
            ))
          }
        }

      case Self.ecCanonObjectAddedEx64:
        if size >= 0x2D {
          let handle = Self.readUInt32LE(data, at: offset + 0x08)
          let format = Self.readUInt16LE(data, at: offset + 0x10)
          let objSize = Int64(Self.readUInt32LE(data, at: offset + 0x1C))
          let rawName = Self.readCString(data, start: offset + 0x2C, limit: offset + size)
          let filename = rawName.isEmpty ? "CANON_\(handle).JPG" : rawName
          if format != Self.formatAssociation {
            output.append(ObjectRecord(
              handle: handle,
              format: format,
              size: objSize,
              filename: filename,
              needsTransferComplete: false
            ))
          }
        }

      case Self.ecCanonRequestObjectTransfer, Self.ecCanonRequestObjectTransfer64:
        if size >= 0x1D {
          let handle = Self.readUInt32LE(data, at: offset + 0x08)
          let format = Self.readUInt16LE(data, at: offset + 0x0C)
          let objSize = Int64(Self.readUInt32LE(data, at: offset + 0x14))
          let rawName = Self.readCString(data, start: offset + 0x1C, limit: offset + size)
          let filename = rawName.isEmpty ? "CANON_\(handle).JPG" : rawName
          output.append(ObjectRecord(
            handle: handle,
            format: format,
            size: objSize,
            filename: filename,
            needsTransferComplete: true
          ))
        }

      case Self.ecCanonPropValueChanged:
        if size >= 14 {
          let dpc = Self.readUInt32LE(data, at: offset + 0x08)
          let val = size >= 16
            ? Self.readUInt32LE(data, at: offset + 0x0C)
            : UInt32(Self.readUInt16LE(data, at: offset + 0x0C))
          if dpc == Self.dpcCanonCaptureDestination {
            captureDestination = val
          }
        }

      default:
        break
      }

      offset += size
    }

    return sawValidRecord
  }

  private static func unpackUInt32Array(_ data: Data) -> [UInt32] {
    guard data.count >= 4 else { return [] }
    let count = Int(readUInt32LE(data, at: 0))
    guard count > 0, data.count >= 4 + count * 4 else { return [] }
    var arr: [UInt32] = []
    arr.reserveCapacity(count)
    for i in 0..<count {
      arr.append(readUInt32LE(data, at: 4 + i * 4))
    }
    return arr
  }

  private static func appendUInt16LE(_ data: inout Data, _ val: UInt16) {
    var le = val.littleEndian
    withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
  }

  private static func appendUInt32LE(_ data: inout Data, _ val: UInt32) {
    var le = val.littleEndian
    withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
  }

  private static func readUInt16LE(_ data: Data, at offset: Int) -> UInt16 {
    guard offset >= 0, offset + 2 <= data.count else { return 0 }
    return UInt16(data[offset]) | (UInt16(data[offset + 1]) << 8)
  }

  private static func readUInt32LE(_ data: Data, at offset: Int) -> UInt32 {
    guard offset >= 0, offset + 4 <= data.count else { return 0 }
    return UInt32(data[offset])
      | (UInt32(data[offset + 1]) << 8)
      | (UInt32(data[offset + 2]) << 16)
      | (UInt32(data[offset + 3]) << 24)
  }

  private static func readPtpString(_ data: Data, at offset: Int) -> (text: String, nextOffset: Int) {
    guard offset < data.count else { return ("", offset) }
    let numChars = Int(data[offset])
    let pos = offset + 1
    if numChars == 0 { return ("", pos) }
    let availBytes = max(0, data.count - pos)
    let charCount = min(numChars, availBytes / 2)
    var units: [UInt16] = []
    units.reserveCapacity(charCount)
    for i in 0..<charCount {
      let ch = readUInt16LE(data, at: pos + i * 2)
      if ch == 0 { break }
      units.append(ch)
    }
    return (String(utf16CodeUnits: units, count: units.count), pos + numChars * 2)
  }

  private static func readCString(_ data: Data, start: Int, limit: Int) -> String {
    guard start < limit, limit <= data.count else { return "" }
    var end = start
    while end < limit && data[end] != 0 {
      end += 1
    }
    guard end > start else { return "" }
    return (String(data: data.subdata(in: start..<end), encoding: .utf8) ?? "")
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }
}

// MARK: - Download Delegate Helper for Standard ICCameraFile

private final class IosCameraDownloadProxy: NSObject, ICCameraDeviceDownloadDelegate {
  private let onDone: (Error?, URL?) -> Void

  init(onDone: @escaping (Error?, URL?) -> Void) {
    self.onDone = onDone
  }

  func didDownloadFile(_ file: ICCameraFile, error: Error?, options: [String: Any], contextInfo: UnsafeMutableRawPointer?) {
    let savedName = options[ICDownloadOption.savedFilename.rawValue] as? String
    let dirUrl = options[ICDownloadOption.downloadsDirectoryURL.rawValue] as? URL
    let fileUrl = (dirUrl != nil && savedName != nil) ? dirUrl!.appendingPathComponent(savedName!) : nil
    onDone(error, fileUrl)
  }
}

// MARK: - ShotDropUsbOtg React Native Module

@objc(ShotDropUsbOtg)
class ShotDropUsbOtg: RCTEventEmitter, UIDocumentPickerDelegate, ICDeviceBrowserDelegate, ICCameraDeviceDelegate {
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

  // ImageCaptureCore USB PTP Camera state
  private var deviceBrowser: ICDeviceBrowser?
  private var attachedCameras: [ICCameraDevice] = []
  private var activeCamera: ICCameraDevice?
  private var activePtpSession: IosCanonPtpSession?
  private var activeCameraId: String?
  private var isPtpBaselineInitialized = false
  private var knownPtpHandles = Set<UInt32>()
  private var ignoredNonJpegPtpHandles = Set<UInt32>()
  private var lastKnownPtpCardCount: Int = 0
  private var lastPtpFullScanAt: TimeInterval = 0

  // Non-Canon standard ICCameraFile tracking
  private var knownIcMediaIds = Set<Int>()
  private var icMediaLookup: [Int: ICCameraFile] = [:]

  // Files / SD Card Reader fallback state
  private var selectedFolderUrl: URL?
  private var isSecurityScopedActive = false
  private var isFolderBaselineInitialized = false
  private var knownFolderHandles = Set<Int>()
  private var folderHandleLookup: [Int: ScannedFileItem] = [:]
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

  override init() {
    super.init()
    startDeviceBrowserOnMain()
  }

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
    startDeviceBrowserOnMain()
  }

  override func stopObserving() {
    lock.lock()
    hasListeners = false
    lock.unlock()
  }

  deinit {
    releaseSecurityScope()
    let browser = deviceBrowser
    let session = activePtpSession
    session?.shutdown()
    DispatchQueue.main.async {
      browser?.stop()
    }
  }

  private func startDeviceBrowserOnMain() {
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      if self.deviceBrowser == nil {
        let browser = ICDeviceBrowser()
        browser.delegate = self
        if #available(iOS 15.2, *) {
          let rawMask = ICDeviceTypeMask.camera.rawValue | ICDeviceLocationTypeMask.local.rawValue
          if let mask = ICDeviceTypeMask(rawValue: rawMask) {
            browser.browsedDeviceTypeMask = mask
          }
        }
        self.deviceBrowser = browser
      }
      if self.deviceBrowser?.isBrowsing == false {
        self.deviceBrowser?.start()
      }
    }
  }

  // MARK: - ICDeviceBrowserDelegate

  func deviceBrowser(_ browser: ICDeviceBrowser, didAdd device: ICDevice, moreComing: Bool) {
    guard let camera = device as? ICCameraDevice else { return }
    camera.delegate = self
    lock.lock()
    if !attachedCameras.contains(where: { $0 === camera }) {
      attachedCameras.append(camera)
    }
    lock.unlock()
    emitUsbChanged()
  }

  func deviceBrowser(_ browser: ICDeviceBrowser, didRemove device: ICDevice, moreGoing: Bool) {
    guard let camera = device as? ICCameraDevice else { return }
    var shouldReset = false
    lock.lock()
    attachedCameras.removeAll(where: { $0 === camera })
    if activeCamera === camera {
      shouldReset = true
    }
    lock.unlock()

    if shouldReset {
      workQueue.async { [weak self] in
        self?.resetPtpState()
        self?.emitUsbChanged()
      }
    } else {
      emitUsbChanged()
    }
  }

  // MARK: - ICCameraDeviceDelegate & ICDeviceDelegate

  func didRemove(_ device: ICDevice) {
    if let camera = device as? ICCameraDevice {
      var shouldReset = false
      lock.lock()
      attachedCameras.removeAll(where: { $0 === camera })
      if activeCamera === camera {
        shouldReset = true
      }
      lock.unlock()
      if shouldReset {
        workQueue.async { [weak self] in
          self?.resetPtpState()
          self?.emitUsbChanged()
        }
      }
    }
  }

  func device(_ device: ICDevice, didOpenSessionWithError error: Error?) {
    emitUsbChanged()
  }

  func device(_ device: ICDevice, didCloseSessionWithError error: Error?) {
    workQueue.async { [weak self] in
      if self?.activeCamera === device {
        self?.resetPtpState()
      }
      self?.emitUsbChanged()
    }
  }

  func cameraDevice(_ camera: ICCameraDevice, didAdd items: [ICCameraItem]) {
    emitUsbChanged()
  }

  func cameraDevice(_ camera: ICCameraDevice, didRemove items: [ICCameraItem]) {
    emitUsbChanged()
  }

  func cameraDevice(_ camera: ICCameraDevice, didReceiveThumbnail thumbnail: CGImage?, for item: ICCameraItem, error: Error?) {}

  func cameraDevice(_ camera: ICCameraDevice, didReceiveMetadata metadata: [AnyHashable: Any]?, for item: ICCameraItem, error: Error?) {}

  func cameraDevice(_ camera: ICCameraDevice, didRenameItems items: [ICCameraItem]) {}

  func cameraDeviceDidChangeCapability(_ camera: ICCameraDevice) {
    emitUsbChanged()
  }

  func cameraDevice(_ camera: ICCameraDevice, didReceivePTPEvent eventData: Data) {
    // Immediate wakeup hint to JS when camera emits a PTP event
    emitUsbChanged()
  }

  func deviceDidBecomeReady(withCompleteContentCatalog device: ICCameraDevice) {
    emitUsbChanged()
  }

  func cameraDeviceDidRemoveAccessRestriction(_ device: ICDevice) {
    emitUsbChanged()
  }

  func cameraDeviceDidEnableAccessRestriction(_ device: ICDevice) {
    emitUsbChanged()
  }

  // MARK: - React Native Bridge Methods

  @objc(scanAndConnectCamera:rejecter:)
  func scanAndConnectCamera(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    startDeviceBrowserOnMain()
    workQueue.async { [weak self] in
      guard let self else {
        resolve(Self.makeStatus(connected: false, usbAttached: false, status: "NO_USB_DEVICE", deviceName: nil, total: 0))
        return
      }
      let result = self.performSyncInternal(manualRequest: true, fetchRecentCount: -1)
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
    if manualRequest {
      startDeviceBrowserOnMain()
    }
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
        resolve(["totalCount": 0, "photos": [], "error": "OTG module không khả dụng"])
        return
      }

      let limit = maxItems.intValue

      // Priority 1: Live USB PTP Camera
      if let camera = self.currentAttachedCamera() {
        if let session = self.ensurePtpSession(for: camera), session.ptpSupported {
          if session.isCanonEos && !session.hasMemoryCard {
            resolve([
              "totalCount": 0,
              "photos": [],
              "error": "Máy ảnh không gắn thẻ nhớ (đang đồng bộ trực tiếp từ RAM khi chụp).",
            ])
            return
          }
          var ignored = self.ignoredNonJpegPtpHandles
          let handles = session.getAllJpegHandles(knownJpegs: self.knownPtpHandles, ignoredNonJpegs: &ignored)
          self.ignoredNonJpegPtpHandles = ignored
          let total = handles.count
          let sorted = handles.sorted()
          let slice = limit > 0 ? Array(sorted.suffix(limit).reversed()) : Array(sorted.reversed())
          var photos: [[String: Any]] = []
          photos.reserveCapacity(slice.count)
          for h in slice {
            let info = session.getObjectInfo(handle: h)
            let name = Self.sanitizeJpegName(info?.filename, handle: Int(h))
            let size = info?.size ?? 0
            let thumbPath = self.otgThumbDir.appendingPathComponent("thumb_\(h).jpg")
            let thumbUri: Any = FileManager.default.fileExists(atPath: thumbPath.path) ? thumbPath.absoluteString : NSNull()
            photos.append([
              "handle": Int(h),
              "filename": name,
              "size": Double(size),
              "cameraKey": Self.buildCameraKey(filename: name, size: size, handle: Int(h)),
              "thumbUri": thumbUri,
            ])
          }
          resolve(["totalCount": total, "photos": photos])
          return
        }

        // Standard ImageCaptureCore camera files (non-Canon)
        let files = self.listIcCameraJpegs(camera: camera)
        let total = files.count
        let slice = limit > 0 ? Array(files.suffix(limit).reversed()) : Array(files.reversed())
        var photos: [[String: Any]] = []
        photos.reserveCapacity(slice.count)
        for file in slice {
          let h = Self.stableHandle(for: file.name ?? UUID().uuidString)
          self.icMediaLookup[h] = file
          let name = Self.sanitizeJpegName(file.name, handle: h)
          let size = Int64(file.fileSize)
          let thumbPath = self.otgThumbDir.appendingPathComponent("thumb_\(h).jpg")
          let thumbUri: Any = FileManager.default.fileExists(atPath: thumbPath.path) ? thumbPath.absoluteString : NSNull()
          photos.append([
            "handle": h,
            "filename": name,
            "size": Double(size),
            "cameraKey": Self.buildCameraKey(filename: name, size: size, handle: h),
            "thumbUri": thumbUri,
          ])
        }
        resolve(["totalCount": total, "photos": photos])
        return
      }

      // Priority 2: Selected OTG Folder / Card Reader
      self.lock.lock()
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      guard let folderUrl else {
        resolve([
          "totalCount": 0,
          "photos": [],
          "error": "Chưa kết nối máy ảnh USB OTG hoặc chọn thư mục thẻ nhớ.",
        ])
        return
      }

      let scanned = self.scanJpegs(in: folderUrl)
      let total = scanned.count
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

      // Priority 1: Live USB PTP thumbnail
      if let session = self.activePtpSession, session.ptpSupported, h > 0 {
        if let thumbData = session.getObjectThumb(handle: UInt32(h)), !thumbData.isEmpty {
          do {
            try thumbData.write(to: dest, options: .atomic)
            Self.pruneOldFiles(in: self.otgThumbDir, maxKeep: Self.maxCachedThumbFiles)
            resolve(["uri": dest.absoluteString])
            return
          } catch {}
        }
      }

      // Priority 2: Folder / Card Reader thumbnail
      self.lock.lock()
      var item = self.folderHandleLookup[h]
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      if item == nil, let folderUrl {
        _ = self.scanJpegs(in: folderUrl)
        self.lock.lock()
        item = self.folderHandleLookup[h]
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

      // Priority 1: Live USB PTP Camera
      if let camera = self.currentAttachedCamera() {
        if let session = self.ensurePtpSession(for: camera), session.ptpSupported {
          var imported: [[String: Any]] = []
          for h in intHandles where h > 0 {
            let u32 = UInt32(h)
            if let dict = self.importPtpHandle(session: session, handle: u32) {
              self.knownPtpHandles.insert(u32)
              imported.append(dict)
            }
          }
          resolve(["photos": imported])
          return
        }

        // Standard ICCameraFile download
        var imported: [[String: Any]] = []
        for h in intHandles {
          if let file = self.icMediaLookup[h], let dict = self.downloadIcCameraFile(camera: camera, file: file, handle: h) {
            self.knownIcMediaIds.insert(h)
            imported.append(dict)
          }
        }
        resolve(["photos": imported])
        return
      }

      // Priority 2: Folder / Card Reader
      self.lock.lock()
      let folderUrl = self.selectedFolderUrl
      self.lock.unlock()

      if let folderUrl {
        _ = self.scanJpegs(in: folderUrl)
      }

      var imported: [[String: Any]] = []
      for h in intHandles {
        self.lock.lock()
        let item = self.folderHandleLookup[h]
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

  @objc(createThumbnailBase64:maxEdgePx:quality:resolver:rejecter:)
  func createThumbnailBase64(
    _ uriString: String,
    maxEdgePx: NSNumber,
    quality: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let maxEdge = max(120, min(1600, maxEdgePx.intValue))
    let q = max(0.3, min(0.95, quality.doubleValue))

    DispatchQueue.global(qos: .userInitiated).async {
      let fileUrl: URL
      if uriString.hasPrefix("file://"), let parsed = URL(string: uriString) {
        fileUrl = parsed
      } else {
        fileUrl = URL(fileURLWithPath: uriString)
      }

      guard FileManager.default.fileExists(atPath: fileUrl.path) else {
        resolve(NSNull())
        return
      }

      let srcOpts: [CFString: Any] = [kCGImageSourceShouldCache: false]
      guard let source = CGImageSourceCreateWithURL(fileUrl as CFURL, srcOpts as CFDictionary) else {
        resolve(NSNull())
        return
      }

      let thumbOpts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: maxEdge,
        kCGImageSourceCreateThumbnailWithTransform: true,
      ]
      guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOpts as CFDictionary),
            let jpegData = UIImage(cgImage: cgImage).jpegData(compressionQuality: CGFloat(q)),
            !jpegData.isEmpty else {
        resolve(NSNull())
        return
      }

      resolve(jpegData.base64EncodedString())
    }
  }

  @objc(startBackgroundSyncService:subtitle:resolver:rejecter:)
  func startBackgroundSyncService(
    _ title: String,
    subtitle: String,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    // On iOS, background execution is managed by system scenes & Live Activity; resolve cleanly
    resolve(true)
  }

  @objc(stopBackgroundSyncService:rejecter:)
  func stopBackgroundSyncService(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    resolve(true)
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
      self.isFolderBaselineInitialized = false
      self.knownFolderHandles.removeAll()
      self.lock.unlock()

      let scanned = self.scanJpegs(in: picked)
      self.lock.lock()
      self.isFolderBaselineInitialized = true
      for item in scanned {
        self.knownFolderHandles.insert(item.handle)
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

  // MARK: - Unified Sync Core (Priority 1: USB PTP Camera, Priority 2: Files/Card Reader)

  private func performSyncInternal(manualRequest: Bool, fetchRecentCount: Int) -> [String: Any] {
    // Request iOS 14+ ImageCaptureCore authorization when scanning manually or when a camera is attached
    if let authBlockStatus = ensureImageCaptureAuthorization(manualRequest: manualRequest) {
      return [
        "status": authBlockStatus,
        "newPhotos": [],
      ]
    }

    if let camera = currentAttachedCamera() {
      return syncPtpCamera(camera: camera, manualRequest: manualRequest, fetchRecentCount: fetchRecentCount)
    }

    // No USB camera attached -> reset PTP state and check folder/card-reader fallback
    if activeCamera != nil {
      resetPtpState()
    }

    lock.lock()
    let folderUrl = selectedFolderUrl
    lock.unlock()

    guard let folderUrl else {
      let status = Self.makeStatus(
        connected: false,
        usbAttached: false,
        status: "NO_USB_DEVICE",
        deviceName: nil,
        total: 0,
        diagnosticInfo: "iOS ImageCaptureCore PTP sẵn sàng • Cắm máy ảnh Canon qua cáp USB-C / Lightning Camera Adapter hoặc dùng đầu đọc thẻ.",
        error: manualRequest
          ? "Chưa thấy máy ảnh USB trên iPhone/iPad. Hãy cắm máy ảnh Canon (tắt Wi-Fi trên máy) bằng cáp USB-C / Lightning Camera Adapter rồi bấm Quét lại, hoặc bấm \"Chọn thư mục OTG\" nếu dùng đầu đọc thẻ."
          : nil
      )
      return [
        "status": status,
        "newPhotos": [],
      ]
    }

    return syncFolderFallback(folderUrl: folderUrl, fetchRecentCount: fetchRecentCount)
  }

  private func ensureImageCaptureAuthorization(manualRequest: Bool) -> [String: Any]? {
    guard #available(iOS 14.0, *) else { return nil }
    var browserRef: ICDeviceBrowser?
    DispatchQueue.main.sync {
      browserRef = self.deviceBrowser
    }
    guard let browser = browserRef else { return nil }

    let hasCamera = currentAttachedCamera() != nil
    let contentsStatus = browser.contentsAuthorizationStatus
    let controlStatus = browser.controlAuthorizationStatus

    if contentsStatus == .denied || contentsStatus == .restricted ||
        controlStatus == .denied || controlStatus == .restricted {
      if hasCamera || manualRequest {
        return Self.makeStatus(
          connected: false,
          usbAttached: hasCamera,
          status: "PERMISSION_DENIED",
          deviceName: currentAttachedCamera()?.name ?? "Máy ảnh USB",
          total: 0,
          diagnosticInfo: "ImageCaptureCore permission denied",
          error: "iOS đang chặn quyền kết nối thiết bị ngoại vi/máy ảnh. Vào Cài đặt → ShotDropVN để cấp quyền rồi thử lại."
        )
      }
      return nil
    }

    if (hasCamera || manualRequest) && (contentsStatus == .notDetermined || controlStatus == .notDetermined) {
      let sem = DispatchSemaphore(value: 0)
      var finalAuthorized = true
      if contentsStatus == .notDetermined {
        browser.requestContentsAuthorization { status in
          if status != .authorized { finalAuthorized = false }
          sem.signal()
        }
        _ = sem.wait(timeout: .now() + 10.0)
      }
      if controlStatus == .notDetermined {
        browser.requestControlAuthorization { status in
          if status != .authorized { finalAuthorized = false }
          sem.signal()
        }
        _ = sem.wait(timeout: .now() + 10.0)
      }
      if !finalAuthorized && hasCamera {
        return Self.makeStatus(
          connected: false,
          usbAttached: true,
          status: "REQUESTING_PERMISSION",
          deviceName: currentAttachedCamera()?.name ?? "Máy ảnh USB",
          total: 0,
          diagnosticInfo: "Requesting ImageCaptureCore authorization",
          error: "Hãy bấm Cho phép trên hộp thoại iOS để kết nối máy ảnh USB."
        )
      }
    }

    return nil
  }

  private func currentAttachedCamera() -> ICCameraDevice? {
    lock.lock()
    defer { lock.unlock() }
    if let active = activeCamera, attachedCameras.contains(where: { $0 === active }) {
      return active
    }
    // Prefer Canon or PTP-capable USB camera first
    if let ptpCam = attachedCameras.first(where: {
      $0.capabilities.contains(ICDeviceCapability.cameraDeviceCanAcceptPTPCommands.rawValue) || $0.usbVendorID == 0x04A9
    }) {
      return ptpCam
    }
    return attachedCameras.first
  }

  private func openSessionIfNeeded(camera: ICCameraDevice) -> Bool {
    if camera.hasOpenSession { return true }
    let sem = DispatchSemaphore(value: 0)
    var openErr: Error?
    camera.requestOpenSession(options: nil) { err in
      openErr = err
      sem.signal()
    }
    let waited = sem.wait(timeout: .now() + 5.0)
    return waited == .success && openErr == nil && camera.hasOpenSession
  }

  private func ensurePtpSession(for camera: ICCameraDevice) -> IosCanonPtpSession? {
    let camId = camera.uuidString ?? "\(camera.usbVendorID):\(camera.usbProductID):\(camera.usbLocationID)"
    if activeCamera === camera, let existing = activePtpSession, existing.isInitialized, camera.hasOpenSession {
      return existing
    }

    if activeCamera !== camera {
      resetPtpState()
    }

    guard openSessionIfNeeded(camera: camera) else { return nil }

    let session = IosCanonPtpSession(camera: camera)
    let ok = session.initialize()
    activeCamera = camera
    activeCameraId = camId
    activePtpSession = ok ? session : nil
    return activePtpSession
  }

  private func syncPtpCamera(camera: ICCameraDevice, manualRequest: Bool, fetchRecentCount: Int) -> [String: Any] {
    let camId = camera.uuidString ?? "\(camera.usbVendorID):\(camera.usbProductID):\(camera.usbLocationID)"
    let friendlyName = camera.name?.isEmpty == false ? camera.name! : "Máy ảnh USB"

    guard openSessionIfNeeded(camera: camera) else {
      return [
        "status": Self.makeStatus(
          connected: false,
          usbAttached: true,
          status: "OPEN_FAILED",
          deviceName: friendlyName,
          total: 0,
          diagnosticInfo: "ImageCaptureCore openSession failed",
          error: "Không thể mở phiên USB tới \(friendlyName). Hãy tắt Wi-Fi trên máy ảnh rồi cắm lại cáp."
        ),
        "newPhotos": [],
      ]
    }

    // Path A: Raw PTP Session (Canon EOS with full SDRAM no-card support & standard PTP)
    if let session = ensurePtpSession(for: camera), session.ptpSupported {
      var importedItems: [[String: Any]] = []
      var totalJpegs = lastKnownPtpCardCount
      let now = Date().timeIntervalSince1970

      let isNewSession = (activeCameraId != camId) || !isPtpBaselineInitialized
      if isNewSession {
        var ignored = ignoredNonJpegPtpHandles
        let allHandles = session.getAllJpegHandles(knownJpegs: knownPtpHandles, ignoredNonJpegs: &ignored)
        ignoredNonJpegPtpHandles = ignored
        activeCameraId = camId
        knownPtpHandles = Set(allHandles)
        lastKnownPtpCardCount = allHandles.count
        lastPtpFullScanAt = now
        totalJpegs = allHandles.count
        isPtpBaselineInitialized = true
        if session.isCanonEos {
          _ = session.drainCanonEvents()
        }
      } else if session.isCanonEos && fetchRecentCount == 0 {
        let added = session.drainCanonEvents()
        for obj in added {
          if !session.isJpegObject(obj) {
            if obj.needsTransferComplete {
              session.releaseSkippedObject(handle: obj.handle)
            } else {
              ignoredNonJpegPtpHandles.insert(obj.handle)
            }
            continue
          }
          if !obj.needsTransferComplete && obj.size <= 0 {
            continue
          }
          let wasNew = knownPtpHandles.insert(obj.handle).inserted
          if wasNew || obj.needsTransferComplete {
            if let dict = importPtpRecord(session: session, obj: obj) {
              importedItems.append(dict)
            } else {
              knownPtpHandles.remove(obj.handle)
            }
          }
        }
      }

      let isCanonNoCard = session.isCanonEos && !session.hasMemoryCard
      if isCanonNoCard && (manualRequest || (now - lastPtpFullScanAt > 8.0)) {
        session.ensureHostCaptureWhenNoCard()
        lastPtpFullScanAt = now
      }

      let shouldRefreshCardHandles: Bool
      if session.isCanonEos && !session.hasMemoryCard {
        shouldRefreshCardHandles = false
      } else {
        shouldRefreshCardHandles = fetchRecentCount > 0
          || (fetchRecentCount == 0 && (!session.isCanonEos || manualRequest || (now - lastPtpFullScanAt > 3.0)))
      }

      if shouldRefreshCardHandles {
        var ignored = ignoredNonJpegPtpHandles
        let allHandles = session.getAllJpegHandles(knownJpegs: knownPtpHandles, ignoredNonJpegs: &ignored)
        ignoredNonJpegPtpHandles = ignored
        lastKnownPtpCardCount = allHandles.count
        lastPtpFullScanAt = now
        totalJpegs = allHandles.count

        let handlesToImport: [UInt32]
        if fetchRecentCount > 0 {
          handlesToImport = Array(allHandles.sorted().suffix(fetchRecentCount))
        } else {
          handlesToImport = allHandles.filter { !knownPtpHandles.contains($0) }
        }

        for h in handlesToImport {
          if let dict = importPtpHandle(session: session, handle: h) {
            knownPtpHandles.insert(h)
            importedItems.append(dict)
          }
        }
      } else {
        totalJpegs = (session.isCanonEos && !session.hasMemoryCard) ? 0 : max(lastKnownPtpCardCount, knownPtpHandles.count)
      }

      let resolvedName = session.modelName ?? friendlyName
      let diag = session.isCanonEos
        ? (session.hasMemoryCard ? "iOS ImageCaptureCore • CanonPTP" : "iOS ImageCaptureCore • CanonPTP•NoCard•SDRAM")
        : "iOS ImageCaptureCore • USB PTP"

      let status = Self.makeStatus(
        connected: true,
        usbAttached: true,
        status: "CONNECTED",
        deviceName: resolvedName,
        total: totalJpegs,
        diagnosticInfo: diag,
        isCanonEos: session.isCanonEos,
        noMemoryCard: session.isCanonEos && !session.hasMemoryCard
      )
      return [
        "status": status,
        "newPhotos": importedItems,
      ]
    }

    // Path B: Standard ImageCaptureCore mediaFiles (Sony / Nikon / Fujifilm with card)
    activeCamera = camera
    let jpegFiles = listIcCameraJpegs(camera: camera)
    var importedItems: [[String: Any]] = []
    if activeCameraId != camId || !isPtpBaselineInitialized {
      activeCameraId = camId
      knownIcMediaIds.removeAll()
      for file in jpegFiles {
        let h = Self.stableHandle(for: file.name ?? UUID().uuidString)
        icMediaLookup[h] = file
        knownIcMediaIds.insert(h)
      }
      isPtpBaselineInitialized = true
    } else if fetchRecentCount >= 0 {
      let targets: [ICCameraFile]
      if fetchRecentCount > 0 {
        targets = Array(jpegFiles.suffix(fetchRecentCount))
      } else {
        targets = jpegFiles.filter { file in
          let h = Self.stableHandle(for: file.name ?? UUID().uuidString)
          icMediaLookup[h] = file
          return !knownIcMediaIds.contains(h)
        }
      }
      for file in targets {
        let h = Self.stableHandle(for: file.name ?? UUID().uuidString)
        if let dict = downloadIcCameraFile(camera: camera, file: file, handle: h) {
          knownIcMediaIds.insert(h)
          importedItems.append(dict)
        }
      }
    }

    let status = Self.makeStatus(
      connected: true,
      usbAttached: true,
      status: "CONNECTED",
      deviceName: friendlyName,
      total: jpegFiles.count,
      diagnosticInfo: "iOS ImageCaptureCore • Camera Media"
    )
    return [
      "status": status,
      "newPhotos": importedItems,
    ]
  }

  private func listIcCameraJpegs(camera: ICCameraDevice) -> [ICCameraFile] {
    guard let media = camera.mediaFiles else { return [] }
    return media.compactMap { $0 as? ICCameraFile }.filter { file in
      let lower = (file.name ?? "").lowercased()
      return lower.hasSuffix(".jpg") || lower.hasSuffix(".jpeg")
    }
  }

  private func downloadIcCameraFile(camera: ICCameraDevice, file: ICCameraFile, handle: Int) -> [String: Any]? {
    let safeName = Self.sanitizeJpegName(file.name, handle: handle)
    let destName = "\(handle)_\(Int(Date().timeIntervalSince1970 * 1000))_\(safeName)"
    let opts: [ICDownloadOption: Any] = [
      .downloadsDirectoryURL: otgInboxDir,
      .saveAsFilename: destName,
      .overwrite: true,
    ]

    let sem = DispatchSemaphore(value: 0)
    var downloadError: Error?
    var savedUrl: URL?
    let proxy = IosCameraDownloadProxy { err, url in
      downloadError = err
      savedUrl = url
      sem.signal()
    }

    camera.requestDownloadFile(
      file,
      options: opts,
      downloadDelegate: proxy,
      didDownloadSelector: #selector(IosCameraDownloadProxy.didDownloadFile(_:error:options:contextInfo:)),
      contextInfo: nil
    )

    guard sem.wait(timeout: .now() + 15.0) == .success, downloadError == nil else {
      return nil
    }

    let finalUrl = savedUrl ?? otgInboxDir.appendingPathComponent(destName)
    guard FileManager.default.fileExists(atPath: finalUrl.path) else { return nil }
    Self.pruneOldFiles(in: otgInboxDir, maxKeep: Self.maxCachedInboxFiles)
    let size = Int64(file.fileSize)
    let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
    return [
      "id": "otg-ios-ic-\(handle)-\(nowMs)",
      "uri": finalUrl.absoluteString,
      "filename": safeName,
      "handle": handle,
      "size": Double(size),
      "cameraKey": Self.buildCameraKey(filename: safeName, size: size, handle: handle),
      "creationTime": Double(nowMs),
    ]
  }

  private func importPtpRecord(session: IosCanonPtpSession, obj: IosCanonPtpSession.ObjectRecord) -> [String: Any]? {
    let safeName = Self.sanitizeJpegName(obj.filename, handle: Int(obj.handle))
    let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
    let destFilename = obj.needsTransferComplete
      ? "ptp_\(obj.handle)_\(nowMs)_\(safeName)"
      : "ptp_\(obj.handle)_\(safeName)"
    let destUrl = otgInboxDir.appendingPathComponent(destFilename)

    let alreadyCached: Bool
    if !obj.needsTransferComplete,
       let attrs = try? FileManager.default.attributesOfItem(atPath: destUrl.path),
       let existingSize = attrs[.size] as? Int64,
       existingSize > 0,
       (obj.size <= 0 || existingSize == obj.size)
    {
      alreadyCached = true
    } else {
      alreadyCached = false
    }

    let ok = alreadyCached || session.downloadObject(
      handle: obj.handle,
      to: destUrl,
      expectedSize: obj.size,
      needsTransferComplete: obj.needsTransferComplete
    )

    guard ok,
          let attrs = try? FileManager.default.attributesOfItem(atPath: destUrl.path),
          let actualSize = attrs[.size] as? Int64,
          actualSize > 0
    else {
      return nil
    }

    Self.pruneOldFiles(in: otgInboxDir, maxKeep: Self.maxCachedInboxFiles)
    let resolvedSize = obj.size > 0 ? obj.size : actualSize
    return [
      "id": "otg-ios-ptp-\(obj.handle)-\(nowMs)",
      "uri": destUrl.absoluteString,
      "filename": safeName,
      "handle": Int(obj.handle),
      "size": Double(resolvedSize),
      "cameraKey": Self.buildCameraKey(filename: safeName, size: resolvedSize, handle: Int(obj.handle)),
      "creationTime": Double(nowMs),
    ]
  }

  private func importPtpHandle(session: IosCanonPtpSession, handle: UInt32) -> [String: Any]? {
    let info = session.getObjectInfo(handle: handle)
    let record = IosCanonPtpSession.ObjectRecord(
      handle: handle,
      format: info?.format ?? IosCanonPtpSession.formatExifJpeg,
      size: info?.size ?? 0,
      filename: info?.filename ?? "CANON_\(handle).JPG",
      needsTransferComplete: false
    )
    return importPtpRecord(session: session, obj: record)
  }

  private func resetPtpState() {
    activePtpSession?.shutdown()
    activePtpSession = nil
    activeCamera = nil
    activeCameraId = nil
    isPtpBaselineInitialized = false
    knownPtpHandles.removeAll()
    ignoredNonJpegPtpHandles.removeAll()
    knownIcMediaIds.removeAll()
    icMediaLookup.removeAll()
    lastKnownPtpCardCount = 0
    lastPtpFullScanAt = 0
  }

  // MARK: - Files / Card Reader Fallback

  private func syncFolderFallback(folderUrl: URL, fetchRecentCount: Int) -> [String: Any] {
    let scanned = scanJpegs(in: folderUrl)
    let total = scanned.count
    let folderName = folderUrl.lastPathComponent.isEmpty ? "Thẻ nhớ OTG" : folderUrl.lastPathComponent

    var newItemsToImport: [ScannedFileItem] = []
    lock.lock()
    if !isFolderBaselineInitialized {
      isFolderBaselineInitialized = true
      if fetchRecentCount > 0 {
        newItemsToImport = Array(scanned.suffix(fetchRecentCount))
      }
      for item in scanned {
        knownFolderHandles.insert(item.handle)
      }
    } else if fetchRecentCount > 0 {
      newItemsToImport = Array(scanned.suffix(fetchRecentCount))
      for item in newItemsToImport {
        knownFolderHandles.insert(item.handle)
      }
    } else if fetchRecentCount == 0 {
      for item in scanned where !knownFolderHandles.contains(item.handle) {
        knownFolderHandles.insert(item.handle)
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
      folderHandleLookup[item.handle] = item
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

  // MARK: - Utilities

  private static func sanitizeJpegName(_ rawName: String?, handle: Int) -> String {
    let base = (rawName?.isEmpty == false ? rawName! : "OTG_\(handle).JPG")
    let safe = base.replacingOccurrences(of: "[^a-zA-Z0-9._-]", with: "_", options: .regularExpression)
    let lower = safe.lowercased()
    if lower.hasSuffix(".jpg") || lower.hasSuffix(".jpeg") {
      return safe
    }
    return "\(safe).jpg"
  }

  private static func buildCameraKey(filename: String, size: Int64, handle: Int) -> String {
    let normalized = filename.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    return size > 0 ? "\(normalized)#\(size)" : "\(normalized)#h\(handle)"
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
    error: String? = nil,
    isCanonEos: Bool = false,
    noMemoryCard: Bool = false
  ) -> [String: Any] {
    var dict: [String: Any] = [
      "connected": connected,
      "usbAttached": usbAttached,
      "status": status,
      "deviceName": deviceName ?? NSNull(),
      "totalPhotosOnCard": total,
      "isCanonEos": isCanonEos,
      "noMemoryCard": noMemoryCard,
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
