import type { TerminalDocumentScope } from '../document-scope'
import { notify } from '../host-bridge/host-notify'
import { getLineText } from '../viewport/cell-geometry'
import { cancelSelect } from './selection-mode'
import { repositionOverlay } from './selection-overlay'

export function startSelectionMenuButtons(scope: TerminalDocumentScope) {
  scope.btnCopy!.addEventListener('click', function (e) {
    e.preventDefault()
    e.stopPropagation()
    if (!scope.term) {
      return
    }
    const text = scope.term.getSelection ? scope.term.getSelection() : ''
    if (text && text.length > 0) {
      notify(scope, { type: 'selection', text: text })
    } else {
      cancelSelect(scope)
    }
  })
  // Fork (Conansgithub/orca): hand the whole buffer to the host as plain text, for the phone's own selection.
  scope.btnText?.addEventListener('click', function (e) {
    e.preventDefault()
    e.stopPropagation()
    if (!scope.term) {
      return
    }
    const buffer = scope.term.buffer.active
    const lines: string[] = []
    for (let row = 0; row < buffer.length; row++) {
      const text = getLineText(scope, row)
      // A soft-wrapped row continues the line above it, so a long command reads as one line.
      if (buffer.getLine(row)?.isWrapped && lines.length > 0) {
        lines[lines.length - 1] += text
      } else {
        lines.push(text)
      }
    }
    for (let i = 0; i < lines.length; i++) {
      lines[i] = lines[i].trimEnd()
    }
    while (lines.length > 0 && lines[lines.length - 1] === '') {
      lines.pop()
    }
    cancelSelect(scope)
    notify(scope, { type: 'text-view', text: lines.join('\n') })
  })
  scope.btnSelAll!.addEventListener('click', function (e) {
    e.preventDefault()
    e.stopPropagation()
    if (!scope.term) {
      return
    }
    try {
      scope.term.selectAll()
      const b = scope.term.buffer.active
      scope.sel = {
        anchor: { col: 0, row: 0 },
        focus: { col: scope.term.cols - 1, row: b.length - 1 },
        activeHandle: null
      }
      repositionOverlay(scope)
    } catch {}
  })
}
