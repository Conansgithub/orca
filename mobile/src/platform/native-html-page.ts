// Fork (Conansgithub/orca): pure parts of the native HTML viewer, shared by the verb server and the UI host.
/**
 * `key` names the file; the viewer opens on `loading` at once, so a slow read never shows the in-page preview.
 * `onClose` runs when the user closes it (not when a screen leaves), e.g. to leave a screen that only held it.
 */
export type HtmlPage = {
  key: string
  title: string
  onClose?: () => void
  /** Re-runs the host load (e.g. after an error or to force a fresh session). */
  reload?: () => void
} & (
  | { status: 'loading' }
  | {
      status: 'ready'
      uri: string
      readSource: () => Promise<string>
      /** Downloads the HTML file from the host and presents the system share sheet. */
      share?: () => Promise<void>
    }
  | { status: 'error'; message: string }
)

let presenter: ((page: HtmlPage | null) => void) | null = null
let shown: HtmlPage | null = null

/** The mounted NativeHtmlViewerHost registers itself; with none mounted, opens are dropped. */
export function setHtmlPagePresenter(next: ((page: HtmlPage | null) => void) | null): void {
  presenter = next
  shown = null
}

/** `null` closes the viewer; the host closes through here too, so `shownHtmlPage` stays true. */
export function presentHtmlPage(page: HtmlPage | null): void {
  shown = presenter ? page : null
  presenter?.(page)
}

export function shownHtmlPage(): HtmlPage | null {
  return shown
}

/** Pages written for desktop browsers often omit the viewport tag and would lay out 980px wide. */
export function withMobileViewport(html: string): string {
  if (/<meta[^>]+name\s*=\s*["']?viewport/i.test(html)) {
    return html
  }
  const tag = '<meta name="viewport" content="width=device-width, initial-scale=1">'
  const head = /<head[^>]*>/i.exec(html)
  return head ? html.replace(head[0], head[0] + tag) : tag + html
}

/** Stay inside for the page's own origin (its files and anchors); everything else opens outside. */
export function keepsHtmlNavigationInside(url: string, pageUri: string): boolean {
  const origin = /^https?:\/\/[^/]+/i.exec(pageUri)?.[0]
  return (
    (origin !== undefined && (url === origin || url.startsWith(`${origin}/`))) ||
    /^(about|data|blob|javascript):/i.test(url)
  )
}

export type HtmlBackAction = 'close-menu' | 'web-back' | 'close-viewer'

/** Hardware Back closes the menu first, then walks WebView history, and closes the viewer at the root. */
export function resolveHtmlBackAction(state: {
  menuOpen: boolean
  mode: 'page' | 'static' | 'source'
  canWebGoBack: boolean
}): HtmlBackAction {
  if (state.menuOpen) {
    return 'close-menu'
  }
  if (state.mode !== 'source' && state.canWebGoBack) {
    return 'web-back'
  }
  return 'close-viewer'
}
