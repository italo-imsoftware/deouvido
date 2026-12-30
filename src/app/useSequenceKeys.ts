import { useEffect } from 'react'
import { optionsAtDegree } from '../training/degreesExercise.ts'
import { chooseChord, eraseChord, selectSlot, type SequenceAnswer } from '../training/sequenceAnswer.ts'

/**
 * Teclado na fileira de acordes (SPEC, seção 12): o número é o grau, e apertar
 * de novo alterna entre os acordes desse grau; setas mudam de casa; Backspace
 * apaga. Espaço e Enter ficam com `useRoundKeys`.
 */
export function useSequenceKeys(
  answer: SequenceAnswer,
  options: readonly string[],
  enabled: boolean,
  onChange: (answer: SequenceAnswer) => void,
): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('input, textarea')) return
      if (event.key === 'ArrowRight') onChange(selectSlot(answer, answer.selected + 1))
      else if (event.key === 'ArrowLeft') onChange(selectSlot(answer, answer.selected - 1))
      else if (event.key === 'Backspace') onChange(eraseChord(answer))
      else if (/^[1-7]$/.test(event.key)) {
        const candidates = optionsAtDegree(options, Number(event.key))
        if (candidates.length === 0) return
        const current = answer.slots[answer.selected]
        const index = current ? candidates.indexOf(current) : -1
        onChange(chooseChord(answer, candidates[(index + 1) % candidates.length], false))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
