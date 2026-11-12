import { Platform, StyleSheet, type ViewStyle } from 'react-native'
import { EXPAND_LINE_BUTTON_WIDTH } from '../../../files/session-documents/mobile-code-line-display'
import { spacing, type } from '../../../theme/mobile-theme'
import { themedStyleSheet } from '../../../theme/themed-styles'

export const DIFF_LINE_SIGN_WIDTH = 14
// The code starts clear of the pinned gutter's edge, so a sideways scroll never slides it under the numbers.
export const DIFF_LINE_CODE_START_PADDING = spacing.xs
export const DIFF_LINE_CODE_END_PADDING = 10

// The page lets long lines run and the file scroll sideways under pinned cells (Kelvin's choice over wrapping).
const webPinned: ViewStyle =
  Platform.OS === 'web'
    ? {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: RN Web renders CSS sticky; this branch never reaches native.
        position: 'sticky' as ViewStyle['position'],
        zIndex: 1
      }
    : {}

// Use 18px lineHeight alone without padding/minHeight to match desktop diff density (STA-1239).
export const mobileDiffReviewLineStylesSheet = themedStyleSheet((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  addedRow: {
    backgroundColor: colors.diffAddedBg
  },
  deletedRow: {
    backgroundColor: colors.diffDeletedBg
  },
  // The same blue tint the composer gives a picked skill.
  selectedRow: {
    backgroundColor: colors.skillTokenSurface
  },
  pinned: {
    ...webPinned,
    backgroundColor: colors.bgBase
  },
  pinnedLeft: {
    left: 0
  },
  pinnedRight: {
    right: 0
  },
  // A hairline marks where the pinned column ends and the sliding code begins.
  gutter: {
    flex: 1,
    flexDirection: 'row',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.separator
  },
  lineNumber: {
    paddingRight: 6,
    textAlign: 'right',
    color: colors.diffLineNumber,
    ...type.codeDense
  },
  addedNumber: {
    color: colors.textPrimary,
    backgroundColor: colors.diffAddedGutter
  },
  deletedNumber: {
    color: colors.textPrimary,
    backgroundColor: colors.diffDeletedGutter
  },
  sign: {
    width: DIFF_LINE_SIGN_WIDTH,
    textAlign: 'center',
    color: colors.diffLineNumber,
    ...type.codeDense
  },
  addedSign: {
    color: colors.diffAddedSign
  },
  deletedSign: {
    color: colors.diffDeletedSign
  },
  code: {
    flex: 1,
    minWidth: 0,
    paddingLeft: DIFF_LINE_CODE_START_PADDING,
    paddingRight: DIFF_LINE_CODE_END_PADDING
  },
  trailingPinned: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  expandButton: {
    width: EXPAND_LINE_BUTTON_WIDTH,
    alignItems: 'center',
    justifyContent: 'center'
  },
  expandText: {
    ...type.codeDense,
    color: colors.syntaxComment
  },
  codePressed: {
    backgroundColor: colors.translucentFill
  },
  codeText: {
    ...(Platform.OS === 'web' ? { whiteSpace: 'pre' as const } : {}),
    ...type.codeDense,
    color: colors.textPrimary
  },
  // Fork: wrapped rows and half-width side-by-side cells break long lines rather than scroll sideways.
  wrappedCodeText: {
    ...(Platform.OS === 'web' ? { whiteSpace: 'pre-wrap' as const } : {}),
    flexShrink: 1
  },
  probe: {
    position: 'absolute',
    opacity: 0
  },
  notes: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  noteButton: {
    minWidth: 32,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center'
  },
  noteButtonPressed: {
    opacity: 0.72
  }
}))
