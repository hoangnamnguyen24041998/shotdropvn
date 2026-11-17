package vn.shotdrop.mobile

import android.content.Context
import android.net.wifi.WifiManager
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.io.RandomAccessFile
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Lightweight RFC-959 FTP receiver tuned for Canon EOS Wi-Fi FTP Transfer (and compatible cameras).
 * Runs inside the Android app so Canon cameras push captured JPEGs directly over Hotspot/Wi-Fi
 * without requiring laptop tethering or activating Canon CCAPI.
 */
class WifiFtpModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext), LifecycleEventListener {

  private data class EndpointInfo(
    val ip: String,
    val interfaceName: String,
    val isHotspot: Boolean
  )

  private data class PendingFtpPhoto(
    val id: String,
    val uri: String,
    val filename: String,
    val size: Long,
    val creationTime: Long,
    val cameraKey: String
  ) {
    fun toWritableMap(): WritableMap = Arguments.createMap().apply {
      putString("id", id)
      putString("uri", uri)
      putString("filename", filename)
      putDouble("size", size.toDouble())
      putDouble("creationTime", creationTime.toDouble())
      putString("cameraKey", cameraKey)
    }
  }

  private val serverLock = Any()
  private val running = AtomicBoolean(false)
  private val receivedCounter = AtomicInteger(0)
  private val photoSequence = AtomicLong(0L)
  private val pendingPhotos = ConcurrentLinkedQueue<PendingFtpPhoto>()

  @Volatile private var port: Int = DEFAULT_PORT
  @Volatile private var configuredUsername: String = DEFAULT_USERNAME
  @Volatile private var configuredPassword: String = DEFAULT_PASSWORD
  @Volatile private var lastError: String? = null
  @Volatile private var lastFilename: String? = null
  @Volatile private var serverSocket: ServerSocket? = null
  @Volatile private var acceptThread: Thread? = null
  @Volatile private var clientPool: ExecutorService? = null
  @Volatile private var wifiLock: WifiManager.WifiLock? = null

  private val ftpRootDir: File by lazy {
    File(reactContext.cacheDir, "wifi_ftp_root").apply { mkdirs() }
  }
  private val ftpInboxDir: File by lazy {
    File(reactContext.cacheDir, "wifi_ftp_inbox").apply { mkdirs() }
  }
  private val ftpTempDir: File by lazy {
    File(reactContext.cacheDir, "wifi_ftp_tmp").apply { mkdirs() }
  }

  init {
    reactContext.addLifecycleEventListener(this)
  }

  override fun getName(): String = "ShotDropWifiFtp"

  override fun onHostResume() {
    if (running.get()) {
      emitStatusChanged()
    }
  }

  override fun onHostPause() {}

  override fun onHostDestroy() {
    stopInternal()
  }

  override fun invalidate() {
    super.invalidate()
    stopInternal()
    runCatching { reactContext.removeLifecycleEventListener(this) }
  }

  @ReactMethod
  fun addListener(eventName: String) {
    // Required by React Native NativeEventEmitter contract
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required by React Native NativeEventEmitter contract
  }

  @ReactMethod
  fun startServer(options: ReadableMap?, promise: Promise) {
    try {
      val requestedPort = if (options != null && options.hasKey("port")) {
        options.getInt("port").coerceIn(1024, 65535)
      } else {
        DEFAULT_PORT
      }
      val requestedUser = if (options != null && options.hasKey("username")) {
        options.getString("username")?.trim()?.ifEmpty { DEFAULT_USERNAME } ?: DEFAULT_USERNAME
      } else {
        DEFAULT_USERNAME
      }
      val requestedPass = if (options != null && options.hasKey("password")) {
        options.getString("password")?.trim()?.ifEmpty { DEFAULT_PASSWORD } ?: DEFAULT_PASSWORD
      } else {
        DEFAULT_PASSWORD
      }

      synchronized(serverLock) {
        if (
          running.get() &&
          port == requestedPort &&
          configuredUsername == requestedUser &&
          configuredPassword == requestedPass &&
          serverSocket?.isClosed == false
        ) {
          promise.resolve(buildStatusMap())
          return
        }

        stopInternal()

        port = requestedPort
        configuredUsername = requestedUser
        configuredPassword = requestedPass
        lastError = null

        val socket = ServerSocket().apply {
          reuseAddress = true
          bind(InetSocketAddress("0.0.0.0", requestedPort))
        }
        serverSocket = socket
        clientPool = Executors.newCachedThreadPool()
        running.set(true)
        acquireWifiLock()

        val loopThread = Thread(
          {
            Log.i(TAG, "Canon Wi-Fi FTP server listening on 0.0.0.0:$requestedPort")
            while (running.get() && !socket.isClosed) {
              try {
                val client = socket.accept()
                clientPool?.submit {
                  handleClientSession(client)
                }
              } catch (e: Exception) {
                if (running.get() && !socket.isClosed) {
                  Log.w(TAG, "Accept error: ${e.message}")
                }
              }
            }
          },
          "ShotDropWifiFtp-Accept"
        )
        loopThread.isDaemon = true
        acceptThread = loopThread
        loopThread.start()
      }

      emitStatusChanged()
      promise.resolve(buildStatusMap())
    } catch (e: Exception) {
      lastError = e.message ?: "Không khởi động được FTP server"
      stopInternal()
      emitStatusChanged()
      promise.resolve(buildStatusMap())
    }
  }

  @ReactMethod
  fun stopServer(promise: Promise) {
    stopInternal()
    emitStatusChanged()
    promise.resolve(buildStatusMap())
  }

  @ReactMethod
  fun getStatus(promise: Promise) {
    promise.resolve(buildStatusMap())
  }

  @ReactMethod
  fun drainPendingPhotos(promise: Promise) {
    val result = Arguments.createArray()
    while (true) {
      val item = pendingPhotos.poll() ?: break
      result.pushMap(item.toWritableMap())
    }
    promise.resolve(result)
  }

  @ReactMethod
  fun clearInbox(promise: Promise) {
    pendingPhotos.clear()
    receivedCounter.set(0)
    lastFilename = null
    runCatching {
      ftpRootDir.listFiles()?.forEach { it.deleteRecursively() }
      ftpTempDir.listFiles()?.forEach { it.deleteRecursively() }
      ftpInboxDir.listFiles()?.forEach { it.deleteRecursively() }
    }
    emitStatusChanged()
    promise.resolve(true)
  }

  private fun stopInternal() {
    synchronized(serverLock) {
      running.set(false)
      runCatching { serverSocket?.close() }
      serverSocket = null
      runCatching { acceptThread?.interrupt() }
      acceptThread = null
      runCatching { clientPool?.shutdownNow() }
      clientPool = null
      releaseWifiLock()
    }
  }

  private fun acquireWifiLock() {
    runCatching {
      if (wifiLock == null) {
        val wm = reactContext.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        wifiLock = wm?.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ShotDropVN:WifiFtpLock")
        wifiLock?.setReferenceCounted(false)
      }
      if (wifiLock?.isHeld == false) {
        wifiLock?.acquire()
      }
    }
  }

  private fun releaseWifiLock() {
    runCatching {
      if (wifiLock?.isHeld == true) {
        wifiLock?.release()
      }
    }
  }

  private fun resolveLocalEndpoints(): List<EndpointInfo> {
    val found = mutableListOf<EndpointInfo>()
    runCatching {
      val interfaces = NetworkInterface.getNetworkInterfaces() ?: return@runCatching
      while (interfaces.hasMoreElements()) {
        val iface = interfaces.nextElement()
        if (!iface.isUp || iface.isLoopback) continue
        val name = iface.name.lowercase(Locale.ROOT)
        // Skip cellular/VPN tunnels
        if (
          name.startsWith("rmnet") ||
          name.startsWith("ccmni") ||
          name.startsWith("tun") ||
          name.startsWith("ppp") ||
          name.startsWith("pdp") ||
          name.startsWith("dummy")
        ) {
          continue
        }

        val addrs = iface.inetAddresses
        while (addrs.hasMoreElements()) {
          val addr = addrs.nextElement()
          if (addr is Inet4Address && !addr.isLoopbackAddress && !addr.isLinkLocalAddress) {
            val host = addr.hostAddress ?: continue
            val hotspot =
              name.startsWith("ap") ||
              name.startsWith("swlan") ||
              name.startsWith("softap") ||
              name.contains("wlan1") ||
              host.startsWith("192.168.43.") ||
              host.endsWith(".1")
            found.add(EndpointInfo(ip = host, interfaceName = name, isHotspot = hotspot))
          }
        }
      }
    }

    return found.sortedWith(
      compareByDescending<EndpointInfo> { it.isHotspot }
        .thenByDescending { it.interfaceName.startsWith("wlan") }
        .thenBy { it.ip }
    )
  }

  private fun buildStatusMap(): WritableMap {
    val endpoints = resolveLocalEndpoints()
    val primary = endpoints.firstOrNull()
    val allIps = Arguments.createArray().apply {
      endpoints.forEach { pushString(it.ip) }
    }

    return Arguments.createMap().apply {
      putBoolean("running", running.get() && serverSocket?.isClosed == false)
      putInt("port", port)
      putString("username", configuredUsername)
      putString("password", configuredPassword)
      putString("primaryIp", primary?.ip)
      putArray("allIps", allIps)
      putBoolean("isHotspotLikely", primary?.isHotspot == true)
      putInt("receivedCount", receivedCounter.get())
      putString("lastFilename", lastFilename)
      putString("error", lastError)
    }
  }

  private fun emitEvent(eventName: String, params: WritableMap) {
    runCatching {
      if (reactContext.hasActiveReactInstance()) {
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(eventName, params)
      }
    }
  }

  private fun emitStatusChanged() {
    emitEvent(STATUS_CHANGED_EVENT, buildStatusMap())
  }

  private fun handleClientSession(controlSocket: Socket) {
    controlSocket.soTimeout = 120_000
    var pasvSocket: ServerSocket? = null
    var activePeerAddress: InetSocketAddress? = null
    var virtualCwd = "/"
    var pendingUsername: String? = null
    var authenticated = false
    var pendingRenameFrom: File? = null
    var restartOffset = 0L

    fun closePasvSocket() {
      runCatching { pasvSocket?.close() }
      pasvSocket = null
    }

    fun openDataConnection(): Socket? {
      val passive = pasvSocket
      if (passive != null) {
        return try {
          passive.soTimeout = 20_000
          passive.accept()
        } finally {
          closePasvSocket()
        }
      }

      val activeAddr = activePeerAddress
      if (activeAddr != null) {
        activePeerAddress = null
        return Socket().apply {
          connect(activeAddr, 10_000)
          soTimeout = 20_000
        }
      }

      return null
    }

    try {
      val reader = BufferedReader(InputStreamReader(controlSocket.getInputStream(), Charsets.UTF_8))
      val writer = BufferedWriter(OutputStreamWriter(controlSocket.getOutputStream(), Charsets.UTF_8))

      fun sendReply(line: String) {
        writer.write(line)
        writer.write("\r\n")
        writer.flush()
      }

      sendReply("220 ShotDropVN Canon Wi-Fi FTP Ready")

      while (running.get() && !controlSocket.isClosed) {
        val rawLine = reader.readLine() ?: break
        val trimmed = rawLine.trim()
        if (trimmed.isEmpty()) continue

        val spaceIdx = trimmed.indexOf(' ')
        val cmd = (if (spaceIdx >= 0) trimmed.substring(0, spaceIdx) else trimmed)
          .uppercase(Locale.ROOT)
        val arg = if (spaceIdx >= 0) trimmed.substring(spaceIdx + 1).trim() else ""

        when (cmd) {
          "USER" -> {
            pendingUsername = arg
            authenticated = false
            sendReply("331 Password required for ${arg.ifEmpty { configuredUsername }}")
          }

          "PASS" -> {
            val user = pendingUsername?.trim() ?: ""
            val isAnon =
              user.equals("anonymous", ignoreCase = true) ||
                user.equals("ftp", ignoreCase = true)
            val isValidUser =
              user == configuredUsername && arg == configuredPassword
            if (isAnon || isValidUser) {
              authenticated = true
              sendReply("230 Login successful")
            } else {
              authenticated = false
              sendReply("530 Login incorrect")
            }
          }

          "NOOP" -> sendReply("200 NOOP ok")
          "SYST" -> sendReply("215 UNIX Type: L8")
          "OPTS" -> sendReply("200 UTF8 mode enabled")
          "MODE" -> sendReply("200 Mode set")
          "STRU" -> sendReply("200 Structure set")
          "TYPE" -> sendReply("200 Type set to ${arg.ifEmpty { "I" }}")

          "FEAT" -> {
            writer.write("211-Features:\r\n")
            writer.write(" PASV\r\n")
            writer.write(" EPSV\r\n")
            writer.write(" SIZE\r\n")
            writer.write(" MDTM\r\n")
            writer.write(" UTF8\r\n")
            writer.write(" REST STREAM\r\n")
            writer.write("211 End\r\n")
            writer.flush()
          }

          "QUIT" -> {
            sendReply("221 Goodbye")
            break
          }

          else -> {
            if (!authenticated) {
              sendReply("530 Please login with USER and PASS")
              continue
            }

            when (cmd) {
              "PWD", "XPWD" -> {
                sendReply("257 \"$virtualCwd\" is current directory")
              }

              "CWD", "XCWD" -> {
                val nextVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetDir = resolveSafeFile(nextVirtual)
                if (targetDir == null) {
                  sendReply("550 Invalid directory path")
                } else {
                  if (!targetDir.exists()) {
                    targetDir.mkdirs()
                  }
                  if (targetDir.isDirectory) {
                    virtualCwd = nextVirtual
                    sendReply("250 Directory changed to $virtualCwd")
                  } else {
                    sendReply("550 Not a directory")
                  }
                }
              }

              "CDUP", "XCUP" -> {
                virtualCwd = parentVirtualPath(virtualCwd)
                sendReply("250 Directory changed to $virtualCwd")
              }

              "MKD", "XMKD" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetDir = resolveSafeFile(targetVirtual)
                if (targetDir == null) {
                  sendReply("550 Invalid directory path")
                } else if (targetDir.exists()) {
                  if (targetDir.isDirectory) {
                    sendReply("257 \"$targetVirtual\" already exists")
                  } else {
                    sendReply("550 File exists with same name")
                  }
                } else if (targetDir.mkdirs()) {
                  sendReply("257 \"$targetVirtual\" created")
                } else {
                  sendReply("550 Failed to create directory")
                }
              }

              "RMD", "XRMD" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetDir = resolveSafeFile(targetVirtual)
                if (targetDir != null && targetDir != ftpRootDir && targetDir.isDirectory && targetDir.delete()) {
                  sendReply("250 Directory removed")
                } else {
                  sendReply("550 Could not remove directory")
                }
              }

              "SIZE" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetFile = resolveSafeFile(targetVirtual)
                if (targetFile != null && targetFile.isFile) {
                  sendReply("213 ${targetFile.length()}")
                } else {
                  sendReply("550 File not found")
                }
              }

              "MDTM" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetFile = resolveSafeFile(targetVirtual)
                if (targetFile != null && targetFile.isFile) {
                  val fmt = SimpleDateFormat("yyyyMMddHHmmss", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                  }
                  sendReply("213 ${fmt.format(Date(targetFile.lastModified()))}")
                } else {
                  sendReply("550 File not found")
                }
              }

              "DELE" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val targetFile = resolveSafeFile(targetVirtual)
                if (targetFile != null && targetFile.isFile && targetFile.delete()) {
                  sendReply("250 Deleted")
                } else {
                  sendReply("550 Delete operation failed")
                }
              }

              "REST" -> {
                restartOffset = arg.toLongOrNull()?.coerceAtLeast(0L) ?: 0L
                sendReply("350 Restarting at $restartOffset")
              }

              "PASV" -> {
                closePasvSocket()
                activePeerAddress = null
                val bindIp = resolveControlLocalIpv4(controlSocket)
                if (bindIp == null) {
                  sendReply("425 Can't determine passive IPv4 address")
                } else {
                  val dataSrv = ServerSocket(0, 1, bindIp)
                  pasvSocket = dataSrv
                  val p = dataSrv.localPort
                  val bytes = bindIp.address
                  val h1 = bytes[0].toInt() and 0xFF
                  val h2 = bytes[1].toInt() and 0xFF
                  val h3 = bytes[2].toInt() and 0xFF
                  val h4 = bytes[3].toInt() and 0xFF
                  val p1 = (p shr 8) and 0xFF
                  val p2 = p and 0xFF
                  sendReply("227 Entering Passive Mode ($h1,$h2,$h3,$h4,$p1,$p2)")
                }
              }

              "EPSV" -> {
                closePasvSocket()
                activePeerAddress = null
                val bindIp = resolveControlLocalIpv4(controlSocket)
                val dataSrv = if (bindIp != null) {
                  ServerSocket(0, 1, bindIp)
                } else {
                  ServerSocket(0, 1)
                }
                pasvSocket = dataSrv
                sendReply("229 Entering Extended Passive Mode (|||${dataSrv.localPort}|)")
              }

              "PORT" -> {
                closePasvSocket()
                val parts = arg.split(',')
                if (parts.size == 6) {
                  val nums = parts.mapNotNull { it.trim().toIntOrNull() }
                  if (nums.size == 6 && nums.all { it in 0..255 }) {
                    val host = "${nums[0]}.${nums[1]}.${nums[2]}.${nums[3]}"
                    val peerPort = (nums[4] shl 8) + nums[5]
                    val peerMatchesControl = runCatching {
                      InetAddress.getByName(host) == controlSocket.inetAddress
                    }.getOrDefault(false)
                    if (!peerMatchesControl || peerPort <= 0) {
                      sendReply("504 PORT rejected: target IP must match control peer")
                    } else {
                      activePeerAddress = InetSocketAddress(host, peerPort)
                      sendReply("200 PORT command successful")
                    }
                  } else {
                    sendReply("501 Syntax error in PORT parameters")
                  }
                } else {
                  sendReply("501 Syntax error in PORT parameters")
                }
              }

              "LIST", "NLST", "MLSD" -> {
                val targetVirtual = if (arg.isNotEmpty() && !arg.startsWith("-")) {
                  normalizeVirtualPath(virtualCwd, arg)
                } else {
                  virtualCwd
                }
                val dir = resolveSafeFile(targetVirtual)
                if (dir == null || !dir.exists()) {
                  closePasvSocket()
                  sendReply("550 Directory not found")
                } else {
                  sendReply("150 Opening data connection for directory listing")
                  val dataSock = openDataConnection()
                  if (dataSock == null) {
                    sendReply("425 Can't open data connection")
                  } else {
                    try {
                      val entries = dir.listFiles()?.sortedBy { it.name } ?: emptyList()
                      val listOut = BufferedWriter(OutputStreamWriter(dataSock.getOutputStream(), Charsets.UTF_8))
                      val dateFmt = SimpleDateFormat("MMM dd HH:mm", Locale.US)
                      for (entry in entries) {
                        if (cmd == "NLST") {
                          listOut.write("${entry.name}\r\n")
                        } else {
                          val perms = if (entry.isDirectory) "drwxr-xr-x" else "-rw-r--r--"
                          val size = if (entry.isDirectory) 0L else entry.length()
                          val dt = dateFmt.format(Date(entry.lastModified()))
                          listOut.write("$perms 1 shotdrop shotdrop $size $dt ${entry.name}\r\n")
                        }
                      }
                      listOut.flush()
                    } finally {
                      runCatching { dataSock.close() }
                    }
                    sendReply("226 Transfer complete")
                  }
                }
              }

              "STOR", "APPE" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val destFile = resolveSafeFile(targetVirtual)
                val offsetToUse = if (cmd == "APPE") (destFile?.length() ?: 0L) else restartOffset
                restartOffset = 0L

                if (destFile == null || arg.isEmpty()) {
                  closePasvSocket()
                  sendReply("550 Invalid destination path")
                } else {
                  destFile.parentFile?.mkdirs()
                  sendReply("150 Opening binary mode data connection for ${destFile.name}")
                  val dataSock = openDataConnection()
                  if (dataSock == null) {
                    sendReply("425 Can't open data connection")
                  } else {
                    val tempFile = File(ftpTempDir, "upload_${System.nanoTime()}.part")
                    var ok = false
                    var sizeExceeded = false
                    var writtenBytes = 0L
                    try {
                      if (offsetToUse > MAX_FTP_UPLOAD_BYTES) {
                        sizeExceeded = true
                      } else {
                        if (offsetToUse > 0L && destFile.isFile && destFile.length() >= offsetToUse) {
                          FileInputStream(destFile).use { existingIn ->
                            FileOutputStream(tempFile).use { tempOut ->
                              val buf = ByteArray(64 * 1024)
                              var remaining = offsetToUse
                              while (remaining > 0) {
                                val toRead = minOf(buf.size.toLong(), remaining).toInt()
                                val read = existingIn.read(buf, 0, toRead)
                                if (read <= 0) break
                                tempOut.write(buf, 0, read)
                                remaining -= read
                              }
                            }
                          }
                        }

                        BufferedInputStream(dataSock.getInputStream(), 64 * 1024).use { dataIn ->
                          if (offsetToUse > 0L && tempFile.exists()) {
                            RandomAccessFile(tempFile, "rw").use { raf ->
                              raf.seek(offsetToUse)
                              val buf = ByteArray(64 * 1024)
                              while (true) {
                                val n = dataIn.read(buf)
                                if (n <= 0) break
                                if (offsetToUse + writtenBytes + n > MAX_FTP_UPLOAD_BYTES) {
                                  sizeExceeded = true
                                  break
                                }
                                raf.write(buf, 0, n)
                                writtenBytes += n
                              }
                            }
                          } else {
                            BufferedOutputStream(FileOutputStream(tempFile), 64 * 1024).use { out ->
                              val buf = ByteArray(64 * 1024)
                              while (true) {
                                val n = dataIn.read(buf)
                                if (n <= 0) break
                                if (writtenBytes + n > MAX_FTP_UPLOAD_BYTES) {
                                  sizeExceeded = true
                                  break
                                }
                                out.write(buf, 0, n)
                                writtenBytes += n
                              }
                              out.flush()
                            }
                          }
                        }

                        if (!sizeExceeded) {
                          if (destFile.exists()) {
                            destFile.delete()
                          }
                          if (!tempFile.renameTo(destFile)) {
                            tempFile.copyTo(destFile, overwrite = true)
                            tempFile.delete()
                          }
                          ok = true
                        } else {
                          tempFile.delete()
                        }
                      }
                    } catch (e: Exception) {
                      Log.w(TAG, "STOR error for ${destFile.name}: ${e.message}")
                      tempFile.delete()
                    } finally {
                      runCatching { dataSock.close() }
                    }

                    if (sizeExceeded) {
                      sendReply("452 Exceeded storage allocation (max 50MB)")
                    } else if (ok) {
                      sendReply("226 Transfer complete")
                      Log.i(TAG, "FTP received file: ${destFile.name} (${destFile.length()} bytes)")
                      if (isSupportedImageFile(destFile)) {
                        dispatchReceivedPhoto(destFile)
                      }
                    } else {
                      sendReply("426 Connection closed; transfer aborted")
                    }
                  }
                }
              }

              "RNFR" -> {
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val fromFile = resolveSafeFile(targetVirtual)
                if (fromFile != null && fromFile.exists()) {
                  pendingRenameFrom = fromFile
                  sendReply("350 Ready for RNTO")
                } else {
                  pendingRenameFrom = null
                  sendReply("550 Source file not found")
                }
              }

              "RNTO" -> {
                val fromFile = pendingRenameFrom
                pendingRenameFrom = null
                val targetVirtual = normalizeVirtualPath(virtualCwd, arg)
                val toFile = resolveSafeFile(targetVirtual)
                if (fromFile == null || toFile == null || !fromFile.exists()) {
                  sendReply("503 Bad sequence of commands or invalid path")
                } else {
                  toFile.parentFile?.mkdirs()
                  if (toFile.exists()) toFile.delete()
                  val renamed = fromFile.renameTo(toFile)
                  if (renamed) {
                    sendReply("250 Rename successful")
                    if (isSupportedImageFile(toFile)) {
                      dispatchReceivedPhoto(toFile)
                    }
                  } else {
                    sendReply("550 Rename failed")
                  }
                }
              }

              else -> sendReply("502 Command '$cmd' not implemented")
            }
          }
        }
      }
    } catch (e: Exception) {
      if (running.get()) {
        Log.d(TAG, "FTP client session ended: ${e.message}")
      }
    } finally {
      closePasvSocket()
      runCatching { controlSocket.close() }
    }
  }

  private fun resolveControlLocalIpv4(controlSocket: Socket): Inet4Address? {
    val local = controlSocket.localAddress
    if (local is Inet4Address) {
      return local
    }
    // Fall back to resolved local network IPv4 endpoint when dual-stack socket returns IPv6 wrapper
    val fallbackIp = resolveLocalEndpoints().firstOrNull()?.ip ?: return null
    return runCatching {
      InetAddress.getByName(fallbackIp) as? Inet4Address
    }.getOrNull()
  }

  private fun normalizeVirtualPath(cwd: String, rawArg: String): String {
    val cleanedArg = rawArg.trim().replace('\\', '/')
    val combined = if (cleanedArg.startsWith("/")) {
      cleanedArg
    } else if (cleanedArg.isEmpty()) {
      cwd
    } else if (cwd == "/") {
      "/$cleanedArg"
    } else {
      "$cwd/$cleanedArg"
    }

    val stack = mutableListOf<String>()
    for (segment in combined.split('/')) {
      when (segment) {
        "", "." -> Unit
        ".." -> if (stack.isNotEmpty()) stack.removeAt(stack.size - 1)
        else -> stack.add(segment)
      }
    }
    return if (stack.isEmpty()) "/" else "/${stack.joinToString("/")}"
  }

  private fun parentVirtualPath(cwd: String): String {
    if (cwd == "/") return "/"
    val idx = cwd.lastIndexOf('/')
    return if (idx <= 0) "/" else cwd.substring(0, idx)
  }

  private fun resolveSafeFile(virtualPath: String): File? {
    val relative = virtualPath.trimStart('/')
    val candidate = if (relative.isEmpty()) ftpRootDir else File(ftpRootDir, relative)
    val rootCanonical = ftpRootDir.canonicalFile
    val candidateCanonical = candidate.canonicalFile
    val rootPath = rootCanonical.path
    val candPath = candidateCanonical.path
    return if (candPath == rootPath || candPath.startsWith("$rootPath${File.separator}")) {
      candidateCanonical
    } else {
      null
    }
  }

  private fun isSupportedImageFile(file: File): Boolean {
    if (!file.isFile || file.length() < 128L) return false
    val lower = file.name.lowercase(Locale.ROOT)
    return lower.endsWith(".jpg") ||
      lower.endsWith(".jpeg") ||
      lower.endsWith(".png") ||
      lower.endsWith(".webp") ||
      lower.endsWith(".heic") ||
      lower.endsWith(".heif")
  }

  private fun dispatchReceivedPhoto(sourceFile: File) {
    try {
      val seq = photoSequence.incrementAndGet()
      val now = System.currentTimeMillis()
      val safeName = sourceFile.name.replace(Regex("[^a-zA-Z0-9._-]"), "_")
      val dispatchFile = File(ftpInboxDir, "${now}_${seq}_$safeName")
      sourceFile.copyTo(dispatchFile, overwrite = true)

      pruneOldFiles(ftpInboxDir, MAX_CACHED_DISPATCH_FILES)
      pruneOldFiles(ftpRootDir, MAX_CACHED_ROOT_FILES)

      val fileSize = dispatchFile.length()
      val photoId = "wifi-ftp-$now-$seq"
      val cameraKey = "ftp:${sourceFile.name.lowercase(Locale.ROOT)}#$fileSize"
      val uri = "file://${dispatchFile.absolutePath}"

      val photo = PendingFtpPhoto(
        id = photoId,
        uri = uri,
        filename = sourceFile.name,
        size = fileSize,
        creationTime = now,
        cameraKey = cameraKey
      )
      pendingPhotos.add(photo)
      receivedCounter.incrementAndGet()
      lastFilename = sourceFile.name

      emitEvent(PHOTO_RECEIVED_EVENT, photo.toWritableMap())
      emitStatusChanged()
    } catch (e: Exception) {
      Log.e(TAG, "Failed to dispatch received FTP photo: ${e.message}", e)
    }
  }

  private fun pruneOldFiles(dir: File, maxKeep: Int) {
    val files = dir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() } ?: return
    if (files.size > maxKeep) {
      files.drop(maxKeep).forEach { it.delete() }
    }
  }

  companion object {
    private const val TAG = "ShotDropWifiFtp"
    private const val DEFAULT_PORT = 2121
    private const val DEFAULT_USERNAME = "shotdrop"
    private const val DEFAULT_PASSWORD = "1234"
    private const val MAX_CACHED_DISPATCH_FILES = 120
    private const val MAX_CACHED_ROOT_FILES = 60
    private const val MAX_FTP_UPLOAD_BYTES = 50L * 1024L * 1024L
    const val PHOTO_RECEIVED_EVENT = "ShotDropWifiFtpPhotoReceived"
    const val STATUS_CHANGED_EVENT = "ShotDropWifiFtpStatusChanged"
  }
}
