import { describe, expect, it } from 'vitest'
import type { Attempt } from '../data/types.ts'
import { practicedToday } from '../stats/stats.ts'
import {
  DAILY_MINUTES,
  DAILY_PLAN,
  dailySessionId,
  formatClock,
  isDailyCompletion,
  isDailySession,
  siblingSessionId,
} from './daily.ts'

const NOW = new Date(2026, 11, 30, 20, 0, 0)

function attempt(fields: Partial<Attempt>): Attempt {
  return {
    id: crypto.randomUUID(),
    at: new Date(2026, 11, 30, 19, 0, 0).toISOString(),
    sessionId: 's1',
    module: 'flash',
    source: 'synth',
    key: { tonic: 0, mode: 'major' },
    level: 1,
    expected: 'I',
    answered: 'I',
    correct: true,
    responseMs: 2000,
    replays: 0,
    hints: 0,
    ...fields,
  }
}

describe('Treino do dia', () => {
  it('roteiro da SPEC: 2 min de relâmpago, 4 de graus e 4 de tom, 10 no total', () => {
    expect(DAILY_PLAN.map((step) => [step.module, step.minutes])).toEqual([
      ['flash', 2],
      ['degrees', 4],
      ['key', 4],
    ])
    expect(DAILY_MINUTES).toBe(10)
  })

  it('cada parte tem a sua sessão, reconhecível como parte do Treino do dia', () => {
    const id = dailySessionId('abc', 'degrees')
    expect(id).toBe('daily:abc:degrees')
    expect(isDailySession(id)).toBe(true)
    expect(isDailySession('abc')).toBe(false)
    expect(isDailySession(crypto.randomUUID())).toBe(false)
  })

  it('conta como feito hoje quando a última parte teve resposta hoje', () => {
    const flashOnly = [attempt({ sessionId: dailySessionId('d1', 'flash') })]
    const full = [...flashOnly, attempt({ sessionId: dailySessionId('d1', 'key'), module: 'key', expected: 'C:major', answered: 'C:major' })]
    const loose = [attempt({ sessionId: 'solta', module: 'key', expected: 'C:major', answered: 'C:major' })]
    const yesterday = full.map((item) => ({ ...item, at: new Date(2026, 11, 29, 19, 0, 0).toISOString() }))

    expect(practicedToday(flashOnly, NOW, isDailyCompletion)).toBe(false)
    expect(practicedToday(full, NOW, isDailyCompletion)).toBe(true)
    expect(practicedToday(loose, NOW, isDailyCompletion)).toBe(false)
    expect(practicedToday(yesterday, NOW, isDailyCompletion)).toBe(false)
  })

  it('relógio', () => {
    expect(formatClock(240_000)).toBe('4:00')
    expect(formatClock(185_000)).toBe('3:05')
    expect(formatClock(59_001)).toBe('1:00')
    expect(formatClock(900)).toBe('0:01')
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(-500)).toBe('0:00')
  })
})

describe('duas partes de música real na mesma sessão do dia', () => {
  it('"Tirar o trecho" usa a sessão irmã da de "Qual é o tom?"', () => {
    const key = dailySessionId('abc', 'key')
    expect(siblingSessionId(key, 'sequence')).toBe('daily:abc:sequence')
    expect(siblingSessionId(key, 'sequence')).toBe(dailySessionId('abc', 'sequence'))
    expect(isDailySession(siblingSessionId(key, 'sequence'))).toBe(true)
  })
})
