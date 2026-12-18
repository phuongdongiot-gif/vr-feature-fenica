import type { ModuleFederationRuntimePlugin } from '@module-federation/runtime'

export function createOfflineRemotePlugin(
  onError?: (id: string, err: unknown) => void
): ModuleFederationRuntimePlugin {
  return {
    name: 'vr-offline-remote-plugin',
    errorLoadRemote(args) {
      const id = (args as { id?: string }).id || 'unknown-remote'
      console.warn(`[MF Runtime] Remote unavailable: ${id}`, args.error)
      onError?.(id, args.error)
      return {
        default: () => null,
        Scene: () => null,
        Overlay: () => null,
        __offline: true,
        __remoteId: id,
      }
    },
  }
}
