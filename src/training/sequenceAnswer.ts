/**
 * O que o usuário vai marcando numa fileira de acordes. Fechada: o número de
 * casas é o da parte. Aberta: a fileira cresce a cada acorde, e a casa depois
 * da última ("+") é onde entra o próximo.
 */

export interface SequenceAnswer {
  open: boolean
  slots: ReadonlyArray<string | null>
  /** Casa escolhida. Na fileira aberta vai até `slots.length`, a casa "+". */
  selected: number
}

/** `count` nulo: fileira aberta. */
export function emptyAnswer(count: number | null): SequenceAnswer {
  return { open: count === null, slots: count === null ? [] : new Array<null>(count).fill(null), selected: 0 }
}

function lastIndex(answer: Pick<SequenceAnswer, 'open' | 'slots'>): number {
  return Math.max(0, answer.open ? answer.slots.length : answer.slots.length - 1)
}

export function selectSlot(answer: SequenceAnswer, index: number): SequenceAnswer {
  return { ...answer, selected: Math.min(lastIndex(answer), Math.max(0, index)) }
}

/** A casa vazia seguinte; sem nenhuma, a "+" na fileira aberta ou a mesma casa na fechada. */
function nextEmpty(answer: SequenceAnswer): number {
  const after = answer.slots.findIndex((slot, index) => slot === null && index > answer.selected)
  if (after >= 0) return after
  const first = answer.slots.indexOf(null)
  if (first >= 0) return first
  return answer.open ? answer.slots.length : answer.selected
}

/**
 * Marca o acorde na casa escolhida. Com `advance`, passa para a próxima casa
 * vazia; sem, fica nela (o teclado alterna entre acordes do mesmo grau).
 */
export function chooseChord(answer: SequenceAnswer, degree: string, advance = true): SequenceAnswer {
  const slots =
    answer.selected >= answer.slots.length
      ? [...answer.slots, degree]
      : answer.slots.map((slot, index) => (index === answer.selected ? degree : slot))
  const next = { ...answer, slots }
  return advance ? { ...next, selected: nextEmpty(next) } : next
}

/** Apaga o acorde da casa escolhida; numa casa vazia, o anterior. */
export function eraseChord(answer: SequenceAnswer): SequenceAnswer {
  if (answer.open) {
    const index = answer.selected < answer.slots.length ? answer.selected : answer.slots.length - 1
    if (index < 0) return answer
    const slots = answer.slots.filter((_, position) => position !== index)
    return { ...answer, slots, selected: answer.selected < answer.slots.length ? index : slots.length }
  }
  const index = answer.slots[answer.selected] === null && answer.selected > 0 ? answer.selected - 1 : answer.selected
  return { ...answer, slots: answer.slots.map((slot, position) => (position === index ? null : slot)), selected: index }
}

/** Abre uma casa vazia antes da escolhida: o acorde que ficou faltando no meio. */
export function insertSlot(answer: SequenceAnswer): SequenceAnswer {
  if (!answer.open || answer.selected >= answer.slots.length) return answer
  return { ...answer, slots: [...answer.slots.slice(0, answer.selected), null, ...answer.slots.slice(answer.selected)] }
}

/** Pronta para conferir: nenhuma casa vazia e pelo menos um acorde. */
export function isComplete(answer: SequenceAnswer): boolean {
  return answer.slots.length > 0 && answer.slots.every((slot) => slot !== null)
}

export function answeredChords(answer: SequenceAnswer): string[] {
  return answer.slots.filter((slot) => slot !== null)
}
