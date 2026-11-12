// Fork (Conansgithub/orca): parse CSV/TSV for the table preview (quoted fields, "" escapes, newlines in quotes).
export const TABLE_MAX_ROWS = 200
export const TABLE_MAX_COLUMNS = 30

export function delimiterForPath(path: string): ',' | '\t' | null {
  const lower = path.toLowerCase()
  return lower.endsWith('.csv') ? ',' : lower.endsWith('.tsv') ? '\t' : null
}

export type DelimitedTable = { rows: string[][]; rowsCut: boolean; columnsCut: boolean }

export function parseDelimitedTable(text: string, delimiter: ',' | '\t'): DelimitedTable {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let rowsCut = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index++
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"' && field === '') {
      quoted = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') {
        index++
      }
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      if (rows.length === TABLE_MAX_ROWS) {
        rowsCut = index + 1 < text.length
        break
      }
    } else {
      field += char
    }
  }
  if (!rowsCut && (field !== '' || row.length > 0)) {
    row.push(field)
    rows.push(row)
  }
  const columnsCut = rows.some((cells) => cells.length > TABLE_MAX_COLUMNS)
  return {
    rows: columnsCut ? rows.map((cells) => cells.slice(0, TABLE_MAX_COLUMNS)) : rows,
    rowsCut,
    columnsCut
  }
}
