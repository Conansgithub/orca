package expo.modules.orcafileserver

import android.os.Bundle
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * Fork (Conansgithub/orca): a loopback HTTP/1.1 server whose responses JS writes. The phone has no HTTP
 * path to the desktop, only RPC, so WebViews and media players get real URLs here and JS answers each
 * request from files.stat/files.readChunk. One request per connection; JS checks the token in every URL.
 */
class OrcaFileServerModule : Module() {
  private class Exchange(val socket: Socket) {
    @Volatile var lastActivity = System.currentTimeMillis()
  }

  private var server: ServerSocket? = null
  private val exchanges = ConcurrentHashMap<String, Exchange>()
  private val ids = AtomicLong()
  private val workers = Executors.newCachedThreadPool()
  private val sweeper = Executors.newSingleThreadScheduledExecutor()

  override fun definition() = ModuleDefinition {
    Name("OrcaFileServer")
    Events("onRequest")

    AsyncFunction("start") { promise: Promise ->
      workers.execute {
        try {
          promise.resolve(start())
        } catch (error: Exception) {
          promise.reject("ERR_FILE_SERVER_START", error.message, error)
        }
      }
    }

    // Writes go to sockets on worker threads, so a slow player never blocks another request's response.
    AsyncFunction("head") { id: String, status: Int, headers: Map<String, String>, promise: Promise ->
      workers.execute { promise.resolve(head(id, status, headers)) }
    }

    AsyncFunction("write") { id: String, base64: String, promise: Promise ->
      workers.execute { promise.resolve(write(id, Base64.decode(base64, Base64.DEFAULT))) }
    }

    Function("end") { id: String -> close(id) }

    OnDestroy {
      server?.close()
      exchanges.keys.forEach(::close)
      sweeper.shutdownNow()
      workers.shutdownNow()
    }
  }

  @Synchronized
  private fun start(): Int {
    server?.let { if (!it.isClosed) return it.localPort }
    // Loopback only: other devices can never connect, and other apps still need the per-file token.
    val socket = ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"))
    server = socket
    Thread({ acceptLoop(socket) }, "orca-file-server").apply { isDaemon = true }.start()
    // A JS reload drops pending exchanges; close any socket idle for a minute.
    sweeper.scheduleWithFixedDelay({
      val cutoff = System.currentTimeMillis() - IDLE_MS
      exchanges.forEach { (id, exchange) -> if (exchange.lastActivity < cutoff) close(id) }
    }, IDLE_MS, IDLE_MS, TimeUnit.MILLISECONDS)
    return socket.localPort
  }

  private fun acceptLoop(socket: ServerSocket) {
    while (!socket.isClosed) {
      val client = try { socket.accept() } catch (_: Exception) { return }
      workers.execute { receive(client) }
    }
  }

  private fun receive(client: Socket) {
    try {
      client.soTimeout = HEADER_TIMEOUT_MS
      val head = readHead(client.getInputStream().buffered()) ?: return client.close()
      val lines = head.split("\r\n")
      val parts = lines.first().split(" ")
      if (parts.size < 3) return client.close()
      val headers = Bundle()
      for (line in lines.drop(1)) {
        val colon = line.indexOf(':')
        if (colon > 0) headers.putString(line.substring(0, colon).trim().lowercase(), line.substring(colon + 1).trim())
      }
      val id = ids.incrementAndGet().toString()
      client.soTimeout = 0
      exchanges[id] = Exchange(client)
      sendEvent("onRequest", Bundle().apply {
        putString("id", id)
        putString("method", parts[0])
        putString("target", parts[1])
        putBundle("headers", headers)
      })
    } catch (_: Exception) {
      try { client.close() } catch (_: Exception) {}
    }
  }

  private fun readHead(input: InputStream): String? {
    val bytes = ByteArrayOutputStream()
    var matched = 0
    val end = byteArrayOf(13, 10, 13, 10)
    while (bytes.size() < MAX_HEAD_BYTES) {
      val next = input.read()
      if (next < 0) return null
      bytes.write(next)
      matched = if (next.toByte() == end[matched]) matched + 1 else if (next == 13) 1 else 0
      if (matched == end.size) return bytes.toString(Charsets.ISO_8859_1.name()).trimEnd()
    }
    return null
  }

  private fun head(id: String, status: Int, headers: Map<String, String>): Boolean {
    val text = StringBuilder("HTTP/1.1 $status ${reason(status)}\r\n")
    headers.forEach { (name, value) -> text.append(name).append(": ").append(value).append("\r\n") }
    text.append("Connection: close\r\n\r\n")
    return write(id, text.toString().toByteArray(Charsets.ISO_8859_1))
  }

  private fun write(id: String, bytes: ByteArray): Boolean {
    val exchange = exchanges[id] ?: return false
    return try {
      exchange.socket.getOutputStream().write(bytes)
      exchange.lastActivity = System.currentTimeMillis()
      true
    } catch (_: Exception) {
      // The player seeked or the viewer closed; JS stops reading the file.
      close(id)
      false
    }
  }

  private fun close(id: String) {
    val exchange = exchanges.remove(id) ?: return
    try {
      exchange.socket.getOutputStream().flush()
      exchange.socket.close()
    } catch (_: Exception) {}
  }

  private fun reason(status: Int) = when (status) {
    200 -> "OK"
    206 -> "Partial Content"
    304 -> "Not Modified"
    400 -> "Bad Request"
    403 -> "Forbidden"
    404 -> "Not Found"
    416 -> "Range Not Satisfiable"
    else -> "Error"
  }

  private companion object {
    const val MAX_HEAD_BYTES = 16 * 1024
    const val HEADER_TIMEOUT_MS = 10_000
    const val IDLE_MS = 60_000L
  }
}
