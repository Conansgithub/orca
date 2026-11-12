package expo.modules.orcamobilewebshell

import java.io.ByteArrayInputStream
import org.junit.Assert.assertEquals
import org.junit.Test

class MobileWebShellFileServerProxyTest {
  @Test
  fun entitySizeComesFromTheContentRangeTotal() {
    assertEquals(27613996L, loopbackEntitySize("bytes 1000-27613995/27613996", 27612996L))
    assertEquals(512L, loopbackEntitySize(null, 512L))
  }

  @Test
  fun aRangedBodyReportsTheFileSizeAndIgnoresWebViewsSkip() {
    // The server already started at byte 3 of a 10-byte file.
    val stream = LoopbackBodyStream(ByteArrayInputStream("3456789".toByteArray()), 10L, startsAtRange = true)
    assertEquals(10, stream.available())
    assertEquals(3L, stream.skip(3))
    assertEquals("3456789", stream.readBytes().toString(Charsets.UTF_8))
  }

  @Test
  fun aWholeBodyIsReallySkipped() {
    val stream = LoopbackBodyStream(ByteArrayInputStream("0123456789".toByteArray()), 10L, startsAtRange = false)
    assertEquals(3L, stream.skip(3))
    assertEquals("3456789", stream.readBytes().toString(Charsets.UTF_8))
  }
}
