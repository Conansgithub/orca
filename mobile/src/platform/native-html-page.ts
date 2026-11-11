// Fork (Conansgithub/orca): pure parts of the native HTML viewer, shared by the verb server and the UI host.
export type HtmlPage = { html: string; title: string }

// Relative URLs resolve here and fail harmlessly; the file's own folder lives on the desktop.
export const NATIVE_HTML_BASE_URL = 'https://orca-file-preview.invalid/'

let presenter: ((page: HtmlPage | null) => void) | null = null

/** The mounted NativeHtmlViewerHost registers itself; with none mounted, opens are dropped. */
export function setHtmlPagePresenter(next: ((page: HtmlPage | null) => void) | null): void {
  presenter = next
}

export function presentHtmlPage(page: HtmlPage): void {
  presenter?.(page)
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

/** Stay on the page for its own document and in-page anchors; everything else opens outside. */
export function keepsHtmlNavigationInside(url: string): boolean {
  return url.startsWith(NATIVE_HTML_BASE_URL) || /^(about|data|blob|javascript):/i.test(url)
}
