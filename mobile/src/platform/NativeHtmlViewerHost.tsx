// Fork (Conansgithub/orca): full-screen WebView for native.html.view, mounted once in the root layout.
// The WebView gets no onMessage/injected bridge, so the page cannot reach the app or the desktop connection.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation } from 'react-native-webview'
import { X } from 'lucide-react-native'
import { colors, spacing } from '../theme/mobile-theme'
import {
  keepsHtmlNavigationInside,
  presentHtmlPage,
  setHtmlPagePresenter,
  type HtmlPage
} from './native-html-page'

export function NativeHtmlViewerHost() {
  const [page, setPage] = useState<HtmlPage | null>(null)
  useEffect(() => {
    setHtmlPagePresenter(setPage)
    return () => setHtmlPagePresenter(null)
  }, [])
  const uri = page?.status === 'ready' ? page.uri : null
  const source = useMemo(() => (uri === null ? null : { uri }), [uri])
  const close = useCallback(() => presentHtmlPage(null), [])
  const onNavigate = useCallback(
    (request: WebViewNavigation) => {
      if (uri !== null && keepsHtmlNavigationInside(request.url, uri)) {
        return true
      }
      void Linking.openURL(request.url).catch(() => {})
      return false
    },
    [uri]
  )
  if (!page) {
    return null
  }
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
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
            onPress={close}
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
        {page.status === 'error' ? (
          <Text style={{ margin: spacing.lg, color: colors.textPrimary, fontSize: 15 }}>
            {page.message}
          </Text>
        ) : !source ? (
          <ActivityIndicator style={{ flex: 1 }} color={colors.textPrimary} />
        ) : (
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
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator
                style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
                color={colors.textPrimary}
              />
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  )
}
