import { describe, expect, it } from 'vitest'
import { parseKeyName } from '../theory/index.ts'
import { chordsToDegrees } from '../songs/chordText.ts'
import {
  clearDraft,
  compareFirstTry,
  firstTryAttempts,
  mayBeTransposed,
  readDraft,
  samePitch,
  saveDraft,
  type FirstTry,
  type FirstTryDraft,
  type Sheet,
} from './firstTry.ts'

const key = (name: string) => parseKeyName(name)!
/** O que o usuário tirou, dito pelos acordes que ele achou no braço. */
const tried = (keyName: string, chords: string, foundKey = true): FirstTry => ({
  key: key(keyName),
  foundKey,
  degrees: chordsToDegrees(chords.split(' '), key(keyName)),
})
const sheet = (keyName: string, chords: string): Sheet => ({
  key: key(keyName),
  degrees: chordsToDegrees(chords.split(' '), key(keyName)),
})
const right = (result: ReturnType<typeof compareFirstTry>) => result.slots.filter((slot) => slot.correct).length

describe('tirar primeiro, conferir depois', () => {
  it('tom e acordes certos', () => {
    const result = compareFirstTry(tried('C', 'C Am Dm G7'), sheet('C', 'C Am Dm G7'))
    expect(result.key).toEqual(key('C'))
    expect(result.expected).toEqual(['I', 'VIm', 'IIm', 'V7'])
    expect(right(result)).toBe(4)
    expect(result.keyResult).toMatchObject({ correct: true, errorKind: null })
  })

  it('acorde esquecido e acorde trocado aparecem no lugar certo', () => {
    const result = compareFirstTry(tried('C', 'C Dm G7 F'), sheet('C', 'C Am Dm G7 C'))
    expect(result.slots).toEqual([
      { expected: 'I', answered: 'I', correct: true },
      { expected: 'VIm', answered: null, correct: false },
      { expected: 'IIm', answered: 'IIm', correct: true },
      { expected: 'V7', answered: 'V7', correct: true },
      { expected: 'I', answered: 'IV', correct: false },
    ])
  })

  it('quem achou a relativa erra o tom, mas não perde os acordes que ouviu', () => {
    const result = compareFirstTry(tried('Am', 'C Am Dm G'), sheet('C', 'C Am Dm G7'))
    expect(result.keyResult).toMatchObject({ correct: false, errorKind: 'relative' })
    expect(result.key).toEqual(key('C'))
    expect(right(result)).toBe(4)
  })

  it('quem parou na dominante também não', () => {
    const result = compareFirstTry(tried('G', 'C F G C'), sheet('C', 'C F G7 C'))
    expect(result.keyResult).toMatchObject({ correct: false, errorKind: 'dominant' })
    expect(right(result)).toBe(4)
  })

  it('cifra transposta: a gravação fica no tom que o usuário achou, com os graus da cifra', () => {
    const mine = tried('A', 'A F#m Bm E7')
    const other = sheet('G', 'G Em Am D7')
    expect(mayBeTransposed(mine, other)).toBe(true)
    const result = compareFirstTry(mine, other, true)
    expect(result.key).toEqual(key('A'))
    expect(result.expected).toEqual(['I', 'VIm', 'IIm', 'V7'])
    expect(right(result)).toBe(4)
    expect(result.keyResult).toMatchObject({ correct: true })
    // Se a gravação está mesmo no tom da cifra, os acordes dele estavam um tom acima.
    const literal = compareFirstTry(mine, other, false)
    expect(literal.key).toEqual(key('G'))
    expect(literal.keyResult).toMatchObject({ correct: false, errorKind: 'other' })
    expect(right(literal)).toBeLessThan(4)
  })

  it('só há dúvida de transposição com o mesmo modo, outra tônica e acordes de outra altura', () => {
    expect(mayBeTransposed(tried('C', 'C G7'), sheet('C', 'C G7'))).toBe(false)
    expect(mayBeTransposed(tried('Am', 'Am E7'), sheet('C', 'C G7'))).toBe(false)
    expect(mayBeTransposed(tried('A', 'A E7', false), sheet('G', 'G D7'))).toBe(false)
    // Os mesmos acordes, lidos com outra casa: a cifra não está transposta.
    expect(mayBeTransposed(tried('A', 'D A7 D'), sheet('D', 'D A7 D'))).toBe(false)
    expect(mayBeTransposed(tried('G', 'C F G C'), sheet('C', 'C F G7 C'))).toBe(false)
    // Pedir transposição onde ela não cabe não muda o tom da cifra.
    expect(compareFirstTry(tried('Am', 'Am E7'), sheet('C', 'C G7'), true).key).toEqual(key('C'))
  })

  it('com o tom da gravação já conhecido, ele não muda nem é corrigido', () => {
    const result = compareFirstTry(tried('A', 'A F#m Bm E7', false), sheet('G', 'G Em Am D7'))
    expect(result.key).toEqual(key('A'))
    expect(result.keyResult).toBeNull()
    expect(right(result)).toBe(4)
  })

  it('com o tom conhecido em maior, a cifra lida no relativo menor é reescrita', () => {
    const result = compareFirstTry(tried('C', 'Am Dm E7 Am', false), sheet('Am', 'Am Dm E7 Am'))
    expect(result.key).toEqual(key('C'))
    expect(result.expected).toEqual(['VIm', 'IIm', 'III7', 'VIm'])
    expect(right(result)).toBe(4)
  })
})

describe('a cifra está na altura da gravação?', () => {
  it('sim, quando boa parte dos acordes tem o mesmo nome', () => {
    expect(samePitch(tried('A', 'D A7 D'), sheet('D', 'D A7 D'))).toBe(true)
    expect(samePitch(tried('Am', 'C Am Dm F'), sheet('C', 'C Am Dm G7'))).toBe(true)
    expect(samePitch(tried('C', 'C F G7'), sheet('C', 'C Am F G7 C'))).toBe(true)
  })

  it('não, quando a forma é a mesma em outra altura', () => {
    expect(samePitch(tried('A', 'A F#m Bm E7'), sheet('G', 'G Em Am D7'))).toBe(false)
    expect(samePitch(tried('A', 'A D E7 A'), sheet('D', 'D G A7 D'))).toBe(false)
  })

  it('sem acordes para comparar, não dá para dizer', () => {
    expect(samePitch({ key: key('A'), degrees: [] }, sheet('D', 'D A7'))).toBe(false)
  })
})

describe('tentativas do fluxo', () => {
  const context = {
    songId: 'm1',
    sectionId: 'p1',
    level: 1 as const,
    keySessionId: 'k',
    sequenceSessionId: 's',
    keyMs: 21_000,
    keyReplays: 1,
    chordsMs: 140_000,
    replays: 6,
  }

  it('a do tom e uma por acorde, em sessões separadas e no nível da parte', () => {
    const attempts = firstTryAttempts(compareFirstTry(tried('Am', 'C Am Dm F'), sheet('C', 'C Am Dm G7')), context)
    expect(attempts.key).toHaveLength(1)
    expect(attempts.key[0]).toMatchObject({
      module: 'key',
      source: 'song',
      songId: 'm1',
      sessionId: 'k',
      level: 2,
      expected: 'C:major',
      answered: 'A:minor',
      correct: false,
      errorKind: 'relative',
      responseMs: 21_000,
      replays: 1,
    })
    expect(attempts.sequence.map((item) => [item.sessionId, item.expected, item.answered, item.correct, item.level])).toEqual([
      ['s', 'I', 'I', true, 2],
      ['s', 'VIm', 'VIm', true, 2],
      ['s', 'IIm', 'IIm', true, 2],
      ['s', 'V7', 'IV', false, 2],
    ])
    expect(attempts.sequence.every((item) => item.responseMs === 140_000 && item.replays === 6 && item.sectionId === 'p1')).toBe(true)
  })

  it('com o tom já conhecido, não há tentativa de tom', () => {
    expect(firstTryAttempts(compareFirstTry(tried('C', 'C G7', false), sheet('C', 'C G7')), context).key).toEqual([])
  })
})

describe('rascunho', () => {
  const storage = () => {
    const map = new Map<string, string>()
    return {
      map,
      getItem: (name: string) => map.get(name) ?? null,
      setItem: (name: string, value: string) => void map.set(name, value),
      removeItem: (name: string) => void map.delete(name),
    }
  }
  const draft: FirstTryDraft = {
    songId: 'm1',
    step: 'sheet',
    name: 'Refrão',
    start: 40,
    end: 62,
    key: key('A'),
    degrees: ['I', 'V7'],
    keyMs: 1000,
    keyReplays: 0,
    chordsMs: 2000,
    replays: 3,
  }

  it('volta igual depois de o app ser fechado, só para a mesma música', () => {
    const store = storage()
    saveDraft(draft, store)
    expect(readDraft('m1', store)).toEqual(draft)
    expect(readDraft('m2', store)).toBeNull()
    clearDraft(store)
    expect(readDraft('m1', store)).toBeNull()
  })

  it('rascunho ilegível ou armazenamento bloqueado não derrubam a tela', () => {
    const store = storage()
    for (const bad of ['{{', 'null', '7', '{"songId":"m1"}', JSON.stringify({ ...draft, step: 'x' }), JSON.stringify({ ...draft, degrees: [1] })]) {
      store.map.set('deouvido.tirar', bad)
      expect(readDraft('m1', store), bad).toBeNull()
    }
    const blocked = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('bloqueado')
      },
      removeItem: () => {
        throw new Error('bloqueado')
      },
    }
    expect(() => saveDraft(draft, blocked)).not.toThrow()
    expect(() => clearDraft(blocked)).not.toThrow()
    expect(readDraft('m1', blocked)).toBeNull()
  })
})
