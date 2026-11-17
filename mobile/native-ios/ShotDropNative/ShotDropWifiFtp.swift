import Darwin
import Foundation
import React

@objc(ShotDropWifiFtp)
class ShotDropWifiFtp: RCTEventEmitter {
  private struct EndpointInfo {
    let ip: String
    let interfaceName: String
    let isHotspot: Bool
  }

  private struct PendingFtpPhoto {
    let id: String
    let uri: String
    let filename: String
    let size: Int64
    let creationTime: Int64
    let cameraKey: String

    func toDict() -> [String: Any] {
      return [
        "id": id,
        "uri": uri,
        "filename": filename,
        "size": Double(size),
        "creationTime": Double(creationTime),
        "cameraKey": cameraKey,
      ]
    }
  }

  private static let photoReceivedEvent = "ShotDropWifiFtpPhotoReceived"
  private static let statusChangedEvent = "ShotDropWifiFtpStatusChanged"
  private static let defaultPort = 2121
  private static let defaultUser = "shotdrop"
  private static let defaultPass = "1234"
  private static let maxCachedDispatchFiles = 120
  private static let maxCachedRootFiles = 60
  private static let maxFtpUploadBytes: Int64 = 50 * 1024 * 1024

  private let lock = NSLock()
  private let acceptQueue = DispatchQueue(label: "vn.shotdrop.wifiFtp.accept", qos: .userInitiated)
  private let clientQueue = DispatchQueue(label: "vn.shotdrop.wifiFtp.clients", qos: .userInitiated, attributes: .concurrent)

  private var hasListeners = false
  private var isRunning = false
  private var serverFd: Int32 = -1
  private var port: Int = defaultPort
  private var configuredUsername: String = defaultUser
  private var configuredPassword: String = defaultPass
  private var lastError: String?
  private var lastFilename: String?
  private var receivedCounter: Int = 0
  private var photoSequence: Int64 = 0
  private var pendingPhotos: [PendingFtpPhoto] = []
  private var activeClientSockets = Set<Int32>()

  private lazy var cachesRoot: URL = {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
  }()

  private lazy var ftpRootDir: URL = {
    let dir = cachesRoot.appendingPathComponent("wifi_ftp_root", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  private lazy var ftpInboxDir: URL = {
    let dir = cachesRoot.appendingPathComponent("wifi_ftp_inbox", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  private lazy var ftpTempDir: URL = {
    let dir = cachesRoot.appendingPathComponent("wifi_ftp_tmp", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }()

  override static func requiresMainQueueSetup() -> Bool {
    return false
  }

  override func supportedEvents() -> [String]! {
    return [Self.photoReceivedEvent, Self.statusChangedEvent]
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
    stopInternal()
  }

  @objc(startServer:resolver:rejecter:)
  func startServer(
    _ options: NSDictionary?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let rawPort = (options?["port"] as? NSNumber)?.intValue ?? Self.defaultPort
    let requestedPort = max(1024, min(65535, rawPort))
    let requestedUser = (options?["username"] as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .nilIfEmpty ?? Self.defaultUser
    let requestedPass = (options?["password"] as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .nilIfEmpty ?? Self.defaultPass

    lock.lock()
    if isRunning,
       serverFd >= 0,
       port == requestedPort,
       configuredUsername == requestedUser,
       configuredPassword == requestedPass {
      let status = buildStatusDictLocked()
      lock.unlock()
      resolve(status)
      return
    }
    lock.unlock()

    stopInternal()

    let fd = Self.createListeningSocket(bindIp: nil, port: UInt16(requestedPort))
    if fd < 0 {
      let errStr = String(cString: strerror(errno))
      lock.lock()
      lastError = "Không khởi động được FTP server (\(errStr))"
      let status = buildStatusDictLocked()
      lock.unlock()
      emitStatusChanged()
      resolve(status)
      return
    }

    lock.lock()
    port = requestedPort
    configuredUsername = requestedUser
    configuredPassword = requestedPass
    lastError = nil
    serverFd = fd
    isRunning = true
    let status = buildStatusDictLocked()
    lock.unlock()

    acceptQueue.async { [weak self] in
      self?.runAcceptLoop(listenFd: fd)
    }

    emitStatusChanged()
    resolve(status)
  }

  @objc(stopServer:rejecter:)
  func stopServer(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    stopInternal()
    emitStatusChanged()
    lock.lock()
    let status = buildStatusDictLocked()
    lock.unlock()
    resolve(status)
  }

  @objc(getStatus:rejecter:)
  func getStatus(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    lock.lock()
    let status = buildStatusDictLocked()
    lock.unlock()
    resolve(status)
  }

  @objc(drainPendingPhotos:rejecter:)
  func drainPendingPhotos(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    lock.lock()
    let items = pendingPhotos.map { $0.toDict() }
    pendingPhotos.removeAll()
    lock.unlock()
    resolve(items)
  }

  @objc(clearInbox:rejecter:)
  func clearInbox(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    lock.lock()
    pendingPhotos.removeAll()
    receivedCounter = 0
    lastFilename = nil
    lock.unlock()

    for dir in [ftpRootDir, ftpTempDir, ftpInboxDir] {
      if let entries = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) {
        for entry in entries {
          try? FileManager.default.removeItem(at: entry)
        }
      }
    }

    emitStatusChanged()
    resolve(true)
  }

  private func stopInternal() {
    lock.lock()
    isRunning = false
    let fdToClose = serverFd
    serverFd = -1
    let clientFds = activeClientSockets
    activeClientSockets.removeAll()
    lock.unlock()

    if fdToClose >= 0 {
      Darwin.shutdown(fdToClose, SHUT_RDWR)
      Darwin.close(fdToClose)
    }
    for cfd in clientFds {
      Darwin.shutdown(cfd, SHUT_RDWR)
      Darwin.close(cfd)
    }
  }

  private func runAcceptLoop(listenFd: Int32) {
    while true {
      lock.lock()
      let stillRunning = isRunning && serverFd == listenFd
      lock.unlock()
      if !stillRunning { break }

      var clientAddr = sockaddr_in()
      var addrLen = socklen_t(MemoryLayout<sockaddr_in>.size)
      let clientFd = withUnsafeMutablePointer(to: &clientAddr) { ptr in
        ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
          Darwin.accept(listenFd, sockPtr, &addrLen)
        }
      }
      if clientFd < 0 {
        if errno == EINTR { continue }
        break
      }

      Self.configureSocket(clientFd, timeoutSec: 120)
      lock.lock()
      activeClientSockets.insert(clientFd)
      lock.unlock()

      clientQueue.async { [weak self] in
        self?.handleClientSession(controlFd: clientFd)
      }
    }
  }

  private func handleClientSession(controlFd: Int32) {
    var pasvFd: Int32 = -1
    var activePeerHost: String?
    var activePeerPort: UInt16 = 0
    var virtualCwd = "/"
    var pendingUsername: String?
    var authenticated = false
    var pendingRenameFrom: URL?
    var restartOffset: Int64 = 0
    var readBuffer = Data()

    func closePasv() {
      if pasvFd >= 0 {
        Darwin.shutdown(pasvFd, SHUT_RDWR)
        Darwin.close(pasvFd)
        pasvFd = -1
      }
    }

    func sendReply(_ line: String) {
      let data = Data((line + "\r\n").utf8)
      _ = Self.sendAll(fd: controlFd, data: data)
    }

    func openDataConnection() -> Int32 {
      if pasvFd >= 0 {
        defer { closePasv() }
        var pfd = pollfd(fd: pasvFd, events: Int16(POLLIN), revents: 0)
        let ready = Darwin.poll(&pfd, 1, 20_000)
        if ready <= 0 { return -1 }
        var addr = sockaddr_in()
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        let dataFd = withUnsafeMutablePointer(to: &addr) { ptr in
          ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
            Darwin.accept(pasvFd, sockPtr, &len)
          }
        }
        if dataFd >= 0 {
          Self.configureSocket(dataFd, timeoutSec: 20)
        }
        return dataFd
      }

      if let peerHost = activePeerHost, activePeerPort > 0 {
        activePeerHost = nil
        let p = activePeerPort
        activePeerPort = 0
        return Self.connectTcp(host: peerHost, port: p, timeoutSec: 10)
      }
      return -1
    }

    defer {
      closePasv()
      lock.lock()
      activeClientSockets.remove(controlFd)
      lock.unlock()
      Darwin.shutdown(controlFd, SHUT_RDWR)
      Darwin.close(controlFd)
    }

    sendReply("220 ShotDropVN Canon Wi-Fi FTP Ready")

    while true {
      lock.lock()
      let runningNow = isRunning
      lock.unlock()
      if !runningNow { break }

      guard let rawLine = Self.readLine(fd: controlFd, buffer: &readBuffer) else {
        break
      }
      let trimmed = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
      if trimmed.isEmpty { continue }

      let parts = trimmed.split(separator: " ", maxSplits: 1, omittingEmptySubsequences: true)
      let cmd = String(parts.first ?? "").uppercased()
      let arg = parts.count > 1 ? String(parts[1]).trimmingCharacters(in: .whitespacesAndNewlines) : ""

      switch cmd {
      case "USER":
        pendingUsername = arg
        authenticated = false
        let name = arg.isEmpty ? configuredUsername : arg
        sendReply("331 Password required for \(name)")

      case "PASS":
        let user = (pendingUsername ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let isAnon = user.caseInsensitiveCompare("anonymous") == .orderedSame
          || user.caseInsensitiveCompare("ftp") == .orderedSame
        lock.lock()
        let expectedUser = configuredUsername
        let expectedPass = configuredPassword
        lock.unlock()
        if isAnon || (user == expectedUser && arg == expectedPass) {
          authenticated = true
          sendReply("230 Login successful")
        } else {
          authenticated = false
          sendReply("530 Login incorrect")
        }

      case "NOOP":
        sendReply("200 NOOP ok")
      case "SYST":
        sendReply("215 UNIX Type: L8")
      case "OPTS":
        sendReply("200 UTF8 mode enabled")
      case "MODE":
        sendReply("200 Mode set")
      case "STRU":
        sendReply("200 Structure set")
      case "TYPE":
        sendReply("200 Type set to \(arg.isEmpty ? "I" : arg)")
      case "FEAT":
        let feat = "211-Features:\r\n PASV\r\n EPSV\r\n SIZE\r\n MDTM\r\n UTF8\r\n REST STREAM\r\n211 End\r\n"
        _ = Self.sendAll(fd: controlFd, data: Data(feat.utf8))
      case "QUIT":
        sendReply("221 Goodbye")
        return

      default:
        if !authenticated {
          sendReply("530 Please login with USER and PASS")
          continue
        }

        switch cmd {
        case "PWD", "XPWD":
          sendReply("257 \"\(virtualCwd)\" is current directory")

        case "CWD", "XCWD":
          let nextVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          if let targetDir = resolveSafeFile(virtualPath: nextVirtual) {
            var isDir: ObjCBool = false
            if !FileManager.default.fileExists(atPath: targetDir.path) {
              try? FileManager.default.createDirectory(at: targetDir, withIntermediateDirectories: true)
            }
            if FileManager.default.fileExists(atPath: targetDir.path, isDirectory: &isDir), isDir.boolValue {
              virtualCwd = nextVirtual
              sendReply("250 Directory changed to \(virtualCwd)")
            } else {
              sendReply("550 Not a directory")
            }
          } else {
            sendReply("550 Invalid directory path")
          }

        case "CDUP", "XCUP":
          virtualCwd = Self.parentVirtualPath(virtualCwd)
          sendReply("250 Directory changed to \(virtualCwd)")

        case "MKD", "XMKD":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          guard let targetDir = resolveSafeFile(virtualPath: targetVirtual) else {
            sendReply("550 Invalid directory path")
            continue
          }
          var isDir: ObjCBool = false
          if FileManager.default.fileExists(atPath: targetDir.path, isDirectory: &isDir) {
            sendReply(isDir.boolValue ? "257 \"\(targetVirtual)\" already exists" : "550 File exists with same name")
          } else {
            do {
              try FileManager.default.createDirectory(at: targetDir, withIntermediateDirectories: true)
              sendReply("257 \"\(targetVirtual)\" created")
            } catch {
              sendReply("550 Failed to create directory")
            }
          }

        case "RMD", "XRMD":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          guard let targetDir = resolveSafeFile(virtualPath: targetVirtual),
                targetDir.standardizedFileURL.path != ftpRootDir.standardizedFileURL.path else {
            sendReply("550 Could not remove directory")
            continue
          }
          if (try? FileManager.default.removeItem(at: targetDir)) != nil {
            sendReply("250 Directory removed")
          } else {
            sendReply("550 Could not remove directory")
          }

        case "SIZE":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          if let fileUrl = resolveSafeFile(virtualPath: targetVirtual),
             let attrs = try? FileManager.default.attributesOfItem(atPath: fileUrl.path),
             attrs[.type] as? FileAttributeType == .typeRegular,
             let sz = attrs[.size] as? NSNumber {
            sendReply("213 \(sz.int64Value)")
          } else {
            sendReply("550 File not found")
          }

        case "MDTM":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          if let fileUrl = resolveSafeFile(virtualPath: targetVirtual),
             let attrs = try? FileManager.default.attributesOfItem(atPath: fileUrl.path),
             let modDate = attrs[.modificationDate] as? Date {
            let fmt = DateFormatter()
            fmt.locale = Locale(identifier: "en_US_POSIX")
            fmt.timeZone = TimeZone(secondsFromGMT: 0)
            fmt.dateFormat = "yyyyMMddHHmmss"
            sendReply("213 \(fmt.string(from: modDate))")
          } else {
            sendReply("550 File not found")
          }

        case "DELE":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          if let fileUrl = resolveSafeFile(virtualPath: targetVirtual),
             (try? FileManager.default.removeItem(at: fileUrl)) != nil {
            sendReply("250 Deleted")
          } else {
            sendReply("550 Delete operation failed")
          }

        case "REST":
          restartOffset = max(0, Int64(arg) ?? 0)
          sendReply("350 Restarting at \(restartOffset)")

        case "PASV":
          closePasv()
          activePeerHost = nil
          activePeerPort = 0
          guard let localIp = Self.resolveControlLocalIpv4(controlFd: controlFd)
            ?? Self.resolveLocalEndpoints().first?.ip else {
            sendReply("425 Can't determine passive IPv4 address")
            continue
          }
          let dataListenFd = Self.createListeningSocket(bindIp: localIp, port: 0)
          if dataListenFd < 0 {
            sendReply("425 Can't open passive data socket")
            continue
          }
          pasvFd = dataListenFd
          let p = Self.socketLocalPort(fd: dataListenFd)
          let octets = localIp.split(separator: ".").compactMap { Int($0) }
          guard octets.count == 4, p > 0 else {
            closePasv()
            sendReply("425 Invalid passive IPv4 address")
            continue
          }
          let p1 = (p >> 8) & 0xFF
          let p2 = p & 0xFF
          sendReply("227 Entering Passive Mode (\(octets[0]),\(octets[1]),\(octets[2]),\(octets[3]),\(p1),\(p2))")

        case "EPSV":
          closePasv()
          activePeerHost = nil
          activePeerPort = 0
          let localIp = Self.resolveControlLocalIpv4(controlFd: controlFd)
            ?? Self.resolveLocalEndpoints().first?.ip
          let dataListenFd = Self.createListeningSocket(bindIp: localIp, port: 0)
          if dataListenFd < 0 {
            sendReply("425 Can't open extended passive socket")
            continue
          }
          pasvFd = dataListenFd
          let p = Self.socketLocalPort(fd: dataListenFd)
          sendReply("229 Entering Extended Passive Mode (|||\(p)|)")

        case "PORT":
          closePasv()
          let nums = arg.split(separator: ",").compactMap { Int($0.trimmingCharacters(in: .whitespaces)) }
          guard nums.count == 6, nums.allSatisfy({ $0 >= 0 && $0 <= 255 }) else {
            sendReply("501 Syntax error in PORT parameters")
            continue
          }
          let host = "\(nums[0]).\(nums[1]).\(nums[2]).\(nums[3])"
          let peerPort = UInt16((nums[4] << 8) + nums[5])
          if peerPort == 0 || Self.peerIpv4(controlFd: controlFd) != host {
            sendReply("504 PORT rejected: target IP must match control peer")
            continue
          }
          activePeerHost = host
          activePeerPort = peerPort
          sendReply("200 PORT command successful")

        case "LIST", "NLST", "MLSD":
          let targetVirtual = (!arg.isEmpty && !arg.hasPrefix("-"))
            ? Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
            : virtualCwd
          guard let dirUrl = resolveSafeFile(virtualPath: targetVirtual),
                FileManager.default.fileExists(atPath: dirUrl.path) else {
            closePasv()
            sendReply("550 Directory not found")
            continue
          }
          sendReply("150 Opening data connection for directory listing")
          let dataFd = openDataConnection()
          if dataFd < 0 {
            sendReply("425 Can't open data connection")
            continue
          }
          defer {
            Darwin.shutdown(dataFd, SHUT_RDWR)
            Darwin.close(dataFd)
          }
          let entries = ((try? FileManager.default.contentsOfDirectory(at: dirUrl, includingPropertiesForKeys: [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey])) ?? [])
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
          let dateFmt = DateFormatter()
          dateFmt.locale = Locale(identifier: "en_US_POSIX")
          dateFmt.dateFormat = "MMM dd HH:mm"

          var listPayload = ""
          for entry in entries {
            if cmd == "NLST" {
              listPayload += "\(entry.lastPathComponent)\r\n"
            } else {
              let vals = try? entry.resourceValues(forKeys: [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey])
              let isDir = vals?.isDirectory ?? false
              let perms = isDir ? "drwxr-xr-x" : "-rw-r--r--"
              let sz = isDir ? 0 : (vals?.fileSize ?? 0)
              let dt = dateFmt.string(from: vals?.contentModificationDate ?? Date())
              listPayload += "\(perms) 1 shotdrop shotdrop \(sz) \(dt) \(entry.lastPathComponent)\r\n"
            }
          }
          _ = Self.sendAll(fd: dataFd, data: Data(listPayload.utf8))
          sendReply("226 Transfer complete")

        case "STOR", "APPE":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          let destUrl = resolveSafeFile(virtualPath: targetVirtual)
          let existingSize: Int64 = {
            guard let url = destUrl,
                  let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
                  let sz = attrs[.size] as? NSNumber else { return 0 }
            return sz.int64Value
          }()
          let offsetToUse = (cmd == "APPE") ? existingSize : restartOffset
          restartOffset = 0

          guard let targetFile = destUrl, !arg.isEmpty else {
            closePasv()
            sendReply("550 Invalid destination path")
            continue
          }

          try? FileManager.default.createDirectory(at: targetFile.deletingLastPathComponent(), withIntermediateDirectories: true)
          sendReply("150 Opening binary mode data connection for \(targetFile.lastPathComponent)")
          let dataFd = openDataConnection()
          if dataFd < 0 {
            sendReply("425 Can't open data connection")
            continue
          }

          let tempUrl = ftpTempDir.appendingPathComponent("upload_\(DispatchTime.now().uptimeNanoseconds).part")
          var transferOk = false
          var sizeExceeded = false

          do {
            FileManager.default.createFile(atPath: tempUrl.path, contents: nil)
            let handle = try FileHandle(forWritingTo: tempUrl)
            defer {
              try? handle.close()
              Darwin.shutdown(dataFd, SHUT_RDWR)
              Darwin.close(dataFd)
            }

            if offsetToUse > Self.maxFtpUploadBytes {
              sizeExceeded = true
            } else {
              var writtenBytes: Int64 = 0
              if offsetToUse > 0, existingSize >= offsetToUse,
                 let existingHandle = try? FileHandle(forReadingFrom: targetFile) {
                defer { try? existingHandle.close() }
                var remaining = offsetToUse
                while remaining > 0 {
                  let chunk = existingHandle.readData(ofLength: Int(min(65536, remaining)))
                  if chunk.isEmpty { break }
                  handle.write(chunk)
                  remaining -= Int64(chunk.count)
                }
                writtenBytes = offsetToUse
              }

              var rawBuf = [UInt8](repeating: 0, count: 65536)
              var readFailed = false
              while true {
                let n = Darwin.recv(dataFd, &rawBuf, rawBuf.count, 0)
                if n > 0 {
                  if writtenBytes + Int64(n) > Self.maxFtpUploadBytes {
                    sizeExceeded = true
                    break
                  }
                  handle.write(Data(bytes: rawBuf, count: n))
                  writtenBytes += Int64(n)
                } else if n == 0 {
                  break
                } else {
                  if errno == EINTR { continue }
                  readFailed = true
                  break
                }
              }

              if !sizeExceeded && !readFailed {
                try? handle.synchronize()
                if FileManager.default.fileExists(atPath: targetFile.path) {
                  try? FileManager.default.removeItem(at: targetFile)
                }
                try FileManager.default.moveItem(at: tempUrl, to: targetFile)
                transferOk = true
              } else {
                try? FileManager.default.removeItem(at: tempUrl)
              }
            }
          } catch {
            try? FileManager.default.removeItem(at: tempUrl)
          }

          if sizeExceeded {
            sendReply("452 Exceeded storage allocation (max 50MB)")
          } else if transferOk {
            sendReply("226 Transfer complete")
            if Self.isSupportedImageFile(url: targetFile) {
              dispatchReceivedPhoto(sourceUrl: targetFile)
            }
          } else {
            sendReply("426 Connection closed; transfer aborted")
          }

        case "RNFR":
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          if let fromUrl = resolveSafeFile(virtualPath: targetVirtual),
             FileManager.default.fileExists(atPath: fromUrl.path) {
            pendingRenameFrom = fromUrl
            sendReply("350 Ready for RNTO")
          } else {
            pendingRenameFrom = nil
            sendReply("550 Source file not found")
          }

        case "RNTO":
          let fromUrl = pendingRenameFrom
          pendingRenameFrom = nil
          let targetVirtual = Self.normalizeVirtualPath(cwd: virtualCwd, rawArg: arg)
          guard let srcUrl = fromUrl,
                let toUrl = resolveSafeFile(virtualPath: targetVirtual),
                FileManager.default.fileExists(atPath: srcUrl.path) else {
            sendReply("503 Bad sequence of commands or invalid path")
            continue
          }
          try? FileManager.default.createDirectory(at: toUrl.deletingLastPathComponent(), withIntermediateDirectories: true)
          if FileManager.default.fileExists(atPath: toUrl.path) {
            try? FileManager.default.removeItem(at: toUrl)
          }
          do {
            try FileManager.default.moveItem(at: srcUrl, to: toUrl)
            sendReply("250 Rename successful")
            if Self.isSupportedImageFile(url: toUrl) {
              dispatchReceivedPhoto(sourceUrl: toUrl)
            }
          } catch {
            sendReply("550 Rename failed")
          }

        default:
          sendReply("502 Command '\(cmd)' not implemented")
        }
      }
    }
  }

  private func dispatchReceivedPhoto(sourceUrl: URL) {
    do {
      let nowMs = Int64(Date().timeIntervalSince1970 * 1000)
      lock.lock()
      photoSequence += 1
      let seq = photoSequence
      lock.unlock()

      let rawName = sourceUrl.lastPathComponent
      let safeName = rawName.replacingOccurrences(of: "[^a-zA-Z0-9._-]", with: "_", options: .regularExpression)
      let dispatchUrl = ftpInboxDir.appendingPathComponent("\(nowMs)_\(seq)_\(safeName)")
      if FileManager.default.fileExists(atPath: dispatchUrl.path) {
        try? FileManager.default.removeItem(at: dispatchUrl)
      }
      try FileManager.default.copyItem(at: sourceUrl, to: dispatchUrl)

      Self.pruneOldFiles(in: ftpInboxDir, maxKeep: Self.maxCachedDispatchFiles)
      Self.pruneOldFiles(in: ftpRootDir, maxKeep: Self.maxCachedRootFiles)

      let attrs = try FileManager.default.attributesOfItem(atPath: dispatchUrl.path)
      let fileSize = (attrs[.size] as? NSNumber)?.int64Value ?? 0
      let photoId = "wifi-ftp-\(nowMs)-\(seq)"
      let cameraKey = "ftp:\(rawName.lowercased())#\(fileSize)"
      let photo = PendingFtpPhoto(
        id: photoId,
        uri: dispatchUrl.absoluteString,
        filename: rawName,
        size: fileSize,
        creationTime: nowMs,
        cameraKey: cameraKey
      )

      lock.lock()
      pendingPhotos.append(photo)
      receivedCounter += 1
      lastFilename = rawName
      let shouldEmit = hasListeners
      lock.unlock()

      if shouldEmit {
        sendEvent(withName: Self.photoReceivedEvent, body: photo.toDict())
      }
      emitStatusChanged()
    } catch {
      // Ignore dispatch error cleanly
    }
  }

  private func emitStatusChanged() {
    lock.lock()
    let shouldEmit = hasListeners
    let status = buildStatusDictLocked()
    lock.unlock()
    if shouldEmit {
      sendEvent(withName: Self.statusChangedEvent, body: status)
    }
  }

  private func buildStatusDictLocked() -> [String: Any] {
    let endpoints = Self.resolveLocalEndpoints()
    let primary = endpoints.first
    let allIps = endpoints.map { $0.ip }

    return [
      "running": isRunning && serverFd >= 0,
      "port": port,
      "username": configuredUsername,
      "password": configuredPassword,
      "primaryIp": primary?.ip ?? NSNull(),
      "allIps": allIps,
      "isHotspotLikely": primary?.isHotspot ?? false,
      "receivedCount": receivedCounter,
      "lastFilename": lastFilename ?? NSNull(),
      "error": lastError ?? NSNull(),
    ]
  }

  private func resolveSafeFile(virtualPath: String) -> URL? {
    let relative = virtualPath.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    let candidate = relative.isEmpty ? ftpRootDir : ftpRootDir.appendingPathComponent(relative)
    let rootPath = ftpRootDir.resolvingSymlinksInPath().standardizedFileURL.path
    let candPath = candidate.resolvingSymlinksInPath().standardizedFileURL.path
    if candPath == rootPath || candPath.hasPrefix(rootPath + "/") {
      return URL(fileURLWithPath: candPath)
    }
    return nil
  }

  private static func normalizeVirtualPath(cwd: String, rawArg: String) -> String {
    let cleaned = rawArg.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "\\", with: "/")
    let combined: String
    if cleaned.hasPrefix("/") {
      combined = cleaned
    } else if cleaned.isEmpty {
      combined = cwd
    } else if cwd == "/" {
      combined = "/\(cleaned)"
    } else {
      combined = "\(cwd)/\(cleaned)"
    }

    var stack: [String] = []
    for segment in combined.split(separator: "/") {
      if segment.isEmpty || segment == "." { continue }
      if segment == ".." {
        if !stack.isEmpty { stack.removeLast() }
      } else {
        stack.append(String(segment))
      }
    }
    return stack.isEmpty ? "/" : "/\(stack.joined(separator: "/"))"
  }

  private static func parentVirtualPath(_ cwd: String) -> String {
    if cwd == "/" { return "/" }
    guard let idx = cwd.lastIndex(of: "/") else { return "/" }
    let sub = String(cwd[..<idx])
    return sub.isEmpty ? "/" : sub
  }

  private static func isSupportedImageFile(url: URL) -> Bool {
    guard let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
          attrs[.type] as? FileAttributeType == .typeRegular,
          let sz = attrs[.size] as? NSNumber,
          sz.int64Value >= 128 else {
      return false
    }
    let ext = url.pathExtension.lowercased()
    return ["jpg", "jpeg", "png", "webp", "heic", "heif"].contains(ext)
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

  private static func resolveLocalEndpoints() -> [EndpointInfo] {
    var result: [EndpointInfo] = []
    var ifaddrPtr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddrPtr) == 0, let first = ifaddrPtr else { return [] }
    defer { freeifaddrs(ifaddrPtr) }

    var cursor: UnsafeMutablePointer<ifaddrs>? = first
    while let ifa = cursor {
      defer { cursor = ifa.pointee.ifa_next }
      let flags = Int32(ifa.pointee.ifa_flags)
      let isUp = (flags & IFF_UP) != 0
      let isLoopback = (flags & IFF_LOOPBACK) != 0
      guard isUp, !isLoopback, let addr = ifa.pointee.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) else {
        continue
      }

      let name = String(cString: ifa.pointee.ifa_name).lowercased()
      if name.hasPrefix("pdp_") || name.hasPrefix("utun") || name.hasPrefix("ipsec") || name.hasPrefix("ppp") || name.hasPrefix("awdl") || name.hasPrefix("llw") {
        continue
      }

      var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      let res = getnameinfo(addr, socklen_t(addr.pointee.sa_len), &hostname, socklen_t(hostname.count), nil, 0, NI_NUMERICHOST)
      guard res == 0 else { continue }
      let ip = String(cString: hostname)
      if ip.hasPrefix("127.") || ip.hasPrefix("169.254.") { continue }

      let hotspot = name.hasPrefix("bridge") || name.hasPrefix("ap") || ip.hasPrefix("172.20.10.") || ip.hasSuffix(".1")
      result.append(EndpointInfo(ip: ip, interfaceName: name, isHotspot: hotspot))
    }

    return result.sorted { lhs, rhs in
      if lhs.isHotspot != rhs.isHotspot { return lhs.isHotspot }
      let lhsWifi = lhs.interfaceName.hasPrefix("en")
      let rhsWifi = rhs.interfaceName.hasPrefix("en")
      if lhsWifi != rhsWifi { return lhsWifi }
      return lhs.ip < rhs.ip
    }
  }

  private static func configureSocket(_ fd: Int32, timeoutSec: Int) {
    var yes: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
    var tv = timeval(tv_sec: timeoutSec, tv_usec: 0)
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
  }

  private static func createListeningSocket(bindIp: String?, port: UInt16) -> Int32 {
    let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
    if fd < 0 { return -1 }

    var yes: Int32 = 1
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
    setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = port.bigEndian
    if let bindIp, !bindIp.isEmpty {
      addr.sin_addr.s_addr = inet_addr(bindIp)
    } else {
      addr.sin_addr.s_addr = INADDR_ANY.bigEndian
    }

    let bindRes = withUnsafePointer(to: &addr) { ptr in
      ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
        Darwin.bind(fd, sockPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    if bindRes != 0 {
      Darwin.close(fd)
      return -1
    }
    if Darwin.listen(fd, 16) != 0 {
      Darwin.close(fd)
      return -1
    }
    return fd
  }

  private static func connectTcp(host: String, port: UInt16, timeoutSec: Int) -> Int32 {
    let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
    if fd < 0 { return -1 }
    configureSocket(fd, timeoutSec: timeoutSec)

    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = port.bigEndian
    addr.sin_addr.s_addr = inet_addr(host)

    let res = withUnsafePointer(to: &addr) { ptr in
      ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
        Darwin.connect(fd, sockPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
      }
    }
    if res != 0 {
      Darwin.close(fd)
      return -1
    }
    return fd
  }

  private static func socketLocalPort(fd: Int32) -> Int {
    var addr = sockaddr_in()
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    let res = withUnsafeMutablePointer(to: &addr) { ptr in
      ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
        Darwin.getsockname(fd, sockPtr, &len)
      }
    }
    return res == 0 ? Int(UInt16(bigEndian: addr.sin_port)) : 0
  }

  private static func resolveControlLocalIpv4(controlFd: Int32) -> String? {
    var addr = sockaddr_in()
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    let res = withUnsafeMutablePointer(to: &addr) { ptr in
      ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
        Darwin.getsockname(controlFd, sockPtr, &len)
      }
    }
    guard res == 0 else { return nil }
    var buf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
    var sinAddr = addr.sin_addr
    guard inet_ntop(AF_INET, &sinAddr, &buf, socklen_t(buf.count)) != nil else { return nil }
    return String(cString: buf)
  }

  private static func peerIpv4(controlFd: Int32) -> String? {
    var addr = sockaddr_in()
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    let res = withUnsafeMutablePointer(to: &addr) { ptr in
      ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockPtr in
        Darwin.getpeername(controlFd, sockPtr, &len)
      }
    }
    guard res == 0 else { return nil }
    var buf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
    var sinAddr = addr.sin_addr
    guard inet_ntop(AF_INET, &sinAddr, &buf, socklen_t(buf.count)) != nil else { return nil }
    return String(cString: buf)
  }

  private static func sendAll(fd: Int32, data: Data) -> Bool {
    return data.withUnsafeBytes { rawBuf in
      guard let base = rawBuf.baseAddress else { return true }
      var sent = 0
      while sent < data.count {
        let n = Darwin.send(fd, base.advanced(by: sent), data.count - sent, 0)
        if n > 0 {
          sent += n
        } else if n < 0 && errno == EINTR {
          continue
        } else {
          return false
        }
      }
      return true
    }
  }

  private static func readLine(fd: Int32, buffer: inout Data) -> String? {
    var chunk = [UInt8](repeating: 0, count: 1024)
    while true {
      if let nlIndex = buffer.firstIndex(of: 0x0A) {
        let lineData = buffer.subdata(in: 0..<nlIndex)
        buffer.removeSubrange(0...nlIndex)
        return String(data: lineData, encoding: .utf8) ?? String(data: lineData, encoding: .ascii) ?? ""
      }
      let n = Darwin.recv(fd, &chunk, chunk.count, 0)
      if n > 0 {
        buffer.append(contentsOf: chunk[0..<n])
      } else if n == 0 {
        if buffer.isEmpty { return nil }
        let tail = String(data: buffer, encoding: .utf8) ?? ""
        buffer.removeAll()
        return tail
      } else {
        if errno == EINTR { continue }
        return nil
      }
    }
  }
}

private extension String {
  var nilIfEmpty: String? {
    return isEmpty ? nil : self
  }
}
