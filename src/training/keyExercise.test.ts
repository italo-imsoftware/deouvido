import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERRED_KEYS, keyName, levelVocabulary, parseKeyName, type Level } from '../theory/index.ts'
import { createKeyExercise, gradeKey, keyAttempt, keyFeedback } from './keyExercise.ts'
import { seededRng } from './random.ts'

const key = (name: string) => parseKeyName(name)!
const LEVELS: Level[] = [1, 2, 3, 4]

describe('montagem de "Qual é o tom?"', () => {
  it('sorteia entre os tons preferidos, maiores e menores, em todos os níveis', () => {
    for (const level of LEVELS) {
      const rng = seededRng(level)
      const seen = new Set<string>()
      for (let i = 0; i < 400; i++) seen.add(keyName(createKeyExercise(level, DEFAULT_PREFERRED_KEYS, rng).key))
      expect([...seen].sort()).toEqual(DEFAULT_PREFERRED_KEYS.map(keyName).sort())
    }
  })

  it('a cadência usa o vocabulário do nível em tom maior e o campo menor em tom menor', () => {
    for (const level of LEVELS) {
      const rng = seededRng(10 + level)
      for (let i = 0; i < 300; i++) {
        const exercise = createKeyExercise(level, DEFAULT_PREFERRED_KEYS, rng)
        const vocabulary = exercise.key.mode === 'major' ? levelVocabulary(level) : levelVocabulary(4, 'minor')
        for (const degree of exercise.degrees) expect(vocabulary, exercise.degrees.join('–')).toContain(degree)
        expect(exercise.degrees.length).toBeGreaterThanOrEqual(4)
        expect(exercise.degrees.length).toBeLessThanOrEqual(5)
      }
    }
  })

  it('nos níveis 1 e 2 a cadência termina em casa', () => {
    for (const level of [1, 2] as const) {
      const rng = seededRng(20 + level)
      for (let i = 0; i < 300; i++) {
        const exercise = createKeyExercise(level, DEFAULT_PREFERRED_KEYS, rng)
        expect(exercise.degrees[exercise.degrees.length - 1]).toBe(exercise.key.mode === 'major' ? 'I' : 'Im')
      }
    }
  })

  it('nos níveis 3 e 4 pode terminar em suspensão', () => {
    const rng = seededRng(30)
    const endings = new Set<string>()
    for (let i = 0; i < 400; i++) {
      const exercise = createKeyExercise(3, [key('C')], rng)
      endings.add(exercise.degrees[exercise.degrees.length - 1])
    }
    expect(endings.has('V7')).toBe(true)
  })

  it('tom mais errado é mais sorteado', () => {
    const rng = seededRng(40)
    const weights = { key: (name: string) => (name === 'Am' ? 4 : 1), degree: () => 1, cliche: () => 1 }
    let am = 0
    for (let i = 0; i < 4000; i++) if (keyName(createKeyExercise(1, [key('C'), key('Am')], rng, weights).key) === 'Am') am++
    expect(am / 4000).toBeGreaterThan(0.76)
    expect(am / 4000).toBeLessThan(0.84)
  })

  it('não repete o tom da rodada anterior, a não ser que só haja um tom', () => {
    const rng = seededRng(50)
    let previous = createKeyExercise(1, DEFAULT_PREFERRED_KEYS, rng).key
    for (let i = 0; i < 500; i++) {
      const next = createKeyExercise(1, DEFAULT_PREFERRED_KEYS, rng, undefined, previous).key
      expect(keyName(next)).not.toBe(keyName(previous))
      previous = next
    }
    expect(keyName(createKeyExercise(1, [key('G')], rng, undefined, key('G')).key)).toBe('G')
  })

  it('sem tons preferidos, vale Dó maior', () => {
    expect(keyName(createKeyExercise(1, [], seededRng(1)).key)).toBe('C')
  })
})

describe('correção e feedback', () => {
  it('acerto', () => {
    const result = gradeKey(key('D'), key('D'))
    expect(result).toMatchObject({ correct: true, errorKind: null })
    expect(keyFeedback(result)).toBe('É isso: a música repousa em Ré maior.')
  })

  it('relativa e dominante: textos da SPEC', () => {
    expect(keyFeedback(gradeKey(key('C'), key('Am')))).toBe(
      'Você achou a relativa. Veja onde a música termina: esse acorde costuma ser o tom.',
    )
    expect(keyFeedback(gradeKey(key('C'), key('G')))).toBe(
      'Você parou no V. Se o acorde pede para continuar, ainda não é a casa.',
    )
  })

  it('subdominante, homônima e os demais', () => {
    expect(gradeKey(key('C'), key('F')).errorKind).toBe('subdominant')
    expect(keyFeedback(gradeKey(key('C'), key('F')))).toMatch(/parou no IV/)
    expect(gradeKey(key('C'), key('Cm')).errorKind).toBe('parallel')
    expect(keyFeedback(gradeKey(key('C'), key('Cm')))).toMatch(/modo, não/)
    expect(gradeKey(key('C'), key('E')).errorKind).toBe('other')
    expect(keyFeedback(gradeKey(key('C'), key('E')))).toMatch(/Cante a nota/)
  })
})

describe('tentativa', () => {
  const context = { sessionId: 'k1', level: 2 as const, responseMs: 23_400, replays: 3 }

  it('guarda o tom esperado e o respondido no formato "D:major", com o tipo de erro', () => {
    expect(keyAttempt(gradeKey(key('C'), key('Am')), context)).toEqual({
      sessionId: 'k1',
      module: 'key',
      source: 'synth',
      key: key('C'),
      level: 2,
      expected: 'C:major',
      answered: 'A:minor',
      correct: false,
      errorKind: 'relative',
      responseMs: 23_400,
      replays: 3,
      hints: 0,
    })
  })

  it('acerto não leva tipo de erro', () => {
    const fields = keyAttempt(gradeKey(key('F#m'), key('F#m')), context)
    expect(fields).toMatchObject({ expected: 'F#:minor', answered: 'F#:minor', correct: true })
    expect(fields.errorKind).toBeUndefined()
  })

  it('com música real, a tentativa leva a música e a origem; o tipo de erro é o mesmo (aceite do M3)', () => {
    const withSong = { ...context, songId: 'm1' }
    expect(keyAttempt(gradeKey(key('D'), key('A')), withSong)).toEqual({
      sessionId: 'k1',
      module: 'key',
      source: 'song',
      songId: 'm1',
      key: key('D'),
      level: 2,
      expected: 'D:major',
      answered: 'A:major',
      correct: false,
      errorKind: 'dominant',
      responseMs: 23_400,
      replays: 3,
      hints: 0,
    })
    expect(keyAttempt(gradeKey(key('D'), key('Bm')), withSong).errorKind).toBe('relative')
    expect(keyAttempt(gradeKey(key('D'), key('Dm')), withSong).errorKind).toBe('parallel')
    expect(keyAttempt(gradeKey(key('D'), key('G')), withSong).errorKind).toBe('subdominant')
    expect(keyAttempt(gradeKey(key('D'), key('F')), withSong).errorKind).toBe('other')
    expect('songId' in keyAttempt(gradeKey(key('D'), key('D')), context)).toBe(false)
  })
})
