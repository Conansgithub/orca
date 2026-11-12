import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import { themedStyleSheet, useThemedStyles } from '../../../theme/themed-styles'
import type { ReviewDiffLine } from '../diff-state/mobile-diff-review-screen-model'
import { MobileDiffReviewLine } from './MobileDiffReviewLine'

type LineProps = ComponentProps<typeof MobileDiffReviewLine>
const NO_LINE_NOTES: LineProps['comments'] = []

// Fork (Conansgithub/orca): one row of the side-by-side view; notes attach to the new side only.
export function MobileDiffReviewSplitPair({
  left,
  right,
  rightComments,
  rightSelected,
  onSelectLine,
  ...shared
}: Pick<LineProps, 'language' | 'staleCommentIds' | 'numberWidth' | 'onEditNote'> & {
  left: ReviewDiffLine | null
  right: ReviewDiffLine | null
  rightComments: LineProps['comments']
  rightSelected: boolean
  onSelectLine?: LineProps['onSelectLine']
}) {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.row}>
      <View style={[styles.half, !left && styles.empty]}>
        {left ? (
          <MobileDiffReviewLine line={left} side="old" comments={NO_LINE_NOTES} {...shared} />
        ) : null}
      </View>
      <View style={[styles.half, styles.right, !right && styles.empty]}>
        {right ? (
          <MobileDiffReviewLine
            line={right}
            side="new"
            comments={rightComments}
            selected={rightSelected}
            {...(onSelectLine ? { onSelectLine } : {})}
            {...shared}
          />
        ) : null}
      </View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  half: { flex: 1, minWidth: 0 },
  right: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.borderSubtle },
  empty: { backgroundColor: colors.bgRaised }
}))
