// Fork (Conansgithub/orca): full-screen plain text of a terminal's buffer, mounted once per root layout.
import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Copy, X } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useClipboardWriter } from '../platform/clipboard/clipboard'
import { triggerError, triggerSuccess } from '../platform/haptics/haptics'
import { spacing, typography } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { presentTerminalText, setTerminalTextPresenter } from './terminal-text-view'

export function TerminalTextViewHost() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const clipboard = useClipboardWriter()
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    setTerminalTextPresenter(setText)
    return () => setTerminalTextPresenter(null)
  }, [])
  if (text === null) {
    return null
  }
  const close = () => presentTerminalText(null)
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgBase }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm
          }}
        >
          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('terminal.textView.close', 'Close')}
            hitSlop={12}
          >
            <X size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 16 }}>
            {t('terminal.textView.title', 'Terminal text')}
          </Text>
          <Pressable
            onPress={() => void clipboard.writeText(text).then(triggerSuccess, triggerError)}
            accessibilityRole="button"
            accessibilityLabel={t('terminal.textView.copyAll', 'Copy all')}
            hitSlop={12}
          >
            <Copy size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
        {/* Newest output is at the end, where a terminal is read from. */}
        <ScrollView
          ref={(view) => view?.scrollToEnd({ animated: false })}
          contentContainerStyle={{ padding: spacing.md }}
        >
          <Text
            selectable
            style={{
              color: colors.textPrimary,
              fontFamily: typography.monoFamily,
              fontSize: 12,
              lineHeight: 17
            }}
          >
            {text}
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}
