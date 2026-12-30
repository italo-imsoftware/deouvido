/**
 * Treino do dia (SPEC, seção 7): sessão guiada de 10 minutos, em três partes.
 * A terceira é de música real quando há músicas com o tom cadastrado e rede:
 * achar o tom e, se a música tem partes com acordes, tirar uma delas. Sem isso,
 * é "Qual é o tom?" com som sintetizado.
 */

import type { Attempt, ModuleId } from '../data/types.ts'

export interface PartScore {
  right: number
  total: number
}

/** O que uma tela de treino recebe quando roda como parte do Treino do dia. */
export interface DailyPart {
  /** Sessão desta parte, no formato "daily:<id>:<módulo>". */
  sessionId: string
  /** Tempo reservado para a parte, em milissegundos. */
  budgetMs: number
  /** "Parte 2 de 3", para o cabeçalho. */
  label: string
  onDone: (score: PartScore) => void
}

export interface DailyStep {
  module: Extract<ModuleId, 'flash' | 'degrees' | 'key'>
  minutes: number
  title: string
  text: string
}

export const DAILY_PLAN: readonly DailyStep[] = [
  {
    module: 'flash',
    minutes: 2,
    title: 'Campo harmônico',
    text: 'Sem som: o app diz o tom e pergunta o acorde ou o grau.',
  },
  {
    module: 'degrees',
    minutes: 4,
    title: 'Treino de graus',
    text: 'O app toca quatro acordes e você marca o grau de cada um.',
  },
  {
    module: 'key',
    minutes: 4,
    title: 'Qual é o tom?',
    text: 'O app toca uma cadência e você acha a casa: a nota e se é maior ou menor.',
  },
]

export const DAILY_MINUTES = DAILY_PLAN.reduce((total, step) => total + step.minutes, 0)

const PREFIX = 'daily:'

export function dailySessionId(dailyId: string, module: ModuleId): string {
  return `${PREFIX}${dailyId}:${module}`
}

/** A sessão de outro treino dentro da mesma parte do Treino do dia. */
export function siblingSessionId(sessionId: string, module: ModuleId): string {
  return `${sessionId.slice(0, sessionId.lastIndexOf(':'))}:${module}`
}

export function isDailySession(sessionId: string): boolean {
  return sessionId.startsWith(PREFIX)
}

/** O Treino do dia conta como feito quando a última parte teve alguma resposta. */
export function isDailyCompletion(attempt: Attempt): boolean {
  return isDailySession(attempt.sessionId) && attempt.module === DAILY_PLAN[DAILY_PLAN.length - 1].module
}

/** "3:05" */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
