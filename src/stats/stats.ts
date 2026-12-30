/**
 * Estatísticas (SPEC, seção 10.1). Tudo é derivado do registro de tentativas:
 * nada aqui é gravado. As funções são puras e recebem "agora" como parâmetro,
 * para poderem ser testadas.
 */

import type { Attempt, AttemptKind, ModuleId } from '../data/types.ts'
import { canonicalDegreeLabel, degreeSemitones, keyName, parseDegreeLabel, type Level, type Mode } from '../theory/index.ts'

/** Janela móvel: as taxas de acerto olham as últimas 30 tentativas de cada item. */
export const WINDOW = 30
/** Uma resposta que demorou mais que isto não conta inteira como tempo de prática. */
const MAX_COUNTED_MS = 3 * 60_000
/** Tirar uma parte de música leva mais que responder uma pergunta. */
const MAX_COUNTED_SEQUENCE_MS = 10 * 60_000

export interface Rate {
  total: number
  correct: number
  /** 0 a 1. */
  accuracy: number
}

export interface GroupRate<K> extends Rate {
  key: K
}

function rateOf(attempts: readonly Attempt[]): Rate {
  const correct = attempts.filter((attempt) => attempt.correct).length
  return { total: attempts.length, correct, accuracy: attempts.length ? correct / attempts.length : 0 }
}

function byTime(a: Attempt, b: Attempt): number {
  return a.at < b.at ? -1 : a.at > b.at ? 1 : 0
}

/** Tentativa em que o esperado é um grau (e não uma função, um clichê ou um tom). */
export function isDegreeAttempt(attempt: Attempt): boolean {
  if (attempt.module === 'flash' || attempt.module === 'sequence') return true
  return attempt.module === 'degrees' && (attempt.kind ?? 'degree') === 'degree'
}

/**
 * Taxa de acerto por grupo, olhando só as últimas `window` tentativas de cada
 * grupo. `groupOf` devolve `null` para tentativas que não entram na conta.
 */
export function accuracyBy<K extends string | number>(
  attempts: readonly Attempt[],
  groupOf: (attempt: Attempt) => K | null,
  window = WINDOW,
): Array<GroupRate<K>> {
  const groups = new Map<K, Attempt[]>()
  for (const attempt of [...attempts].sort(byTime)) {
    const key = groupOf(attempt)
    if (key === null) continue
    const group = groups.get(key)
    if (group) group.push(attempt)
    else groups.set(key, [attempt])
  }
  return [...groups].map(([key, group]) => ({ key, ...rateOf(group.slice(-window)) }))
}

/** Acerto por grau, na ordem da escala (I, IIm, … VII). */
export function accuracyByDegree(attempts: readonly Attempt[]): Array<GroupRate<string>> {
  const position = (label: string) => degreeSemitones(parseDegreeLabel(label)!)
  return accuracyBy(attempts, (attempt) => (isDegreeAttempt(attempt) ? canonicalDegreeLabel(attempt.expected) : null)).sort(
    (a, b) => position(a.key) - position(b.key),
  )
}

/** Acerto por tom, do que mais se erra para o que menos se erra. */
export function accuracyByKey(attempts: readonly Attempt[]): Array<GroupRate<string>> {
  return accuracyBy(attempts, (attempt) => keyName(attempt.key)).sort((a, b) => a.accuracy - b.accuracy || b.total - a.total)
}

export interface ModuleRate extends Rate {
  module: ModuleId
  kind?: AttemptKind
}

/** Acerto por módulo; no treino de graus, separado por subexercício. */
export function accuracyByModule(attempts: readonly Attempt[]): ModuleRate[] {
  const label = (attempt: Attempt) => (attempt.module === 'degrees' ? `degrees:${attempt.kind ?? 'degree'}` : attempt.module)
  return accuracyBy(attempts, label).map(({ key, ...rate }) => {
    const [module, kind] = key.split(':') as [ModuleId, AttemptKind | undefined]
    return { module, kind, ...rate }
  })
}

export function accuracyByLevel(attempts: readonly Attempt[]): Array<GroupRate<Level>> {
  return accuracyBy(attempts, (attempt) => attempt.level).sort((a, b) => a.key - b.key)
}

export interface ConfusionPair {
  /** Modo do tom em que a troca aconteceu: "IVm" não é o mesmo acorde em maior e em menor. */
  mode: Mode
  /** Os dois graus trocados, em ordem alfabética. */
  a: string
  b: string
  count: number
}

/**
 * Pares de graus mais trocados entre si, nas tentativas recentes. O par conta
 * nos dois sentidos: responder IIm para IV ou IV para IIm.
 */
export function confusionPairs(attempts: readonly Attempt[], limit = 3, recent = 300): ConfusionPair[] {
  const counts = new Map<string, ConfusionPair>()
  const degrees = attempts.filter(isDegreeAttempt).sort(byTime).slice(-recent)
  for (const attempt of degrees) {
    if (attempt.correct || attempt.answered === null) continue
    const expected = canonicalDegreeLabel(attempt.expected)
    const answered = canonicalDegreeLabel(attempt.answered)
    if (expected === null || answered === null) continue
    const [a, b] = [expected, answered].sort()
    const mode = attempt.key.mode
    const key = `${mode}|${a}|${b}`
    const pair = counts.get(key)
    if (pair) pair.count += 1
    else counts.set(key, { mode, a, b, count: 1 })
  }
  return [...counts.values()].sort((x, y) => y.count - x.count || x.a.localeCompare(y.a)).slice(0, limit)
}

export interface KeyErrorCount {
  kind: NonNullable<Attempt['errorKind']>
  count: number
}

/** Em "Qual é o tom?", quantas vezes cada tipo de erro aconteceu nas respostas recentes. */
export function keyErrorCounts(attempts: readonly Attempt[], recent = 100): KeyErrorCount[] {
  const counts = new Map<KeyErrorCount['kind'], number>()
  const wrong = attempts.filter((attempt) => attempt.module === 'key' && !attempt.correct).sort(byTime).slice(-recent)
  for (const attempt of wrong) {
    const kind = attempt.errorKind ?? 'other'
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }
  return [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count)
}

export interface SongRate extends Rate {
  songId: string
  /** ISO 8601 da resposta mais recente com a música. */
  lastAt: string
}

/**
 * Músicas trabalhadas (SPEC 10.4): acerto nas últimas respostas de cada
 * música, da trabalhada mais recentemente para a mais antiga.
 */
export function accuracyBySong(attempts: readonly Attempt[]): SongRate[] {
  const songIdOf = (attempt: Attempt) => (attempt.source === 'song' && attempt.songId ? attempt.songId : null)
  const lastAt = new Map<string, string>()
  for (const attempt of attempts) {
    const songId = songIdOf(attempt)
    if (songId !== null && attempt.at > (lastAt.get(songId) ?? '')) lastAt.set(songId, attempt.at)
  }
  return accuracyBy(attempts, songIdOf)
    .map(({ key, ...rate }) => ({ songId: key, lastAt: lastAt.get(key)!, ...rate }))
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0))
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** Uma resposta do usuário: os acordes de uma mesma sequência são uma só. */
function answers(attempts: readonly Attempt[]): Attempt[] {
  const seen = new Set<string>()
  return attempts.filter((attempt) => {
    const key = `${attempt.sessionId}|${attempt.at}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Tempo mediano de resposta de um módulo, em milissegundos. */
export function medianResponseMs(attempts: readonly Attempt[], module: ModuleId): number | null {
  return median(answers(attempts.filter((attempt) => attempt.module === module)).map((attempt) => attempt.responseMs))
}

/** Repetições e dicas usadas, em média, por resposta do módulo. */
export function helpPerAnswer(attempts: readonly Attempt[], module: ModuleId): { replays: number; hints: number } | null {
  const list = answers(attempts.filter((attempt) => attempt.module === module))
  if (list.length === 0) return null
  const sum = (pick: (attempt: Attempt) => number) => list.reduce((total, attempt) => total + pick(attempt), 0)
  return { replays: sum((a) => a.replays) / list.length, hints: sum((a) => a.hints) / list.length }
}

/** Tempo de prática: a soma dos tempos de resposta. */
export function practiceMs(attempts: readonly Attempt[]): number {
  return answers(attempts).reduce(
    (total, attempt) =>
      total + Math.min(attempt.responseMs, attempt.module === 'sequence' ? MAX_COUNTED_SEQUENCE_MS : MAX_COUNTED_MS),
    0,
  )
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** Dia local, como "2026-12-29". */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Quantos dias diferentes têm alguma tentativa. */
export function practiceDays(attempts: readonly Attempt[]): number {
  return new Set(attempts.map((attempt) => dayKey(new Date(attempt.at)))).size
}

/**
 * Sequência de dias seguidos de prática. Conta até hoje; se hoje ainda não
 * houve prática, a sequência de ontem continua valendo.
 */
export function streak(attempts: readonly Attempt[], now: Date = new Date()): number {
  const days = new Set(attempts.map((attempt) => dayKey(new Date(attempt.at))))
  const cursor = startOfDay(now)
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let count = 0
  while (days.has(dayKey(cursor))) {
    count += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return count
}

/** Início da semana de `date`. Padrão: domingo, como no calendário brasileiro. */
export function startOfWeek(date: Date, weekStartsOn = 0): Date {
  const start = startOfDay(date)
  start.setDate(start.getDate() - ((start.getDay() - weekStartsOn + 7) % 7))
  return start
}

export interface WeekStats extends Rate {
  /** Primeiro dia da semana. */
  start: Date
  minutes: number
  days: number
}

function weekStats(attempts: readonly Attempt[], start: Date): WeekStats {
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  const inWeek = attempts.filter((attempt) => {
    const at = new Date(attempt.at)
    return at >= start && at < end
  })
  return { start, ...rateOf(inWeek), minutes: practiceMs(inWeek) / 60_000, days: practiceDays(inWeek) }
}

/** As últimas `count` semanas, da mais antiga para a atual. */
export function weeklyStats(attempts: readonly Attempt[], count = 8, now: Date = new Date(), weekStartsOn = 0): WeekStats[] {
  const current = startOfWeek(now, weekStartsOn)
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(current)
    start.setDate(start.getDate() - 7 * (count - 1 - index))
    return weekStats(attempts, start)
  })
}

export interface WeekTime {
  /** Primeiro dia da semana. */
  start: Date
  /** Respostas do módulo na semana. */
  total: number
  /** Mediana do tempo de resposta; `null` em semana sem resposta. */
  medianMs: number | null
}

/** Tempo mediano de resposta de um módulo, semana a semana, da mais antiga para a atual. */
export function weeklyResponseMs(
  attempts: readonly Attempt[],
  module: ModuleId,
  count = 8,
  now: Date = new Date(),
  weekStartsOn = 0,
): WeekTime[] {
  const own = answers(attempts.filter((attempt) => attempt.module === module))
  const current = startOfWeek(now, weekStartsOn)
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(current)
    start.setDate(start.getDate() - 7 * (count - 1 - index))
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    const inWeek = own.filter((attempt) => {
      const at = new Date(attempt.at)
      return at >= start && at < end
    })
    return { start, total: inWeek.length, medianMs: median(inWeek.map((attempt) => attempt.responseMs)) }
  })
}

/** Esta semana e a anterior, para comparar. */
export function weekComparison(
  attempts: readonly Attempt[],
  now: Date = new Date(),
  weekStartsOn = 0,
): { current: WeekStats; previous: WeekStats } {
  const [previous, current] = weeklyStats(attempts, 2, now, weekStartsOn)
  return { current, previous }
}

/** Há alguma tentativa hoje numa sessão que satisfaz `matches`? */
export function practicedToday(
  attempts: readonly Attempt[],
  now: Date = new Date(),
  matches: (attempt: Attempt) => boolean = () => true,
): boolean {
  const today = dayKey(now)
  return attempts.some((attempt) => matches(attempt) && dayKey(new Date(attempt.at)) === today)
}
