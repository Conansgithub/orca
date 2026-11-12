import { requireOptionalNativeModule, type EventSubscription } from 'expo-modules-core'

export type FileServerRequest = {
  id: string
  method: string
  /** The raw request target: path plus query, still percent-encoded. */
  target: string
  /** Lower-cased header names. */
  headers: Record<string, string>
}

export type OrcaFileServerModule = {
  /** Start once and return the loopback port; later calls return the same port. */
  start(): Promise<number>
  /** Status line and headers; false once the client has gone. */
  head(id: string, status: number, headers: Record<string, string>): Promise<boolean>
  /** Body bytes as base64; false once the client has gone. */
  write(id: string, base64: string): Promise<boolean>
  end(id: string): void
  addListener(event: 'onRequest', listener: (request: FileServerRequest) => void): EventSubscription
}

/** Null in a binary built before the module existed (and on iOS, which this fork does not ship). */
export const OrcaFileServer = requireOptionalNativeModule<OrcaFileServerModule>('OrcaFileServer')
