// Fork (Conansgithub/orca): full-screen WebView for native.html.view, mounted once in the root layout.
// The WebView gets no onMessage/injected bridge, so the page cannot reach the app or the desktop connection.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Linking, Modal, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation } from 'react-native-webview'
import { X } from 'lucide-react-native'
import { colors, spacing } from '../theme/mobile-theme'
import {
  keepsHtmlNavigationInside,
  NATIVE_HTML_BASE_URL,
  setHtmlPagePresenter,
  withMobileViewport,
  type HtmlPage
} from './native-html-page'

export function NativeHtmlViewerHost() {
  const [page, setPage] = useState<HtmlPage | null>(null)
  useEffect(() => {
    setHtmlPagePresenter(setPage)
    return () => setHtmlPagePresenter(null)
  }, [])
  const source = useMemo(
    () => (page ? { html: withMobileViewport(page.html), baseUrl: NATIVE_HTML_BASE_URL } : null),
    [page]
  )
  const onNavigate = useCallback((request: WebViewNavigation) => {
    if (keepsHtmlNavigationInside(request.url)) {
      return true
    }
    void Linking.openURL(request.url).catch(() => {})
    return false
  }, [])
  if (!page || !source) {
    return null
  }
  return (
    <Modal visible animationType="slide" onRequestClose={() => setPage(null)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bgBase }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: spacing.sm
          }}
        >
          <Pressable
            onPress={() => setPage(null)}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={12}
          >
            <X size={22} color={colors.textPrimary} />
          </Pressable>
          <Text numberOfLines={1} style={{ flex: 1, color: colors.textPrimary, fontSize: 16 }}>
            {page.title}
          </Text>
        </View>
        <WebView
          style={{ flex: 1 }}
          source={source}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          mixedContentMode="always"
          allowsFullscreenVideo
          setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={onNavigate}
        />
      </SafeAreaView>
    </Modal>
  )
}
