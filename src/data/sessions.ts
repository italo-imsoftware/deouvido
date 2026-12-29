/** Resumo das sessões, derivado do registro de tentativas. */

import type { Level } from '../theory/index.ts'
import type { Attempt, AttemptKind, ModuleId } from './types.ts'

export interface SessionSummary {
  sessionId: string
  module: ModuleId
  kind?: AttemptKind
  level: Level
  /** ISO 8601 da primeira e da última tentativa. */
  startedAt: string
  endedAt: string
  total: number
  correct: number
  /** Respostas da sessão dadas com música real. */
  withSong: number
}

/** Agrupa as tentativas por sessão. Devolve da sessão mais recente para a mais antiga. */
export function summarizeSessions(attempts: readonly Attempt[]): SessionSummary[] {
  const sessions = new Map<string, SessionSummary>()
  for (const attempt of attempts) {
    const session = sessions.get(attempt.sessionId)
    if (!session) {
      sessions.set(attempt.sessionId, {
        sessionId: attempt.sessionId,
        module: attempt.module,
        kind: attempt.kind,
        level: attempt.level,
        startedAt: attempt.at,
        endedAt: attempt.at,
        total: 1,
        correct: attempt.correct ? 1 : 0,
        withSong: attempt.source === 'song' ? 1 : 0,
      })
      continue
    }
    session.total += 1
    if (attempt.source === 'song') session.withSong += 1
    if (attempt.correct) session.correct += 1
    if (attempt.at < session.startedAt) session.startedAt = attempt.at
    if (attempt.at > session.endedAt) session.endedAt = attempt.at
  }
  return [...sessions.values()].sort((a, b) => b.endedAt.localeCompare(a.endedAt))
}

/** Sessão mais recente de um módulo, se houver. */
export function lastSessionOf(sessions: readonly SessionSummary[], module: ModuleId): SessionSummary | undefined {
  return sessions.find((session) => session.module === module)
}
