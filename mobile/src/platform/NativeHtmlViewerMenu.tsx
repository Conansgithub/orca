// Fork (Conansgithub/orca): in-modal pull-down menu for NativeHtmlViewerHost (avoids nested native Modals).
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ExternalLink, Share } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NAV_BAR_HEIGHT } from '../components/nav-bar/NavBar'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { feedback, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'

type Props = {
  visible: boolean
  canShare: boolean
  sharing: boolean
  onClose: () => void
  onOpenInBrowser: () => void
  onShare: () => void
}

export function NativeHtmlViewerMenu({
  visible,
  canShare,
  sharing,
  onClose,
  onOpenInBrowser,
  onShare
}: Props) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const insets = useSafeAreaInsets()
  if (!visible) {
    return null
  }
  const top = insets.top + NAV_BAR_HEIGHT + spacing.xs
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityLabel={t('components.pullDownMenu.close', 'Close menu')}
      />
      <View style={[styles.menu, { top, right: spacing.md }]} accessibilityRole="menu">
        <View style={styles.menuClip}>
          <Pressable
            onPress={() => {
              onClose()
              onOpenInBrowser()
            }}
            accessibilityRole="menuitem"
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
          >
            <Text style={styles.label} numberOfLines={1}>
              {t('files.htmlViewer.openInBrowser', 'Open in browser')}
            </Text>
            <ExternalLink size={17} color={colors.textPrimary} strokeWidth={2} />
          </Pressable>
          {canShare ? (
            <Pressable
              disabled={sharing}
              onPress={() => {
                onClose()
                onShare()
              }}
              accessibilityRole="menuitem"
              style={({ pressed }) => [
                styles.item,
                styles.itemDivider,
                pressed && styles.itemPressed,
                sharing && styles.itemDisabled
              ]}
            >
              <Text style={styles.label} numberOfLines={1}>
                {t('files.fileExplorerRowActions.share', 'Share')}
              </Text>
              <Share size={17} color={colors.textPrimary} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors, scheme) => ({
  menu: {
    position: 'absolute',
    minWidth: 210,
    maxWidth: 280,
    borderRadius: radii.surface,
    backgroundColor: colors.sheetGroup,
    shadowColor: '#000',
    shadowOpacity: scheme === 'dark' ? 0.45 : 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12
  },
  menuClip: {
    borderRadius: radii.surface,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.floatingCardBorder
  },
  item: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg
  },
  itemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator
  },
  itemPressed: {
    backgroundColor: colors.translucentFill
  },
  itemDisabled: {
    opacity: feedback.disabledOpacity
  },
  label: {
    ...type.rowTitle,
    color: colors.textPrimary,
    flexShrink: 1
  }
}))
