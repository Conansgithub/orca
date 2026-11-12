import { describe, expect, it } from 'vitest'

import { keepsHtmlNavigationInside, withMobileViewport } from './native-html-page'

describe('native HTML viewer (fork)', () => {
  it('adds a phone viewport only when the page has none', () => {
    expect(withMobileViewport('<html><head><title>x</title></head></html>')).toBe(
      '<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>x</title></head></html>'
    )
    const own = '<head><meta name="viewport" content="width=500"></head>'
    expect(withMobileViewport(own)).toBe(own)
    expect(withMobileViewport('<p>bare</p>')).toMatch(/^<meta name="viewport"[^>]+><p>bare<\/p>$/)
  })

  it('keeps the page origin and its anchors inside, sends real links out', () => {
    const page = `http://${'ab'.repeat(16)}.localhost:4000/research/plan.html`
    expect(keepsHtmlNavigationInside(`${page}#section-2`, page)).toBe(true)
    expect(keepsHtmlNavigationInside(page.replace('plan.html', 'other.html'), page)).toBe(true)
    expect(keepsHtmlNavigationInside('about:blank', page)).toBe(true)
    // Another file's origin is another token: it opens outside like any link.
    expect(keepsHtmlNavigationInside(`http://${'cd'.repeat(16)}.localhost:4000/x.html`, page)).toBe(
      false
    )
    expect(
      keepsHtmlNavigationInside('https://github.com/Junxin-Dongfang/mortis-ui/issues/188', page)
    ).toBe(false)
    expect(keepsHtmlNavigationInside('mailto:a@b.c', page)).toBe(false)
  })
})
