// Fork (Conansgithub/orca): the terminal's "Text" menu item shows its output as plain text in TerminalTextViewHost,
// where the phone's own selection handles and copy work. Module-level so no screen has to pass it down.
let presenter: ((text: string | null) => void) | null = null

export function setTerminalTextPresenter(next: ((text: string | null) => void) | null): void {
  presenter = next
}

/** `null` closes the view; with no host mounted the request is dropped. */
export function presentTerminalText(text: string | null): void {
  presenter?.(text)
}
