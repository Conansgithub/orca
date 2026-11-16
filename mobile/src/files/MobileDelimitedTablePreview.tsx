// Fork (Conansgithub/orca): CSV/TSV files open as a table, with the source one tab away.
import { useMemo, useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  MobilePreviewSourceTabs,
  type MobilePreviewMode
} from './preview/documents/MobilePreviewSourceTabs'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { colors, spacing, typography } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'
import { useMobileColorScheme } from '../theme/use-mobile-color-scheme'
import { parseDelimitedTable, TABLE_MAX_COLUMNS, TABLE_MAX_ROWS } from './mobile-delimited-table'

const CELL_WIDTH = 132

export function MobileDelimitedTablePreview({
  content,
  delimiter,
  renderSource
}: {
  content: string
  delimiter: ',' | '\t'
  renderSource: () => ReactNode
}) {
  useMobileColorScheme()
  const t = useMobileTranslation()
  const [mode, setMode] = useState<MobilePreviewMode>('preview')
  const table = useMemo(() => parseDelimitedTable(content, delimiter), [content, delimiter])
  const columns = Math.max(0, ...table.rows.map((row) => row.length))
  return (
    <View style={styles.container}>
      <MobilePreviewSourceTabs
        mode={mode}
        onModeChange={setMode}
        previewLabel={t('files.delimitedTable.showTable', 'Show as table')}
        sourceLabel={t('files.delimitedTable.showSource', 'Show source')}
      />
      {mode === 'source' ? (
        renderSource()
      ) : (
        <ScrollView style={tableStyles.scroll}>
          {table.rowsCut || table.columnsCut ? (
            <Text style={tableStyles.note}>
              {t(
                'files.delimitedTable.cut',
                'Showing the first {{rows}} rows and {{columns}} columns. Open the source for the rest.',
                { rows: TABLE_MAX_ROWS, columns: TABLE_MAX_COLUMNS }
              )}
            </Text>
          ) : null}
          <ScrollView horizontal>
            <View>
              {table.rows.map((row, rowIndex) => (
                <View
                  key={rowIndex}
                  style={[tableStyles.row, rowIndex === 0 ? tableStyles.header : null]}
                >
                  {Array.from({ length: columns }, (_, column) => (
                    <Text
                      key={column}
                      selectable
                      numberOfLines={4}
                      style={[tableStyles.cell, rowIndex === 0 ? tableStyles.headerText : null]}
                    >
                      {row[column] ?? ''}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({ container: { flex: 1 } })

const tableStyles = themedStyleSheet(() => ({
  scroll: { flex: 1, backgroundColor: colors.bgBase },
  note: { color: colors.textSecondary, fontSize: 12, padding: spacing.md },
  row: {
    flexDirection: 'row' as const,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle
  },
  header: { backgroundColor: colors.bgRaised },
  cell: {
    width: CELL_WIDTH,
    paddingHorizontal: 8,
    paddingVertical: 6,
    color: colors.textPrimary,
    fontFamily: typography.monoFamily,
    fontSize: 12
  },
  headerText: { fontWeight: '600' as const }
}))
