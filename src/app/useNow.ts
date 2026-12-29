import { useSyncExternalStore } from 'react'

/**
 * A hora atual, para as telas que dependem do dia (semana, sequência de dias).
 * Atualiza a cada minuto e quando o app volta para a frente, para "hoje" não
 * ficar parado se o app atravessar a meia-noite aberto.
 */
let now = new Date()

function subscribe(onChange: () => void): () => void {
  const refresh = () => {
    now = new Date()
    onChange()
  }
  const interval = window.setInterval(refresh, 60_000)
  document.addEventListener('visibilitychange', refresh)
  return () => {
    window.clearInterval(interval)
    document.removeEventListener('visibilitychange', refresh)
  }
}

export function useNow(): Date {
  return useSyncExternalStore(subscribe, () => now)
}
