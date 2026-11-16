import { describe, expect, it } from 'vitest'
import {
  MOBILE_FILE_READ_MAX_BYTES,
  MOBILE_RENDERED_MARKUP_READ_MAX_BYTES,
  mobileFileReadMaxBytes
} from './file-preview-budget'
import { truncateMobileFilePreview } from '../terminal/artifacts/artifact-integrity'
import { REMOTE_RPC_MAX_CONTENT_BYTES } from '../../../shared/remote-runtime/rpc/remote-rpc-content-budget'

describe('mobile read cap for rendered markup (fork)', () => {
  it('gives HTML and SVG more room than source text, under the RPC ceiling', () => {
    expect(mobileFileReadMaxBytes('research/plan.packed.html')).toBe(
      MOBILE_RENDERED_MARKUP_READ_MAX_BYTES
    )
    expect(mobileFileReadMaxBytes('a/B.HTM')).toBe(MOBILE_RENDERED_MARKUP_READ_MAX_BYTES)
    expect(mobileFileReadMaxBytes('icon.svg')).toBe(MOBILE_RENDERED_MARKUP_READ_MAX_BYTES)
    expect(mobileFileReadMaxBytes('src/app.ts')).toBe(MOBILE_FILE_READ_MAX_BYTES)
    // JSON escaping can grow markup; leave headroom below the transport ceiling.
    expect(MOBILE_RENDERED_MARKUP_READ_MAX_BYTES * 1.5).toBeLessThan(REMOTE_RPC_MAX_CONTENT_BYTES)
  })

  it('keeps a 690 KB page whole under the markup cap, truncates it under the text cap', () => {
    const page = 'x'.repeat(690 * 1024)
    expect(truncateMobileFilePreview(page, MOBILE_RENDERED_MARKUP_READ_MAX_BYTES).truncated).toBe(
      false
    )
    expect(truncateMobileFilePreview(page).truncated).toBe(true)
  })
})
