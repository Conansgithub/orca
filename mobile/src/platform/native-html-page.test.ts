import { describe, expect, it } from 'vitest'

import {
  keepsHtmlNavigationInside,
  NATIVE_HTML_BASE_URL,
  withMobileViewport
} from './native-html-page'

describe('native HTML viewer (fork)', () => {
  it('adds a phone viewport only when the page has none', () => {
    expect(withMobileViewport('<html><head><title>x</title></head></html>')).toBe(
      '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title></head></html>'
    )
    const own = '<head><meta name="viewport" content="width=500"></head>'
    expect(withMobileViewport(own)).toBe(own)
    expect(withMobileViewport('<p>bare</p>')).toMatch(/^<meta name="viewport"[^>]+><p>bare<\/p>$/)
  })

  it('keeps the document and its anchors inside, sends real links out', () => {
    expect(keepsHtmlNavigationInside(NATIVE_HTML_BASE_URL)).toBe(true)
    expect(keepsHtmlNavigationInside(`${NATIVE_HTML_BASE_URL}#section-2`)).toBe(true)
    expect(keepsHtmlNavigationInside('about:blank')).toBe(true)
    expect(
      keepsHtmlNavigationInside('https://github.com/Junxin-Dongfang/mortis-ui/issues/188')
    ).toBe(false)
    expect(keepsHtmlNavigationInside('mailto:a@b.c')).toBe(false)
  })
})
