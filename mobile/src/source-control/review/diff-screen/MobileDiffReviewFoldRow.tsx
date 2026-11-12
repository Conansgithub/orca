import { Pressable, Text, View, type ViewStyle } from 'react-native'
import { UnfoldVertical } from 'lucide-react-native'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../../theme/themed-styles'
import { mobileDiffReviewStylesSheet } from './mobile-diff-review-screen-styles'

export function MobileDiffReviewFoldRow({
  hiddenCount,
  enclosingLine,
  gutterWidth,
  viewportRow,
  onPress
}: {
  hiddenCount: number
  enclosingLine?: string | null
  gutterWidth: number
  viewportRow: ViewStyle
  onPress: () => void
}) {
  const styles = useThemedStyles(mobileDiffReviewStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()

  return (
    <Pressable
      style={({ pressed }) => [styles.foldRow, viewportRow, pressed && styles.buttonPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t(
        'components.diffReviewBody.showUnchangedLines',
        'Show {{count}} unchanged lines',
        { count: hiddenCount }
      )}
    >
      <View style={[styles.foldIcon, { width: gutterWidth }]}>
        <UnfoldVertical size={14} color={colors.diffFoldText} strokeWidth={2} />
      </View>
      <View style={styles.foldBody}>
        <Text style={styles.foldText}>
          {hiddenCount === 1
            ? t('components.diffReviewBody.unchangedLines_one', '{{count}} unchanged line', {
                count: hiddenCount
              })
            : t('components.diffReviewBody.unchangedLines_other', '{{count}} unchanged lines', {
                count: hiddenCount
              })}
        </Text>
        {enclosingLine ? (
          <Text style={styles.foldContext} numberOfLines={1}>
            {enclosingLine}
          </Text>
        ) : null}
      </View>
    </Pressable>
  )
}
