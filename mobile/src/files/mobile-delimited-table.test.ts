import { describe, expect, it } from 'vitest'
import { delimiterForPath, parseDelimitedTable, TABLE_MAX_ROWS } from './mobile-delimited-table'

describe('delimited table preview (fork)', () => {
  it('picks the delimiter from the extension', () => {
    expect(delimiterForPath('a/spend.CSV')).toBe(',')
    expect(delimiterForPath('b.tsv')).toBe('\t')
    expect(delimiterForPath('c.txt')).toBeNull()
  })

  it('handles quotes, escaped quotes, newlines in quotes and CRLF', () => {
    const table = parseDelimitedTable('a,b\r\n"x, y","say ""hi""\nthere"\n1,\n', ',')
    expect(table.rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nthere'],
      ['1', '']
    ])
    expect(table.rowsCut).toBe(false)
  })

  it('caps rows and reports the cut', () => {
    const text = Array.from({ length: TABLE_MAX_ROWS + 5 }, (_, i) => `${i},v`).join('\n')
    const table = parseDelimitedTable(text, ',')
    expect(table.rows).toHaveLength(TABLE_MAX_ROWS)
    expect(table.rowsCut).toBe(true)
  })
})
