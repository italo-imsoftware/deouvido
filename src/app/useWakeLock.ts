import { useEffect } from 'react'

/**
 * Mantém a tela acesa enquanto `active` for verdadeiro (Screen Wake Lock).
 * O navegador solta a trava quando o app vai para o fundo, então ela é pedida
 * de novo quando ele volta. Onde a API não existe, não faz nada.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return

    let lock: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const sentinel = await navigator.wakeLock.request('screen')
        if (cancelled) void sentinel.release()
        else lock = sentinel
      } catch {
        // Bateria fraca ou permissão negada: o exercício segue sem a trava.
      }
    }

    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [active])
}
