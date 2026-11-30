// Fork (Conansgithub/orca): full-screen WebView for native.html.view, mounted once in the root layout.
// The WebView gets no onMessage/injected bridge, so the page cannot reach the app or the desktop connection.
// One screen for an HTML file: the live page by default, with its static render and source a tab away.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation } from 'react-native-webview'
import { X } from 'lucide-react-native'
import { MobileFilePreviewSourceText } from '../files/preview/MobileFilePreviewSourceText'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing } from '../theme/mobile-theme'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import {
  keepsHtmlNavigationInside,
  presentHtmlPage,
  setHtmlPagePresenter,
  type HtmlPage
} from './native-html-page'

type ViewerMode = 'page' | 'static' | 'source'

export function NativeHtmlViewerHost() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const [page, setPage] = useState<HtmlPage | null>(null)
  // Kept per file, so the next file opens on its live page.
  const [chosen, setChosen] = useState<{ key: string; mode: ViewerMode } | null>(null)
  const mode = chosen !== null && chosen.key === page?.key ? chosen.mode : 'page'
  useEffect(() => {
    setHtmlPagePresenter(setPage)
    return () => setHtmlPagePresenter(null)
  }, [])
  const uri = page?.status === 'ready' ? page.uri : null
  const source = useMemo(() => (uri === null ? null : { uri }), [uri])
  const close = useCallback(() => {
    const onClose = page?.onClose
    presentHtmlPage(null)
    onClose?.()
  }, [page])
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
            accessibilityLabel={t('common.close', 'Close')}
            hitSlop={12}
          >
            <X size={22} color={colors.textPrimary} />
          </Pressable>
          <Text numberOfLines={1} style={{ flex: 1, color: colors.textPrimary, fontSize: 16 }}>
            {page.title}
          </Text>
          {page.status === 'ready'
            ? (
                [
                  ['page', t('files.htmlViewer.page', 'Page')],
                  ['static', t('files.htmlViewer.static', 'Static')],
                  ['source', t('files.htmlViewer.source', 'Source')]
                ] as const
              ).map(([value, label]) => (
                <Pressable
                  key={value}
                  onPress={() => setChosen({ key: page.key, mode: value })}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === value }}
                  hitSlop={6}
                  style={{
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 4,
                    borderRadius: 6,
                    backgroundColor: mode === value ? colors.bgRaised : 'transparent'
                  }}
                >
                  <Text
                    style={{
                      color: mode === value ? colors.textPrimary : colors.textSecondary,
                      fontSize: 13
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))
            : null}
        </View>
        {page.status === 'error' ? (
          <Text style={{ margin: spacing.lg, color: colors.textPrimary, fontSize: 15 }}>
            {page.message}
          </Text>
        ) : !source || page.status !== 'ready' ? (
          <ActivityIndicator style={{ flex: 1 }} color={colors.textPrimary} />
        ) : mode === 'source' ? (
          <HtmlSource key={page.key} title={page.title} read={page.readSource} />
        ) : (
          <WebView
            // Static is the same file with scripts off; remount so the setting takes.
            key={mode}
            style={{ flex: 1 }}
            source={source}
            originWhitelist={['*']}
            javaScriptEnabled={mode === 'page'}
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

function HtmlSource({ title, read }: { title: string; read: () => Promise<string> }) {
  const colors = useMobileColors()
  const [text, setText] = useState<{ content: string } | { error: string } | null>(null)
  useEffect(() => {
    let live = true
    read().then(
      (content) => live && setText({ content }),
      (error: unknown) =>
        live && setText({ error: error instanceof Error ? error.message : String(error) })
    )
    return () => {
      live = false
    }
  }, [read])
  if (text === null) {
    return <ActivityIndicator style={{ flex: 1 }} color={colors.textPrimary} />
  }
  if ('error' in text) {
    return (
      <Text style={{ margin: spacing.lg, color: colors.textPrimary, fontSize: 15 }}>
        {text.error}
      </Text>
    )
  }
  return <MobileFilePreviewSourceText relativePath={title} content={text.content} />
}
