// Fork (Conansgithub/orca): full-screen WebView for native.html.view, mounted once in the root layout.
// The WebView gets no onMessage/injected bridge, so the page cannot reach the app or the desktop connection.
// One screen for an HTML file: the live page by default, with its static render and source a tab away.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView, type WebViewNavigation } from 'react-native-webview'
import { ArrowLeft, MoreHorizontal, RotateCw, X } from 'lucide-react-native'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { NavBar } from '../components/nav-bar/NavBar'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { MobileFilePreviewSourceText } from '../files/preview/MobileFilePreviewSourceText'
import { filePreviewStylesSheet } from '../files/preview/mobile-file-preview-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing } from '../theme/mobile-theme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { NativeHtmlViewerMenu } from './NativeHtmlViewerMenu'
import {
  keepsHtmlNavigationInside,
  presentHtmlPage,
  resolveHtmlBackAction,
  setHtmlPagePresenter,
  type HtmlPage
} from './native-html-page'

type ViewerMode = 'page' | 'static' | 'source'

type NavState = {
  key: string
  mode: ViewerMode
  canGoBack: boolean
  url: string | null
  loading: boolean
}

export function NativeHtmlViewerHost() {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(filePreviewStylesSheet)
  const insets = useSafeAreaInsets()
  const { message: toast, showToast } = useTransientToast()
  const webViewRef = useRef<WebView>(null)
  const [page, setPage] = useState<HtmlPage | null>(null)
  // Kept per file, so the next file opens on its live page.
  const [chosen, setChosen] = useState<{ key: string; mode: ViewerMode } | null>(null)
  const [navState, setNavState] = useState<NavState | null>(null)
  const [sourceReload, setSourceReload] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sharing, setSharing] = useState(false)

  const mode: ViewerMode = chosen !== null && chosen.key === page?.key ? chosen.mode : 'page'
  useEffect(() => {
    setHtmlPagePresenter(setPage)
    return () => setHtmlPagePresenter(null)
  }, [])

  const pageKey = page?.key ?? null
  const uri = page?.status === 'ready' ? page.uri : null
  const source = useMemo(() => (uri === null ? null : { uri }), [uri])
  const sameNav = navState !== null && navState.key === pageKey && navState.mode === mode
  const canWebGoBack =
    page?.status === 'ready' && mode !== 'source' && sameNav && navState.canGoBack
  const webLoading = page?.status === 'ready' && mode !== 'source' && sameNav && navState.loading
  const currentUrl = sameNav && navState.url ? navState.url : uri

  const close = useCallback(() => {
    const onClose = page?.onClose
    setMenuOpen(false)
    presentHtmlPage(null)
    onClose?.()
  }, [page])

  const goBack = useCallback(() => {
    if (canWebGoBack) {
      webViewRef.current?.goBack()
    }
  }, [canWebGoBack])

  const handleRequestClose = useCallback(() => {
    const action = resolveHtmlBackAction({ menuOpen, mode, canWebGoBack })
    if (action === 'close-menu') {
      setMenuOpen(false)
      return
    }
    if (action === 'web-back') {
      webViewRef.current?.goBack()
      return
    }
    close()
  }, [canWebGoBack, close, menuOpen, mode])

  const refresh = useCallback(() => {
    if (!page || page.status === 'loading') {
      return
    }
    setMenuOpen(false)
    if (page.status === 'error') {
      page.reload?.()
      return
    }
    if (mode === 'source') {
      setSourceReload((count) => count + 1)
      return
    }
    webViewRef.current?.reload()
  }, [mode, page])

  const openInBrowser = useCallback(() => {
    if (!currentUrl) {
      return
    }
    void Linking.openURL(currentUrl).catch(() => {
      showToast(
        t('files.htmlViewer.openInBrowserFailed', "Couldn't open in browser. Try Share instead.")
      )
    })
  }, [currentUrl, showToast, t])

  const shareCurrent = useCallback(() => {
    if (page?.status !== 'ready' || !page.share || sharing) {
      return
    }
    setSharing(true)
    void page
      .share()
      .catch(() => {
        showToast(t('files.htmlViewer.shareFailed', "Couldn't share this file."))
      })
      .finally(() => setSharing(false))
  }, [page, sharing, showToast, t])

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

  const modeSegments = [
    { value: 'page' as const, label: t('files.htmlViewer.page', 'Page') },
    { value: 'static' as const, label: t('files.htmlViewer.static', 'Static') },
    { value: 'source' as const, label: t('files.htmlViewer.source', 'Source') }
  ]

  return (
    <Modal visible animationType="slide" onRequestClose={handleRequestClose}>
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <SafeAreaView style={styles.header} edges={['top']}>
          <NavBar
            leading={
              <>
                <NavBarButton
                  icon={X}
                  onPress={close}
                  accessibilityLabel={t('common.close', 'Close')}
                />
                <NavBarButton
                  icon={ArrowLeft}
                  onPress={goBack}
                  disabled={!canWebGoBack}
                  accessibilityLabel={t('files.htmlViewer.goBack', 'Back')}
                />
              </>
            }
            title={page.title}
            fileTitle
            refreshing={webLoading || sharing}
            trailing={
              <>
                <NavBarButton
                  icon={RotateCw}
                  onPress={refresh}
                  disabled={page.status === 'loading'}
                  busy={webLoading}
                  accessibilityLabel={t('files.htmlViewer.refresh', 'Refresh')}
                />
                <NavBarButton
                  icon={MoreHorizontal}
                  onPress={() => setMenuOpen((was) => !was)}
                  active={menuOpen}
                  disabled={page.status !== 'ready'}
                  accessibilityLabel={t('files.htmlViewer.moreActions', 'More actions')}
                />
              </>
            }
            accessory={
              page.status === 'ready' ? (
                <View style={styles.modeBar}>
                  <MobileSegmentedControl
                    segments={modeSegments}
                    selected={mode}
                    onSelect={(next) => {
                      setMenuOpen(false)
                      setChosen({ key: page.key, mode: next })
                    }}
                    fill
                    tabs
                    style={styles.modeSwitch}
                  />
                </View>
              ) : null
            }
          />
        </SafeAreaView>
        {page.status === 'error' ? (
          <Text style={{ margin: spacing.lg, color: colors.textPrimary, fontSize: 15 }}>
            {page.message}
          </Text>
        ) : !source || page.status !== 'ready' ? (
          <ActivityIndicator style={{ flex: 1 }} color={colors.textPrimary} />
        ) : mode === 'source' ? (
          <HtmlSource
            key={`${page.key}:${sourceReload}`}
            title={page.title}
            read={page.readSource}
          />
        ) : (
          <WebView
            ref={webViewRef}
            // Static is the same file with scripts off; remount so the setting takes.
            key={`${page.key}:${mode}`}
            style={{ flex: 1 }}
            source={source}
            originWhitelist={['*']}
            javaScriptEnabled={mode === 'page'}
            domStorageEnabled
            cacheEnabled={false}
            cacheMode="LOAD_NO_CACHE"
            mixedContentMode="always"
            allowsFullscreenVideo
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={onNavigate}
            onNavigationStateChange={(next) =>
              setNavState({
                key: page.key,
                mode,
                canGoBack: next.canGoBack,
                url: next.url || null,
                loading: next.loading
              })
            }
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator
                style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
                color={colors.textPrimary}
              />
            )}
          />
        )}
        <NativeHtmlViewerMenu
          visible={menuOpen && page.status === 'ready'}
          canShare={page.status === 'ready' && page.share !== undefined}
          sharing={sharing}
          onClose={() => setMenuOpen(false)}
          onOpenInBrowser={openInBrowser}
          onShare={shareCurrent}
        />
        <TransientToast message={toast} bottomInset={insets.bottom} />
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
