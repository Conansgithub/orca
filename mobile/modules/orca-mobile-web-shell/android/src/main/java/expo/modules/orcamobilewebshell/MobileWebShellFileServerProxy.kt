// Fork (Conansgithub/orca): the shell keeps blockNetworkLoads, so requests for the app's loopback file server
// (media and large images on per-file <32 hex>.localhost origins) are fetched here and handed back to WebView.
package expo.modules.orcamobilewebshell

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.FilterInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

private val LOOPBACK_FILE_SERVER_HOST = Regex("^[0-9a-f]{32}\\.localhost$")

internal fun isLoopbackFileServerUrl(url: android.net.Uri?): Boolean =
  url?.scheme == "http" && url.port > 0 && LOOPBACK_FILE_SERVER_HOST.matches(url.host ?: "")

/** Fetch from 127.0.0.1 with the token in a header (Host is not settable), passing Range through for media. */
internal fun proxyLoopbackFileServer(request: WebResourceRequest): WebResourceResponse? = try {
  val url = request.url
  val path = (url.encodedPath ?: "/") + (url.encodedQuery?.let { "?$it" } ?: "")
  val connection = URL("http", "127.0.0.1", url.port, path).openConnection() as HttpURLConnection
  connection.instanceFollowRedirects = false
  connection.setRequestProperty("X-Orca-File-Token", url.host!!.substringBefore('.'))
  request.requestHeaders.entries
    .firstOrNull { it.key.equals("Range", ignoreCase = true) }
    ?.let { connection.setRequestProperty("Range", it.value) }
  val status = connection.responseCode
  val type = connection.contentType ?: "application/octet-stream"
  // WebView sets Content-Length itself from the stream (see LoopbackBodyStream); a second, different one fails the load.
  val headers = connection.headerFields
    .filterKeys {
      it != null && !it.equals("Connection", ignoreCase = true) &&
        !it.equals("Content-Length", ignoreCase = true)
    }
    .mapKeys { it.key!! }
    .mapValues { it.value.joinToString(", ") }
  val body = if (status >= 400) {
    connection.errorStream ?: ByteArrayInputStream(ByteArray(0))
  } else {
    LoopbackBodyStream(
      connection.inputStream,
      loopbackEntitySize(connection.getHeaderField("Content-Range"), connection.contentLengthLong),
      startsAtRange = status == 206
    )
  }
  WebResourceResponse(
    type.substringBefore(';').trim(),
    Regex("charset=([^;]+)").find(type)?.groupValues?.get(1)?.trim(),
    status,
    connection.responseMessage?.takeIf { it.isNotBlank() } ?: "OK",
    headers,
    body
  )
} catch (_: Exception) {
  null
}

/** The whole file's size: the total of `Content-Range: bytes a-b/total`, else the body's own length. */
internal fun loopbackEntitySize(contentRange: String?, contentLength: Long): Long =
  contentRange?.substringAfterLast('/')?.trim()?.toLongOrNull() ?: contentLength

/**
 * WebView applies the request's Range to an intercepted stream itself: it takes available() as the size of the
 * whole file, sends end - start + 1 as Content-Length and skip()s to start. So before the first read this reports
 * the file size, and when the server already answered from start (206), the skip is a no-op.
 * shortcut: available() is an Int, so files over 2 GB report a wrong length; upgrade if such media matters.
 */
internal class LoopbackBodyStream(
  body: InputStream,
  private val entitySize: Long,
  private val startsAtRange: Boolean
) : FilterInputStream(body) {
  private var reading = false

  override fun available(): Int =
    if (reading) super.available() else entitySize.coerceIn(0, Int.MAX_VALUE.toLong()).toInt()

  override fun skip(n: Long): Long = if (!reading && startsAtRange) n else super.skip(n)

  override fun read(): Int {
    reading = true
    return super.read()
  }

  override fun read(b: ByteArray, off: Int, len: Int): Int {
    reading = true
    return super.read(b, off, len)
  }
}
