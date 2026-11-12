import { Pressable, Text, View, type ViewStyle } from 'react-native'
import { UnfoldVertical } from 'lucide-react-native'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../../theme/themed-styles'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import { mobileDiffReviewStylesSheet } from './mobile-diff-review-screen-styles'

// Fork (Conansgithub/orca): the footer that reveals the next chunk of a big diff.
export function MobileDiffReviewShowMoreRow(props: {
  count: number
  gutterWidth: number
  viewportRow: ViewStyle
  onPress: () => void
}) {
  const styles = useThemedStyles(mobileDiffReviewStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  return (
    <Pressable
      style={({ pressed }) => [styles.foldRow, props.viewportRow, pressed && styles.buttonPressed]}
      onPress={props.onPress}
      accessibilityRole="button"
    >
      <View style={[styles.foldIcon, { width: props.gutterWidth }]}>
        <UnfoldVertical size={14} color={colors.diffFoldText} strokeWidth={2} />
      </View>
      <View style={styles.foldBody}>
        <Text style={styles.foldText}>
          {t('components.diffReviewBody.showMoreLines', 'Show next {{count}} lines', {
            count: props.count
          })}
        </Text>
      </View>
    </Pressable>
  )
}
