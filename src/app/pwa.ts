/** Estado do PWA: uso offline, versão nova e instalação. */

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Evento do Chrome que permite oferecer a instalação por um botão próprio. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// O evento pode chegar antes de o React montar, então é guardado no módulo.
let installEvent: BeforeInstallPromptEvent | null = null
const installListeners = new Set<() => void>()

function setInstallEvent(event: BeforeInstallPromptEvent | null): void {
  installEvent = event
  for (const listener of installListeners) listener()
}

window.addEventListener('beforeinstallprompt', (event) => {
  setInstallEvent(event as BeforeInstallPromptEvent)
})
window.addEventListener('appinstalled', () => setInstallEvent(null))

function subscribeInstall(listener: () => void): () => void {
  installListeners.add(listener)
  return () => installListeners.delete(listener)
}

/**
 * - `ready`: o service worker está ativo e o app abre sem rede.
 * - `preparing`: ainda baixando os arquivos para uso offline.
 * - `dev`: servidor de desenvolvimento, sem service worker.
 * - `unsupported`: o navegador não tem service worker (ou a página não é HTTPS).
 */
export type OfflineStatus = 'ready' | 'preparing' | 'dev' | 'unsupported'

export interface PwaState {
  offline: OfflineStatus
  /** Há uma versão nova baixada, esperando o usuário aceitar. */
  needRefresh: boolean
  /** Troca para a versão nova e recarrega. */
  update: () => void
  /** O navegador ofereceu a instalação. */
  canInstall: boolean
  install: () => Promise<void>
  /** O app está rodando instalado, fora da aba do navegador. */
  standalone: boolean
}

export function usePwa(): PwaState {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  const supported = 'serviceWorker' in navigator
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (!supported || import.meta.env.DEV) return
    let cancelled = false
    // `ready` só resolve quando há um service worker ativo, o que só acontece
    // depois de todos os arquivos terem sido guardados.
    void navigator.serviceWorker.ready.then(() => {
      if (!cancelled) setActive(true)
    })
    return () => {
      cancelled = true
    }
  }, [supported])

  const canInstall = useSyncExternalStore(subscribeInstall, () => installEvent !== null)

  let offline: OfflineStatus = 'preparing'
  if (!supported) offline = 'unsupported'
  else if (import.meta.env.DEV) offline = 'dev'
  else if (active) offline = 'ready'

  return {
    offline,
    needRefresh,
    update: () => void updateServiceWorker(),
    canInstall,
    install: async () => {
      const event = installEvent
      if (!event) return
      await event.prompt()
      await event.userChoice
      setInstallEvent(null)
    },
    standalone: window.matchMedia('(display-mode: standalone)').matches,
  }
}
