import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

export type SourceFullRead = { text: string } | 'loading' | { error: string }

/** Fork (Conansgithub/orca): toolbar for loading past the preview cap and toggling line wrap. */
export function MobileFilePreviewSourceBar({
  shownTruncated,
  canLoadFull,
  full,
  onLoadFull,
  wrap,
  onToggleWrap
}: {
  shownTruncated: boolean
  canLoadFull: boolean
  full: SourceFullRead | null
  onLoadFull: () => void
  wrap: boolean
  onToggleWrap: () => void
}) {
  const sourceStyles = useThemedStyles(sourceStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  return (
    <View style={sourceStyles.bar}>
      {shownTruncated && canLoadFull && full === null ? (
        <Pressable onPress={onLoadFull} accessibilityRole="button">
          <Text style={sourceStyles.action}>
            {t('files.filePreviewSourceText.loadFull', 'Load the full file')}
          </Text>
        </Pressable>
      ) : null}
      {full === 'loading' ? <ActivityIndicator color={colors.textSecondary} /> : null}
      {full !== null && typeof full === 'object' && 'error' in full ? (
        <Text style={sourceStyles.barText}>{full.error}</Text>
      ) : null}
      <Pressable
        onPress={onToggleWrap}
        accessibilityRole="switch"
        accessibilityState={{ checked: wrap }}
        style={sourceStyles.wrapToggle}
      >
        <Text style={sourceStyles.barText}>
          {wrap
            ? t('files.filePreviewSourceText.wrapOn', 'Wrap: on')
            : t('files.filePreviewSourceText.wrapOff', 'Wrap: off')}
        </Text>
      </Pressable>
    </View>
  )
}

const sourceStylesSheet = themedStyleSheet((colors) => ({
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs
  },
  wrapToggle: { marginLeft: 'auto' as const, paddingVertical: 4 },
  barText: { color: colors.textSecondary, fontSize: 12 },
  action: { color: colors.accentBlue, fontSize: 13 }
}))
