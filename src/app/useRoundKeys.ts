import { useEffect } from 'react'

interface RoundKeys {
  /** Espaço: tocar e pausar. */
  onSpace: () => void
  /** Enter: conferir e seguir. */
  onEnter: () => void
}

/**
 * Atalhos de teclado de uma rodada (SPEC, seção 12). Com o foco num botão ou
 * numa opção, a tecla vale para ele: é assim que se escolhe a resposta pelo
 * teclado.
 */
export function useRoundKeys({ onSpace, onEnter }: RoundKeys): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('button, a, input, textarea, summary')) return
      if (event.key === ' ') {
        event.preventDefault()
        onSpace()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        onEnter()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
