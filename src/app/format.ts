/** Textos de data e de módulo usados em mais de uma tela. */

import type { AttemptKind, ModuleId } from '../data/types.ts'

const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** "hoje, 21:40", "ontem, 08:15" ou "26/12, 19:02". */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  const day = days === 0 ? 'hoje' : days === 1 ? 'ontem' : DAY.format(date)
  return `${day}, ${TIME.format(date)}`
}

export const MODULE_NAMES: Record<ModuleId, string> = {
  flash: 'Relâmpago',
  degrees: 'Treino de graus',
  key: 'Qual é o tom?',
  sequence: 'Tirar o trecho',
  next: 'Próximo acorde',
}

const KIND_NAMES: Partial<Record<AttemptKind, string>> = {
  function: 'função',
  cliche: 'clichês',
}

/** Nome do módulo, com o subexercício quando não é o principal. */
export function sessionName(module: ModuleId, kind?: AttemptKind): string {
  const sub = kind ? KIND_NAMES[kind] : undefined
  return sub ? `${MODULE_NAMES[module]} · ${sub}` : MODULE_NAMES[module]
}

/**
 * Variação entre dois períodos: seta e diferença, sem cor de status (verde e
 * vermelho são das funções harmônicas). O período de comparação é dito uma vez
 * no título do bloco. `null` quando não há base de comparação.
 */
export function describeDelta(current: number, previous: number | null, unit = ''): string | null {
  if (previous === null) return null
  const difference = Math.round(current - previous)
  if (difference === 0) return '= igual'
  return `${difference > 0 ? '▲' : '▼'} ${Math.abs(difference)}${unit}`
}
