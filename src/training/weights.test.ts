import { describe, expect, it } from 'vitest'
import type { Attempt } from '../data/types.ts'
import { keyName, levelVocabulary, parseKeyName } from '../theory/index.ts'
import { generateFlashQuestion } from './flash.ts'
import { seededRng } from './random.ts'
import { allowedNext, generateByGrammar, pickCliche, pickKey } from './sequences.ts'
import { NEW_ITEM_WEIGHT, RECENT, UNIFORM_WEIGHTS, itemWeight, samplingWeights, weightTable } from './weights.ts'

const C = parseKeyName('C')!
const D = parseKeyName('D')!
const G = parseKeyName('G')!

let counter = 0

function attempt(fields: Partial<Attempt> = {}): Attempt {
  counter += 1
  return {
    id: `w${counter}`,
    at: new Date(Date.UTC(2026, 11, 1, 12, 0, 0) + counter * 1000).toISOString(),
    sessionId: 's1',
    module: 'flash',
    source: 'synth',
    key: C,
    level: 1,
    expected: 'I',
    answered: 'I',
    correct: true,
    responseMs: 2000,
    replays: 0,
    hints: 0,
    kind: 'degree-to-chord',
    ...fields,
  }
}

describe('peso de um item (SPEC 10.2)', () => {
  it('item novo entra com peso 2', () => {
    expect(NEW_ITEM_WEIGHT).toBe(2)
    expect(itemWeight([])).toBe(2)
  })

  it('1 + 3 × taxa de erro', () => {
    expect(itemWeight([true, true, true, true])).toBe(1)
    expect(itemWeight([false, false])).toBe(4)
    expect(itemWeight([true, false])).toBe(2.5)
    expect(itemWeight([true, true, true, false])).toBe(1.75)
  })

  it('só contam as últimas 20 tentativas do item', () => {
    expect(RECENT).toBe(20)
    const errorsThenRight = [...Array<boolean>(10).fill(false), ...Array<boolean>(20).fill(true)]
    expect(itemWeight(errorsThenRight)).toBe(1)
    const rightThenErrors = [...Array<boolean>(30).fill(true), ...Array<boolean>(5).fill(false)]
    expect(itemWeight(rightThenErrors)).toBe(1 + (3 * 5) / 20)
  })
})

describe('tabela de pesos', () => {
  it('agrupa por item, na ordem do tempo, e dá peso de item novo ao que nunca apareceu', () => {
    // Chegam fora de ordem: a mais recente (certa) veio primeiro na lista.
    const attempts = [
      attempt({ expected: 'IV', at: '2026-12-03T10:00:00.000Z', correct: true }),
      attempt({ expected: 'IV', at: '2026-12-01T10:00:00.000Z', correct: false, answered: 'IIm' }),
      attempt({ expected: 'I', at: '2026-12-02T10:00:00.000Z', correct: true }),
    ]
    const weight = weightTable(attempts, (item) => item.expected)
    expect(weight('IV')).toBe(2.5)
    expect(weight('I')).toBe(1)
    expect(weight('V7')).toBe(2)
  })

  it('ignora o que o agrupador recusa', () => {
    const weight = weightTable([attempt({ correct: false, answered: 'IV' })], () => null)
    expect(weight('I')).toBe(2)
  })
})

describe('pesos de um treino', () => {
  const history = [
    // relâmpago: IV errado em Ré; I certo em Dó
    attempt({ key: D, expected: 'IV', answered: 'IIm', correct: false }),
    attempt({ key: D, expected: 'IV', answered: 'IIm', correct: false }),
    attempt({ key: C, expected: 'I' }),
    // treino de graus: V7 errado em Sol; uma função e um clichê
    attempt({ module: 'degrees', kind: 'degree', key: G, expected: 'V', answered: 'IV', correct: false }),
    attempt({ module: 'degrees', kind: 'function', key: G, expected: 'SD', answered: 'T', correct: false }),
    attempt({ module: 'degrees', kind: 'cliche', key: G, expected: 'I–IV–V7–I', answered: 'I–V7–I–IV', correct: false }),
  ]

  it('cada treino olha só as próprias tentativas', () => {
    const flash = samplingWeights(history, 'flash')
    expect(flash.key('D')).toBe(4)
    expect(flash.key('C')).toBe(1)
    expect(flash.key('G')).toBe(2) // nunca apareceu no relâmpago
    expect(flash.degree('IV')).toBe(4)
    expect(flash.degree('I')).toBe(1)
    expect(flash.degree('V7')).toBe(2)

    const degrees = samplingWeights(history, 'degrees')
    expect(degrees.key('G')).toBe(4)
    expect(degrees.key('D')).toBe(2)
  })

  it('no treino de graus, função e clichê não entram no peso dos graus', () => {
    const degrees = samplingWeights(history, 'degrees')
    expect(degrees.degree('V7')).toBe(4) // "V" conta como "V7"
    expect(degrees.degree('SD')).toBe(2)
    expect(degrees.cliche('I–IV–V7–I')).toBe(4)
    expect(degrees.cliche('I–V7–I–IV')).toBe(2)
  })

  it('em "Qual é o tom?" o esperado é um tom, não um grau: só o peso por tom tem histórico', () => {
    const keyHistory = [
      attempt({ module: 'key', kind: undefined, key: D, expected: 'D:major', answered: 'B:minor', correct: false }),
      attempt({ module: 'key', kind: undefined, key: C, expected: 'C:major', answered: 'C:major' }),
    ]
    const weights = samplingWeights([...history, ...keyHistory], 'key')
    expect(weights.key('D')).toBe(4)
    expect(weights.key('C')).toBe(1)
    expect(weights.key('G')).toBe(2)
    expect(weights.degree('IV')).toBe(2)
    expect(weights.cliche('I–IV–V7–I')).toBe(2)
  })

  it('rótulo que não é grau, vindo de um backup editado, não derruba o sorteio', () => {
    const odd = [attempt({ expected: 'xyz', answered: null, correct: false }), attempt({ expected: 'IV', answered: 'IIm', correct: false })]
    const weights = samplingWeights(odd, 'flash')
    expect(weights.degree('IV')).toBe(4)
    expect(weights.degree('xyz')).toBe(2)
  })

  it('sem histórico, tudo pesa igual', () => {
    const empty = samplingWeights([], 'flash')
    expect([empty.key('C'), empty.degree('IV'), empty.cliche('x')]).toEqual([2, 2, 2])
    expect([UNIFORM_WEIGHTS.key('C'), UNIFORM_WEIGHTS.degree('IV'), UNIFORM_WEIGHTS.cliche('x')]).toEqual([1, 1, 1])
  })
})

describe('efeito no sorteio', () => {
  const SAMPLES = 6000

  it('tom com peso 4 sai quatro vezes mais que tom com peso 1', () => {
    const rng = seededRng(11)
    const weight = (name: string) => (name === 'D' ? 4 : 1)
    let d = 0
    for (let i = 0; i < SAMPLES; i++) if (keyName(pickKey(1, [C, D], rng, weight)) === 'D') d++
    expect(d / SAMPLES).toBeGreaterThan(0.77)
    expect(d / SAMPLES).toBeLessThan(0.83)
  })

  it('no relâmpago, o grau mais errado é o mais perguntado', () => {
    const rng = seededRng(12)
    const weights = { ...UNIFORM_WEIGHTS, degree: (label: string) => (label === 'IV' ? 4 : 1) }
    let iv = 0
    for (let i = 0; i < SAMPLES; i++) {
      // Sem a pergunta anterior, para medir só o peso.
      if (generateFlashQuestion(1, [C], rng, undefined, weights).expected === 'IV') iv++
    }
    // Três graus com pesos 4, 1 e 1: o IV deve sair em 4/6 das perguntas.
    expect(iv / SAMPLES).toBeGreaterThan(0.63)
    expect(iv / SAMPLES).toBeLessThan(0.7)
  })

  it('nas sequências, o acorde mais errado aparece mais, sem sair da gramática', () => {
    const count = (degreeWeight: (degree: string) => number, seed: number) => {
      const rng = seededRng(seed)
      const vocabulary = levelVocabulary(2)
      let withTarget = 0
      for (let i = 0; i < 2000; i++) {
        const sequence = generateByGrammar(2, 'major', rng, degreeWeight)!
        if (sequence.includes('VIm')) withTarget++
        sequence.forEach((degree, index) => {
          expect(vocabulary).toContain(degree)
          if (index > 0) expect(allowedNext('major', sequence[index - 1])).toContain(degree)
        })
        expect(['I', 'V7', 'IV', 'VIm']).toContain(sequence[3])
      }
      return withTarget / 2000
    }
    const uniform = count(() => 1, 13)
    const weighted = count((degree) => (degree === 'VIm' ? 4 : 1), 13)
    expect(weighted).toBeGreaterThan(uniform + 0.15)
  })

  it('clichê mais errado é mais sorteado', () => {
    const rng = seededRng(14)
    const weight = (label: string) => (label === 'I–IV–I–V7' ? 4 : 1)
    let target = 0
    for (let i = 0; i < SAMPLES; i++) if (pickCliche(1, 'major', rng, weight)!.join('–') === 'I–IV–I–V7') target++
    // Três clichês no nível 1, com pesos 4, 1 e 1.
    expect(target / SAMPLES).toBeGreaterThan(0.63)
    expect(target / SAMPLES).toBeLessThan(0.7)
  })
})
