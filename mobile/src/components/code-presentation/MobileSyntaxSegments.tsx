import { Text, type TextStyle } from 'react-native'
import type {
  MobileSyntaxSegment,
  MobileSyntaxTokenKind
} from '../../files/session-documents/mobile-file-syntax'
import { themedStyleSheet, useThemedStyles, type ThemedStyles } from '../../theme/themed-styles'

export function MobileSyntaxSegments({
  segments,
  changedStyle
}: {
  segments: (MobileSyntaxSegment & { changed?: 'add' | 'delete' | boolean })[]
  changedStyle?: TextStyle
}) {
  const syntaxTokenStyles = useThemedStyles(syntaxTokenStylesSheet)
  const changedStyles = useThemedStyles(changedStylesSheet)
  // Keyed by where each run starts in the text, which no two runs share.
  let start = 0
  return (
    <>
      {segments.map((segment) => {
        const key = start
        start += segment.text.length
        const changed =
          segment.changed === true
            ? changedStyle
            : segment.changed === 'add'
              ? changedStyles.add
              : segment.changed === 'delete'
                ? changedStyles.delete
                : undefined
        return (
          <Text
            key={`${key}:${segment.kind}`}
            style={
              changed ? [syntaxTokenStyles[segment.kind], changed] : syntaxTokenStyles[segment.kind]
            }
          >
            {segment.text}
          </Text>
        )
      })}
    </>
  )
}

// Fork (Conansgithub/orca): the gutter tint, a step darker than the row, as desktop shades changed words.
const changedStylesSheet = themedStyleSheet((colors) => ({
  add: { backgroundColor: colors.diffAddedGutter },
  delete: { backgroundColor: colors.diffDeletedGutter }
}))

const syntaxTokenStylesSheet: ThemedStyles<Record<MobileSyntaxTokenKind, TextStyle>> =
  themedStyleSheet((colors) => ({
    plain: {
      color: colors.textPrimary
    },
    comment: {
      color: colors.syntaxComment
    },
    keyword: {
      color: colors.syntaxKeyword
    },
    string: {
      color: colors.syntaxString
    },
    number: {
      color: colors.syntaxNumber
    },
    type: {
      color: colors.syntaxType
    },
    function: {
      color: colors.syntaxFunction
    },
    variable: {
      color: colors.syntaxVariable
    },
    meta: {
      color: colors.syntaxMeta
    },
    tag: {
      color: colors.syntaxTag
    }
  }))
