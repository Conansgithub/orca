// What kind of output a file is, from its extension, the folders it sits in and its name.
export const BOT_ITEM_OUTPUT_KINDS = [
  'design',
  'report',
  'handtest',
  'screenshot',
  'log',
  'pr',
  'link',
  'other'
] as const
export type BotItemOutputKind = (typeof BOT_ITEM_OUTPUT_KINDS)[number]

const IMAGE = /^(png|jpe?g|gif|webp|heic|bmp|tiff?|avif)$/
const DESIGN_EXT = /^(fig|sketch|excalidraw|svg|pen)$/
const LOG_EXT = /^(log|out|trace)$/

/** Words on a `-`, `_`, `.` or `/` boundary, so `report` matches `seg2-REPORT.md` but not `reporter.ts`. */
function has(text: string, words: string): boolean {
  return new RegExp(`(^|[-_./\\s])(${words})s?([-_./\\s]|\\d|$)`).test(text)
}

export function botItemOutputKind(path: string): BotItemOutputKind {
  const lower = path.toLowerCase().replaceAll('\\', '/')
  const name = lower.slice(lower.lastIndexOf('/') + 1)
  const dirs = lower.slice(0, lower.length - name.length)
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : ''
  if (IMAGE.test(ext)) {
    return 'screenshot'
  }
  if (LOG_EXT.test(ext) || has(name, 'log') || /日志/.test(name)) {
    return 'log'
  }
  // Evidence folders hold check output: plain text there reads as a log.
  if (ext === 'txt' && has(dirs, 'evidence|logs?|output')) {
    return 'log'
  }
  if (has(name, 'handtest|hand-test|manual-test|checklist') || /手测|清单/.test(name)) {
    return 'handtest'
  }
  if (
    has(name, 'report|review|summary|research|trial|result|findings|audit') ||
    /报告|总结|调查|评审|复核/.test(name)
  ) {
    return 'report'
  }
  if (
    DESIGN_EXT.test(ext) ||
    has(name, 'design|mock|mockup|wireframe|proto|prototype|plan|spec|details?|rfc') ||
    /设计|方案|原型/.test(name) ||
    has(dirs, 'design|designs|mockups?|prototypes?')
  ) {
    return 'design'
  }
  if (has(dirs, 'reports?|research|reviews?')) {
    return 'report'
  }
  if (/^html?$/.test(ext)) {
    return 'design'
  }
  return 'other'
}
