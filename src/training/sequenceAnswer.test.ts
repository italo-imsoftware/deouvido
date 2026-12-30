import { describe, expect, it } from 'vitest'
import {
  answeredChords,
  chooseChord,
  emptyAnswer,
  eraseChord,
  insertSlot,
  isComplete,
  selectSlot,
  type SequenceAnswer,
} from './sequenceAnswer.ts'

/** "I V7 [_] IV": a casa escolhida entre colchetes, a vazia como "_" e a "+" no fim da aberta. */
function show(answer: SequenceAnswer): string {
  const cells = [...answer.slots.map((slot) => slot ?? '_'), ...(answer.open ? ['+'] : [])]
  return cells.map((cell, index) => (index === answer.selected ? `[${cell}]` : cell)).join(' ')
}
const fill = (answer: SequenceAnswer, ...degrees: string[]) => degrees.reduce((state, degree) => chooseChord(state, degree), answer)

describe('fileira fechada (a parte diz quantos acordes tem)', () => {
  it('marca e passa para a próxima casa vazia', () => {
    let answer = emptyAnswer(4)
    expect(show(answer)).toBe('[_] _ _ _')
    answer = fill(answer, 'I', 'VIm')
    expect(show(answer)).toBe('I VIm [_] _')
    answer = fill(selectSlot(answer, 3), 'V7')
    expect(show(answer)).toBe('I VIm [_] V7')
    expect(isComplete(answer)).toBe(false)
    answer = fill(answer, 'IIm')
    expect(isComplete(answer)).toBe(true)
    expect(answeredChords(answer)).toEqual(['I', 'VIm', 'IIm', 'V7'])
  })

  it('apagar limpa a casa escolhida; numa vazia, a anterior', () => {
    let answer = fill(emptyAnswer(3), 'I', 'IV')
    expect(show(answer)).toBe('I IV [_]')
    answer = eraseChord(answer)
    expect(show(answer)).toBe('I [_] _')
    answer = eraseChord(selectSlot(fill(answer, 'V7'), 0))
    expect(show(answer)).toBe('[_] V7 _')
    expect(show(eraseChord(emptyAnswer(2)))).toBe('[_] _')
  })

  it('a escolha não sai da fileira, e não há casa para abrir', () => {
    expect(selectSlot(emptyAnswer(3), 9).selected).toBe(2)
    expect(selectSlot(emptyAnswer(3), -1).selected).toBe(0)
    expect(insertSlot(emptyAnswer(3)).slots).toHaveLength(3)
  })
})

describe('fileira aberta (sem dizer quantos são)', () => {
  it('cresce a cada acorde', () => {
    let answer = emptyAnswer(null)
    expect(show(answer)).toBe('[+]')
    expect(isComplete(answer)).toBe(false)
    answer = fill(answer, 'I', 'IV', 'V7')
    expect(show(answer)).toBe('I IV V7 [+]')
    expect(isComplete(answer)).toBe(true)
  })

  it('trocar um acorde do meio volta para o fim', () => {
    const answer = fill(selectSlot(fill(emptyAnswer(null), 'I', 'IV', 'V7'), 1), 'IIm')
    expect(show(answer)).toBe('I IIm V7 [+]')
  })

  it('apagar tira a casa: a escolhida ou, no "+", a última', () => {
    const three = fill(emptyAnswer(null), 'I', 'IV', 'V7')
    expect(show(eraseChord(three))).toBe('I IV [+]')
    expect(show(eraseChord(selectSlot(three, 0)))).toBe('[IV] V7 +')
    expect(show(eraseChord(emptyAnswer(null)))).toBe('[+]')
  })

  it('dá para abrir uma casa no meio e preencher', () => {
    let answer = insertSlot(selectSlot(fill(emptyAnswer(null), 'I', 'V7'), 1))
    expect(show(answer)).toBe('I [_] V7 +')
    expect(isComplete(answer)).toBe(false)
    answer = fill(answer, 'IV')
    expect(show(answer)).toBe('I IV V7 [+]')
    // No "+" não há antes de quê abrir.
    expect(insertSlot(answer)).toEqual(answer)
  })

  it('pelo teclado, o número marca sem sair da casa, para alternar entre acordes do grau', () => {
    let answer = chooseChord(emptyAnswer(null), 'VIm', false)
    expect(show(answer)).toBe('[VIm] +')
    answer = chooseChord(answer, 'VI7', false)
    expect(show(answer)).toBe('[VI7] +')
    expect(show(selectSlot(answer, answer.selected + 1))).toBe('VI7 [+]')
  })
})
