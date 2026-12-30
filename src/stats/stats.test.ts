import { describe, expect, it } from 'vitest'
import type { Attempt } from '../data/types.ts'
import { DEFAULT_ADVANCE_RULE, levelProgress } from './advance.ts'
import {
  accuracyBy,
  accuracyByDegree,
  accuracyByKey,
  accuracyByLevel,
  accuracyByModule,
  accuracyBySong,
  confusionPairs,
  helpPerAnswer,
  keyErrorCounts,
  median,
  medianResponseMs,
  practiceDays,
  practiceMs,
  practicedToday,
  startOfWeek,
  streak,
  weekComparison,
  weeklyResponseMs,
  weeklyStats,
} from './stats.ts'

/** Quarta-feira, 30 de dezembro de 2026, 20h (hora local). A semana começou no domingo, dia 27. */
const NOW = new Date(2026, 11, 30, 20, 0, 0)

let counter = 0

/** Horário local em dezembro de 2026. */
function on(day: number, hour = 10, minute = 0, second = 0): string {
  return new Date(2026, 11, day, hour, minute, second).toISOString()
}

function attempt(fields: Partial<Attempt> = {}): Attempt {
  counter += 1
  return {
    id: `a${counter}`,
    at: on(30, 10, 0, counter % 60),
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
    kind: 'degree-to-chord',
    ...fields,
  }
}

function many(count: number, fields: (index: number) => Partial<Attempt>): Attempt[] {
  return Array.from({ length: count }, (_, index) => attempt(fields(index)))
}

describe('taxa de acerto', () => {
  it('olha só as últimas 30 tentativas de cada item', () => {
    const attempts = many(40, (index) => ({
      expected: 'IV',
      at: on(1 + Math.floor(index / 2), 10, index),
      correct: index >= 10,
    }))
    const [iv] = accuracyByDegree(attempts)
    expect(iv).toEqual({ key: 'IV', total: 30, correct: 30, accuracy: 1 })
  })

  it('não depende da ordem em que as tentativas chegam', () => {
    const attempts = many(40, (index) => ({ expected: 'IV', at: on(1, 10, index), correct: index >= 10 }))
    expect(accuracyByDegree([...attempts].reverse())[0].accuracy).toBe(1)
  })

  it('por grau: na ordem da escala, com "V" contando como "V7"', () => {
    const rows = accuracyByDegree([
      attempt({ expected: 'VIm', correct: false, answered: 'I' }),
      attempt({ expected: 'V', correct: true }),
      attempt({ expected: 'V7', correct: false, answered: 'IV' }),
      attempt({ expected: 'I' }),
      attempt({ expected: 'IIm', module: 'degrees', kind: 'degree' }),
    ])
    expect(rows.map((row) => row.key)).toEqual(['I', 'IIm', 'V7', 'VIm'])
    expect(rows.find((row) => row.key === 'V7')).toMatchObject({ total: 2, correct: 1, accuracy: 0.5 })
  })

  it('por grau: função, clichê e tom ficam de fora', () => {
    const rows = accuracyByDegree([
      attempt({ module: 'degrees', kind: 'function', expected: 'SD' }),
      attempt({ module: 'degrees', kind: 'cliche', expected: 'I–IV–V7–I' }),
      attempt({ module: 'key', kind: undefined, expected: 'D:major' }),
      attempt({ module: 'degrees', kind: 'degree', expected: 'IV' }),
    ])
    expect(rows.map((row) => row.key)).toEqual(['IV'])
  })

  it('por tom: do que mais se erra para o que menos se erra', () => {
    const rows = accuracyByKey([
      attempt({ key: { tonic: 0, mode: 'major' }, correct: true }),
      attempt({ key: { tonic: 9, mode: 'major' }, correct: false, answered: 'IV' }),
      attempt({ key: { tonic: 9, mode: 'major' }, correct: true }),
      attempt({ key: { tonic: 9, mode: 'minor' }, correct: false, answered: 'IVm' }),
    ])
    expect(rows.map((row) => row.key)).toEqual(['Am', 'A', 'C'])
    expect(rows.map((row) => row.accuracy)).toEqual([0, 0.5, 1])
  })

  it('por módulo: o treino de graus separa os subexercícios', () => {
    const rows = accuracyByModule([
      attempt(),
      attempt({ module: 'degrees', kind: 'degree', correct: false, answered: 'IV' }),
      attempt({ module: 'degrees', kind: 'function', expected: 'T', answered: 'T' }),
      attempt({ module: 'degrees', kind: 'function', expected: 'T', answered: 'D', correct: false }),
    ])
    expect(rows).toEqual([
      { module: 'flash', kind: undefined, total: 1, correct: 1, accuracy: 1 },
      { module: 'degrees', kind: 'degree', total: 1, correct: 0, accuracy: 0 },
      { module: 'degrees', kind: 'function', total: 2, correct: 1, accuracy: 0.5 },
    ])
  })

  it('por nível', () => {
    const rows = accuracyByLevel([attempt({ level: 2, correct: false, answered: 'IV' }), attempt({ level: 1 }), attempt({ level: 2 })])
    expect(rows).toEqual([
      { key: 1, total: 1, correct: 1, accuracy: 1 },
      { key: 2, total: 2, correct: 1, accuracy: 0.5 },
    ])
  })

  it('accuracyBy ignora o que o agrupador recusa', () => {
    expect(accuracyBy([attempt(), attempt()], () => null)).toEqual([])
  })
})

describe('pares mais trocados', () => {
  it('conta nos dois sentidos e destaca os três maiores', () => {
    const wrong = (expected: string, answered: string) => attempt({ expected, answered, correct: false })
    const pairs = confusionPairs([
      wrong('IV', 'IIm'),
      wrong('IIm', 'IV'),
      wrong('IV', 'IIm'),
      wrong('I', 'VIm'),
      wrong('VIm', 'I'),
      wrong('V7', 'IV'),
      wrong('I', 'IV'),
      attempt({ expected: 'IV' }), // certa: não conta
      attempt({ expected: 'IV', answered: null, correct: false }), // revelada: não conta
    ])
    expect(pairs).toEqual([
      { mode: 'major', a: 'IIm', b: 'IV', count: 3 },
      { mode: 'major', a: 'I', b: 'VIm', count: 2 },
      { mode: 'major', a: 'I', b: 'IV', count: 1 },
    ])
  })

  it('"V" e "V7" são o mesmo grau no par', () => {
    const pairs = confusionPairs([
      attempt({ expected: 'V', answered: 'IV', correct: false }),
      attempt({ expected: 'IV', answered: 'V7', correct: false }),
    ])
    expect(pairs).toEqual([{ mode: 'major', a: 'IV', b: 'V7', count: 2 }])
  })

  it('a mesma troca em tom maior e em tom menor são pares diferentes', () => {
    const minor = { tonic: 9, mode: 'minor' as const }
    const pairs = confusionPairs([
      attempt({ expected: 'IVm', answered: 'V7', correct: false, key: minor }),
      attempt({ expected: 'IVm', answered: 'V7', correct: false, key: minor }),
      attempt({ expected: 'IVm', answered: 'V7', correct: false }),
    ])
    expect(pairs).toEqual([
      { mode: 'minor', a: 'IVm', b: 'V7', count: 2 },
      { mode: 'major', a: 'IVm', b: 'V7', count: 1 },
    ])
  })

  it('sem erros, sem pares', () => {
    expect(confusionPairs([attempt(), attempt()])).toEqual([])
  })
})

describe('dados que vêm de fora (backup editado à mão)', () => {
  it('rótulo que não é grau fica fora das contas por grau, sem derrubar o painel', () => {
    const attempts = [
      attempt({ expected: 'IV', answered: 'IIm', correct: false }),
      attempt({ expected: 'xyz', answered: 'IIm', correct: false }),
      attempt({ expected: 'IV', answered: '???', correct: false }),
      attempt({ module: 'key', kind: undefined, expected: 'C:major', answered: 'A:minor', correct: false }),
    ]
    expect(accuracyByDegree(attempts).map((row) => [row.key, row.total])).toEqual([['IV', 2]])
    expect(confusionPairs(attempts)).toEqual([{ mode: 'major', a: 'IIm', b: 'IV', count: 1 }])
  })
})

describe('tipos de erro em "Qual é o tom?"', () => {
  it('conta por tipo, do mais comum para o menos comum, só nas respostas erradas de tom', () => {
    const wrong = (errorKind: Attempt['errorKind']) =>
      attempt({ module: 'key', kind: undefined, expected: 'C:major', answered: 'A:minor', correct: false, errorKind })
    const counts = keyErrorCounts([
      wrong('relative'),
      wrong('relative'),
      wrong('dominant'),
      wrong(undefined),
      attempt({ module: 'key', kind: undefined, expected: 'C:major', answered: 'C:major' }),
      attempt({ expected: 'IV', answered: 'IIm', correct: false, errorKind: 'same-function' }),
    ])
    expect(counts).toEqual([
      { kind: 'relative', count: 2 },
      { kind: 'dominant', count: 1 },
      { kind: 'other', count: 1 },
    ])
    expect(keyErrorCounts([])).toEqual([])
  })
})

describe('tempo e ajuda', () => {
  it('mediana', () => {
    expect(median([])).toBeNull()
    expect(median([5])).toBe(5)
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })

  it('tempo mediano por módulo; uma sequência do treino de graus conta uma vez', () => {
    const sequence = (at: string, responseMs: number) =>
      many(4, () => ({ module: 'degrees', kind: 'degree', sessionId: 'd1', at, responseMs }))
    const attempts = [
      ...sequence(on(30, 9, 0), 10_000),
      ...sequence(on(30, 9, 1), 20_000),
      ...sequence(on(30, 9, 2), 60_000),
      attempt({ responseMs: 1000 }),
      attempt({ responseMs: 3000 }),
    ]
    expect(medianResponseMs(attempts, 'degrees')).toBe(20_000)
    expect(medianResponseMs(attempts, 'flash')).toBe(2000)
    expect(medianResponseMs(attempts, 'key')).toBeNull()
  })

  it('tempo para achar o tom, semana a semana; semana sem resposta fica sem valor', () => {
    const key = (at: string, responseMs: number) =>
      attempt({ module: 'key', kind: undefined, sessionId: 'k1', at, expected: 'C:major', answered: 'C:major', responseMs })
    const attempts = [
      key(on(14, 9, 0), 50_000), // semana de 13/12
      key(on(15, 9, 0), 30_000),
      key(on(28, 9, 0), 20_000), // semana de 27/12 (a atual)
      key(on(29, 9, 0), 10_000),
      key(on(30, 9, 0), 40_000),
      attempt({ at: on(22, 9, 0), responseMs: 999 }), // relâmpago não entra
    ]
    const weeks = weeklyResponseMs(attempts, 'key', 3, NOW)
    expect(weeks.map((week) => [week.start.getDate(), week.total, week.medianMs])).toEqual([
      [13, 2, 40_000],
      [20, 0, null],
      [27, 3, 20_000],
    ])
    expect(weeklyResponseMs([], 'key', 2, NOW).every((week) => week.medianMs === null)).toBe(true)
  })

  it('repetições e dicas por resposta', () => {
    const attempts = [
      ...many(4, () => ({ module: 'degrees', sessionId: 'd1', at: on(30, 9, 0), replays: 2, hints: 1 })),
      ...many(4, () => ({ module: 'degrees', sessionId: 'd1', at: on(30, 9, 1), replays: 0, hints: 0 })),
    ]
    expect(helpPerAnswer(attempts, 'degrees')).toEqual({ replays: 1, hints: 0.5 })
    expect(helpPerAnswer(attempts, 'flash')).toBeNull()
  })

  it('tempo de prática soma os tempos de resposta, uma vez por sequência', () => {
    const attempts = [
      attempt({ at: on(30, 9, 0, 1), responseMs: 2000 }),
      attempt({ at: on(30, 9, 0, 5), responseMs: 4000 }),
      ...many(4, () => ({ module: 'degrees', sessionId: 'd1', at: on(30, 9, 5), responseMs: 30_000 })),
    ]
    expect(practiceMs(attempts)).toBe(36_000)
  })

  it('resposta demorada demais conta no máximo três minutos', () => {
    expect(practiceMs([attempt({ responseMs: 3_600_000 })])).toBe(180_000)
  })
})

describe('dias e sequência', () => {
  it('dias praticados são dias diferentes', () => {
    expect(practiceDays([attempt({ at: on(28, 8) }), attempt({ at: on(28, 22) }), attempt({ at: on(29, 8) })])).toBe(2)
    expect(practiceDays([])).toBe(0)
  })

  it('sequência conta os dias seguidos até hoje', () => {
    const attempts = [28, 29, 30].map((day) => attempt({ at: on(day) }))
    expect(streak(attempts, NOW)).toBe(3)
  })

  it('se hoje ainda não houve treino, a sequência de ontem continua', () => {
    const attempts = [27, 28, 29].map((day) => attempt({ at: on(day) }))
    expect(streak(attempts, NOW)).toBe(3)
  })

  it('um dia sem treino quebra a sequência', () => {
    expect(streak([attempt({ at: on(26) }), attempt({ at: on(27) }), attempt({ at: on(29) }), attempt({ at: on(30) })], NOW)).toBe(2)
    expect(streak([attempt({ at: on(27) })], NOW)).toBe(0)
    expect(streak([], NOW)).toBe(0)
  })

  it('várias tentativas no mesmo dia contam um dia', () => {
    expect(streak(many(10, (index) => ({ at: on(30, 9, index) })), NOW)).toBe(1)
  })

  it('practicedToday aceita um filtro', () => {
    const attempts = [attempt({ at: on(30, 8), sessionId: 'daily:x:flash' }), attempt({ at: on(29, 8), sessionId: 'solo' })]
    expect(practicedToday(attempts, NOW)).toBe(true)
    expect(practicedToday(attempts, NOW, (item) => item.sessionId.startsWith('daily:'))).toBe(true)
    expect(practicedToday(attempts, NOW, (item) => item.sessionId === 'solo')).toBe(false)
    expect(practicedToday([], NOW)).toBe(false)
  })
})

describe('semanas', () => {
  it('a semana começa no domingo', () => {
    const start = startOfWeek(NOW)
    expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()]).toEqual([2026, 11, 27, 0])
    expect(startOfWeek(new Date(2026, 11, 27, 0, 0, 0)).getDate()).toBe(27)
    expect(startOfWeek(new Date(2026, 11, 26, 23, 59, 0)).getDate()).toBe(20)
  })

  it('pode começar na segunda', () => {
    expect(startOfWeek(NOW, 1).getDate()).toBe(28)
    expect(startOfWeek(new Date(2026, 11, 27, 12, 0, 0), 1).getDate()).toBe(21)
  })

  it('compara esta semana com a anterior', () => {
    const attempts = [
      // semana anterior (20 a 26): 4 tentativas, 1 certa, 2 dias
      attempt({ at: on(21), correct: false, answered: 'IV' }),
      attempt({ at: on(21, 11), correct: false, answered: 'IV' }),
      attempt({ at: on(23), correct: false, answered: 'IV' }),
      attempt({ at: on(23, 11) }),
      // esta semana (27 a 2): 3 tentativas, todas certas, 3 dias
      attempt({ at: on(27), responseMs: 60_000 }),
      attempt({ at: on(28), responseMs: 60_000 }),
      attempt({ at: on(30), responseMs: 60_000 }),
      // mais antiga: fora das duas
      attempt({ at: on(10) }),
    ]
    const { current, previous } = weekComparison(attempts, NOW)
    expect(current).toMatchObject({ total: 3, correct: 3, accuracy: 1, minutes: 3, days: 3 })
    expect(previous).toMatchObject({ total: 4, correct: 1, accuracy: 0.25, days: 2 })
    expect(current.start.getDate()).toBe(27)
    expect(previous.start.getDate()).toBe(20)
  })

  it('série de semanas: da mais antiga para a atual, com as vazias no lugar', () => {
    const weeks = weeklyStats([attempt({ at: on(30) }), attempt({ at: on(14) })], 4, NOW)
    expect(weeks.map((week) => week.start.getDate())).toEqual([6, 13, 20, 27])
    expect(weeks.map((week) => week.total)).toEqual([0, 1, 0, 1])
    expect(weeks[0].accuracy).toBe(0)
  })
})

describe('regra de avanço de nível (SPEC 2)', () => {
  /** 30 tentativas do nível 1, espalhadas pelos dias dados, com `wrong` erradas. */
  function level1(days: number[], wrong: number, count = 30): Attempt[] {
    return many(count, (index) => ({
      module: 'degrees',
      kind: 'degree',
      level: 1,
      at: on(days[index % days.length], 10, index),
      correct: index >= wrong,
    }))
  }

  it('padrão: 80% nas últimas 30 tentativas do nível, em 3 dias diferentes', () => {
    expect(DEFAULT_ADVANCE_RULE).toEqual({ minAccuracy: 0.8, window: 30, minDays: 3 })
  })

  it('cumprida a regra, sugere avançar', () => {
    expect(levelProgress(level1([27, 28, 29], 6), 'degrees', 1)).toEqual({ total: 30, accuracy: 0.8, days: 3, ready: true })
  })

  it('79% não basta', () => {
    expect(levelProgress(level1([27, 28, 29], 7), 'degrees', 1).ready).toBe(false)
  })

  it('menos de 30 tentativas não basta', () => {
    const progress = levelProgress(level1([27, 28, 29], 0, 29), 'degrees', 1)
    expect(progress).toMatchObject({ total: 29, accuracy: 1, ready: false })
  })

  it('em só dois dias não basta', () => {
    expect(levelProgress(level1([28, 29], 0), 'degrees', 1)).toMatchObject({ days: 2, ready: false })
  })

  it('só valem as últimas 30: erros antigos saem da conta', () => {
    const old = many(20, (index) => ({ module: 'degrees', level: 1, at: on(1, 10, index), correct: false, answered: 'IV' }))
    expect(levelProgress([...old, ...level1([27, 28, 29], 0)], 'degrees', 1)).toMatchObject({ total: 30, accuracy: 1, ready: true })
  })

  it('tentativas de outro módulo ou de outro nível não contam', () => {
    const attempts = level1([27, 28, 29], 0)
    expect(levelProgress(attempts, 'flash', 1)).toMatchObject({ total: 0, ready: false })
    expect(levelProgress(attempts, 'degrees', 2)).toMatchObject({ total: 0, ready: false })
  })

  it('no nível 4 não há para onde avançar', () => {
    const attempts = level1([27, 28, 29], 0).map((item) => ({ ...item, level: 4 as const }))
    expect(levelProgress(attempts, 'degrees', 4)).toMatchObject({ total: 30, accuracy: 1, ready: false })
  })

  it('aceita outra regra', () => {
    const attempts = level1([28, 29], 3, 10)
    expect(levelProgress(attempts, 'degrees', 1, { minAccuracy: 0.7, window: 10, minDays: 2 }).ready).toBe(true)
  })

  it('em "Qual é o tom?", respostas com música real não contam para o nível da cadência', () => {
    const real = many(30, (index) => ({
      module: 'key',
      kind: undefined,
      source: 'song',
      songId: 'm1',
      level: 1,
      at: on([27, 28, 29][index % 3], 10, index),
    }))
    expect(levelProgress(real, 'key', 1)).toMatchObject({ total: 0, ready: false })

    const synth = real.map((item) => ({ ...item, source: 'synth' as const, songId: undefined }))
    expect(levelProgress(synth, 'key', 1)).toMatchObject({ total: 30, ready: true })
    // Misturadas, só as sintetizadas entram na janela.
    expect(levelProgress([...synth.slice(0, 12), ...real], 'key', 1)).toMatchObject({ total: 12, ready: false })
  })
})

describe('nível em "Tirar o trecho"', () => {
  it('acertar partes mais difíceis que o nível escolhido também conta para subir', () => {
    const answers = many(30, (index) => ({
      module: 'sequence',
      kind: undefined,
      source: 'song',
      songId: 'm1',
      sectionId: 'refrao',
      level: 2,
      at: on([27, 28, 29][index % 3], 10, index),
    }))
    expect(levelProgress(answers, 'sequence', 1)).toMatchObject({ total: 30, ready: true })
    expect(levelProgress(answers, 'sequence', 2)).toMatchObject({ total: 30, ready: true })
    // O contrário não vale: parte fácil não prova o nível de cima.
    expect(levelProgress(answers, 'sequence', 3)).toMatchObject({ total: 0, ready: false })
  })
})

describe('"Tirar o trecho" nas estatísticas', () => {
  const chord = (expected: string, answered: string | null, fields: Partial<Attempt> = {}): Attempt =>
    attempt({
      module: 'sequence',
      kind: undefined,
      source: 'song',
      songId: 'samba',
      sectionId: 'refrao',
      sessionId: 'trecho-1',
      at: on(29, 10),
      expected,
      answered,
      correct: expected === answered,
      responseMs: 5 * 60_000,
      ...fields,
    })

  it('os acordes entram no acerto por grau e nos pares trocados', () => {
    const attempts = [chord('I', 'I'), chord('IV', 'IIm'), chord('V7', null)]
    expect(accuracyByDegree(attempts).map((row) => [row.key, row.correct, row.total])).toEqual([
      ['I', 1, 1],
      ['IV', 0, 1],
      ['V7', 0, 1],
    ])
    expect(confusionPairs(attempts)).toEqual([{ mode: 'major', a: 'IIm', b: 'IV', count: 1 }])
  })

  it('o tempo da parte conta uma vez, e até 10 minutos', () => {
    expect(practiceMs([chord('I', 'I'), chord('IV', 'IV'), chord('V7', 'V7')])).toBe(5 * 60_000)
    expect(practiceMs([chord('I', 'I', { responseMs: 25 * 60_000 })])).toBe(10 * 60_000)
    // Nos outros treinos o teto continua 3 minutos.
    expect(practiceMs([attempt({ responseMs: 25 * 60_000 })])).toBe(3 * 60_000)
    expect(medianResponseMs([chord('I', 'I'), chord('IV', 'IV')], 'sequence')).toBe(5 * 60_000)
  })
})

describe('músicas trabalhadas (SPEC 10.4)', () => {
  const real = (songId: string, day: number, correct: boolean, minute = 0): Attempt =>
    attempt({ module: 'key', kind: undefined, source: 'song', songId, at: on(day, 10, minute), correct, expected: 'D:major' })

  it('acerto por música, da trabalhada mais recentemente para a mais antiga', () => {
    const attempts = [
      real('samba', 27, false),
      real('samba', 28, true),
      real('samba', 29, true),
      real('choro', 30, false),
      real('valsa', 26, true),
    ]
    expect(accuracyBySong(attempts)).toEqual([
      { songId: 'choro', lastAt: on(30), total: 1, correct: 0, accuracy: 0 },
      { songId: 'samba', lastAt: on(29), total: 3, correct: 2, accuracy: 2 / 3 },
      { songId: 'valsa', lastAt: on(26), total: 1, correct: 1, accuracy: 1 },
    ])
  })

  it('só entram as respostas com música: as sintetizadas e as sem música ficam de fora', () => {
    const attempts = [
      attempt({ module: 'key', kind: undefined, expected: 'D:major' }),
      attempt({ module: 'key', kind: undefined, source: 'song', expected: 'D:major' }),
      attempt(),
    ]
    expect(accuracyBySong(attempts)).toEqual([])
  })

  it('olha só as últimas 30 respostas de cada música', () => {
    const old = many(10, (index) => real('samba', 1, false, index))
    const recent = many(30, (index) => real('samba', 20, true, index))
    expect(accuracyBySong([...old, ...recent])).toMatchObject([{ songId: 'samba', total: 30, correct: 30, accuracy: 1 }])
  })
})
