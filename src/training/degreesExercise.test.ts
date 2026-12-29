import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERRED_KEYS, degreeFunction, levelVocabulary, parseKeyName, type Level } from '../theory/index.ts'
import { CLICHES, clicheLabel } from './cliches.ts'
import {
  createDegreesExercise,
  degreesAttempts,
  degreesFeedback,
  gradeDegreesExercise,
  optionsAtDegree,
  type DegreesExercise,
} from './degreesExercise.ts'
import { seededRng } from './random.ts'

const LEVELS: Level[] = [1, 2, 3, 4]
const C = parseKeyName('C')!

function exercise(fields: Partial<DegreesExercise> = {}): DegreesExercise {
  const degrees = ['I', 'VIm', 'IIm', 'V7']
  return { variant: 'degree', key: C, degrees, expected: degrees, options: levelVocabulary(2), ...fields }
}

describe('montagem do exercício', () => {
  it('graus: quatro acordes, a paleta é o vocabulário do nível no modo do tom', () => {
    for (const level of LEVELS) {
      const rng = seededRng(level)
      for (let i = 0; i < 200; i++) {
        const item = createDegreesExercise('degree', level, DEFAULT_PREFERRED_KEYS, rng)
        expect(item.degrees).toHaveLength(4)
        expect(item.expected).toEqual(item.degrees)
        expect(item.options).toEqual(levelVocabulary(level, item.key.mode))
        for (const degree of item.degrees) expect(item.options).toContain(degree)
      }
    }
  })

  it('função: espera T, SD ou D para cada acorde', () => {
    for (const level of LEVELS) {
      const rng = seededRng(10 + level)
      for (let i = 0; i < 200; i++) {
        const item = createDegreesExercise('function', level, DEFAULT_PREFERRED_KEYS, rng)
        expect(item.options).toEqual(['T', 'SD', 'D'])
        expect(item.expected).toEqual(item.degrees.map((degree) => degreeFunction(item.key.mode, degree)))
      }
    }
  })

  it('clichês: toca um clichê do nível e oferece até quatro, todos do mesmo modo', () => {
    const known = new Map(CLICHES.map((cliche) => [clicheLabel(cliche.degrees), cliche]))
    for (const level of LEVELS) {
      const rng = seededRng(20 + level)
      for (let i = 0; i < 200; i++) {
        const item = createDegreesExercise('cliche', level, DEFAULT_PREFERRED_KEYS, rng)
        expect(item.expected).toEqual([clicheLabel(item.degrees)])
        expect(item.options).toContain(item.expected[0])
        expect(new Set(item.options).size).toBe(item.options.length)
        expect(item.options.length).toBeGreaterThanOrEqual(2)
        expect(item.options.length).toBeLessThanOrEqual(4)
        for (const option of item.options) {
          expect(known.get(option)!.mode).toBe(item.key.mode)
          expect(known.get(option)!.level).toBeLessThanOrEqual(level)
        }
      }
    }
  })

  it('no nível 1 há três clichês para escolher; do nível 2 em diante, quatro', () => {
    expect(createDegreesExercise('cliche', 1, [C], seededRng(1)).options).toHaveLength(3)
    expect(createDegreesExercise('cliche', 2, [C], seededRng(1)).options).toHaveLength(4)
  })
})

describe('correção', () => {
  it('corrige casa a casa', () => {
    const results = gradeDegreesExercise(exercise(), ['I', 'IV', 'IIm', 'V7'])
    expect(results.map((result) => result.correct)).toEqual([true, false, true, true])
    expect(results[1]).toEqual({ expected: 'VIm', answered: 'IV', correct: false })
  })

  it('casa vazia conta como erro', () => {
    const results = gradeDegreesExercise(exercise(), ['I', null, null, null])
    expect(results.map((result) => result.correct)).toEqual([true, false, false, false])
    expect(results[1].answered).toBeNull()
  })

  it('"V" e "V7" valem como a mesma resposta', () => {
    const results = gradeDegreesExercise(exercise(), ['I', 'VIm', 'IIm', 'V'])
    expect(results[3].correct).toBe(true)
  })

  it('função e clichê comparam o texto exato', () => {
    const fn = exercise({ variant: 'function', expected: ['T', 'T', 'SD', 'D'], options: ['T', 'SD', 'D'] })
    expect(gradeDegreesExercise(fn, ['T', 'SD', 'SD', 'D']).map((r) => r.correct)).toEqual([true, false, true, true])

    const cliche = exercise({ variant: 'cliche', expected: ['I–VIm–IIm–V7'], options: ['I–VIm–IIm–V7', 'I–IIm–V7–I'] })
    expect(gradeDegreesExercise(cliche, ['I–IIm–V7–I'])[0].correct).toBe(false)
    expect(gradeDegreesExercise(cliche, ['I–VIm–IIm–V7'])[0].correct).toBe(true)
  })
})

describe('tentativas', () => {
  const context = { sessionId: 's1', level: 2 as const, responseMs: 8300, replays: 2, hints: 1 }

  it('uma por acorde, com o tempo da sequência, repetições e dicas', () => {
    const item = exercise()
    const attempts = degreesAttempts(item, gradeDegreesExercise(item, ['I', 'IV', 'IIm', 'IV']), context)
    expect(attempts).toHaveLength(4)
    for (const attempt of attempts) {
      expect(attempt).toMatchObject({
        sessionId: 's1',
        module: 'degrees',
        source: 'synth',
        key: C,
        level: 2,
        responseMs: 8300,
        replays: 2,
        hints: 1,
        kind: 'degree',
      })
    }
    expect(attempts.map((attempt) => attempt.expected)).toEqual(['I', 'VIm', 'IIm', 'V7'])
    expect(attempts.map((attempt) => attempt.answered)).toEqual(['I', 'IV', 'IIm', 'IV'])
    expect(attempts.map((attempt) => attempt.correct)).toEqual([true, false, true, false])
  })

  it('classifica o erro: mesma função ou outro', () => {
    const item = exercise({ degrees: ['I', 'IV', 'V7', 'I'], expected: ['I', 'IV', 'V7', 'I'] })
    const attempts = degreesAttempts(item, gradeDegreesExercise(item, ['VIm', 'IIm', 'IV', null]), context)
    expect(attempts.map((attempt) => attempt.errorKind)).toEqual(['same-function', 'same-function', 'other', undefined])
  })

  it('função e clichê não levam tipo de erro', () => {
    const fn = exercise({ variant: 'function', expected: ['T', 'T', 'SD', 'D'] })
    const attempts = degreesAttempts(fn, gradeDegreesExercise(fn, ['SD', 'T', 'SD', 'D']), context)
    expect(attempts.every((attempt) => attempt.errorKind === undefined)).toBe(true)
    expect(attempts[0]).toMatchObject({ expected: 'T', answered: 'SD', correct: false, kind: 'function' })

    const cliche = exercise({ variant: 'cliche', expected: ['I–VIm–IIm–V7'] })
    const single = degreesAttempts(cliche, gradeDegreesExercise(cliche, ['I–IIm–V7–I']), context)
    expect(single).toHaveLength(1)
    expect(single[0]).toMatchObject({ expected: 'I–VIm–IIm–V7', answered: 'I–IIm–V7–I', kind: 'cliche' })
  })
})

describe('feedback', () => {
  it('tudo certo', () => {
    const item = exercise()
    expect(degreesFeedback(item, gradeDegreesExercise(item, item.expected))).toBe('Tudo certo.')
  })

  it('fala do primeiro erro, com o texto da SPEC', () => {
    const item = exercise({ degrees: ['I', 'IV', 'V7', 'I'], expected: ['I', 'IV', 'V7', 'I'] })
    expect(degreesFeedback(item, gradeDegreesExercise(item, ['I', 'IIm', 'IV', 'I']))).toBe(
      'Mesma função: saiu de casa. Ouça o baixo: no IV ele está no 4º grau; no IIm, no 2º.',
    )
  })

  it('quando o usuário revelou sem responder', () => {
    const item = exercise()
    expect(degreesFeedback(item, gradeDegreesExercise(item, [null, null, null, null]))).toMatch(/ouça de novo/)
  })

  it('função e clichê', () => {
    const fn = exercise({ variant: 'function', expected: ['T', 'T', 'SD', 'D'] })
    expect(degreesFeedback(fn, gradeDegreesExercise(fn, ['T', 'T', 'D', 'D']))).toBe('Era afastamento (SD), não tensão (D).')

    const cliche = exercise({ variant: 'cliche', expected: ['I–VIm–IIm–V7'] })
    expect(degreesFeedback(cliche, gradeDegreesExercise(cliche, ['I–IIm–V7–I']))).toBe('Era I–VIm–IIm–V7.')
    expect(degreesFeedback(cliche, gradeDegreesExercise(cliche, ['I–VIm–IIm–V7']))).toBe('É esse o clichê.')
  })
})

describe('atalho de teclado: número para grau', () => {
  it('em tom maior, no nível 4', () => {
    const options = levelVocabulary(4)
    expect(optionsAtDegree(options, 1)).toEqual(['I', 'I7'])
    expect(optionsAtDegree(options, 2)).toEqual(['IIm', 'II7'])
    expect(optionsAtDegree(options, 4)).toEqual(['IV', 'IVm', '#IVº'])
    expect(optionsAtDegree(options, 5)).toEqual(['V7'])
    expect(optionsAtDegree(options, 7)).toEqual(['bVII', 'VIIm7(b5)', 'VII7'])
  })

  it('em tom menor', () => {
    const options = levelVocabulary(4, 'minor')
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => optionsAtDegree(options, n))).toEqual([
      ['Im'], ['IIm7(b5)'], ['bIII'], ['IVm'], ['V7'], ['bVI'], ['bVII'],
    ])
  })

  it('no nível 1 só há I, IV e V7', () => {
    const options = levelVocabulary(1)
    expect(optionsAtDegree(options, 1)).toEqual(['I'])
    expect(optionsAtDegree(options, 2)).toEqual([])
    expect(optionsAtDegree(options, 4)).toEqual(['IV'])
  })
})
