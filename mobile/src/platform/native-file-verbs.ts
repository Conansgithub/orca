// Fork (Conansgithub/orca): the phone-side file verbs (full HTML viewer), served ahead of the shell's device verbs.
import { useNativeDeviceVerbs, type NativeDeviceVerb } from './use-native-device-verbs'
import { useNativeHtmlViewer } from './native-html-view'

type NativeFileVerb = 'native.html.view'

export function useNativeFileVerbs(
  sessionId: string | null,
  hostId: string,
  reportsSkippedMedia: boolean
): (verb: NativeDeviceVerb | NativeFileVerb, params: unknown) => Promise<unknown> {
  const serveDeviceVerb = useNativeDeviceVerbs(sessionId, hostId, reportsSkippedMedia)
  const serveHtmlView = useNativeHtmlViewer(hostId, sessionId)
  return (verb, params) =>
    verb === 'native.html.view' ? serveHtmlView(params) : serveDeviceVerb(verb, params)
}
