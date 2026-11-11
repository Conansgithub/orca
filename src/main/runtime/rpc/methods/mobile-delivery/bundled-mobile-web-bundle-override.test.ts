import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  loadBundledMobileWebBundle,
  MOBILE_WEB_OVERRIDE_DIRNAME
} from './bundled-mobile-web-bundle'
import {
  installMobileWebBundleAppPath,
  writeSyntheticMobileWebBundle
} from './mobile-web-bundle.test-fixture'

let scratch: string

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'orca-mobile-web-override-'))
  // The fixture answers userData with the same scratch directory.
  installMobileWebBundleAppPath(scratch)
})

afterEach(() => rmSync(scratch, { recursive: true, force: true }))

describe('hot-swapped mobile web bundle (fork)', () => {
  it('serves the override over the install and picks up a replaced manifest without a restart', async () => {
    const installed = writeSyntheticMobileWebBundle(join(scratch, 'out', 'mobile-web'), 1)
    expect((await loadBundledMobileWebBundle())?.manifest.buildId).toBe(installed.buildId)

    const override = join(scratch, MOBILE_WEB_OVERRIDE_DIRNAME)
    const first = writeSyntheticMobileWebBundle(override, 2)
    expect((await loadBundledMobileWebBundle())?.manifest.buildId).toBe(first.buildId)

    const second = writeSyntheticMobileWebBundle(override, 3)
    expect((await loadBundledMobileWebBundle())?.manifest.buildId).toBe(second.buildId)

    rmSync(override, { recursive: true })
    expect((await loadBundledMobileWebBundle())?.manifest.buildId).toBe(installed.buildId)
  })
})
