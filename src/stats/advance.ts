/**
 * Regra de avanço de nível (SPEC, seção 2): acerto de pelo menos 80% nas
 * últimas 30 tentativas do nível, em pelo menos 3 dias diferentes.
 * O app só sugere; quem troca o nível é o usuário.
 */

import type { Attempt, ModuleId } from '../data/types.ts'
import type { Level } from '../theory/index.ts'
import { dayKey } from './stats.ts'

export interface AdvanceRule {
  /** 0 a 1. */
  minAccuracy: number
  /** Quantas tentativas recentes do nível entram na conta. */
  window: number
  minDays: number
}

export const DEFAULT_ADVANCE_RULE: AdvanceRule = { minAccuracy: 0.8, window: 30, minDays: 3 }

export interface LevelProgress {
  /** Tentativas consideradas: as últimas do módulo nesse nível, até o tamanho da janela. */
  total: number
  accuracy: number
  /** Dias diferentes entre essas tentativas. */
  days: number
  /** A regra foi cumprida e ainda há nível acima. */
  ready: boolean
}

export function levelProgress(
  attempts: readonly Attempt[],
  module: ModuleId,
  level: Level,
  rule: AdvanceRule = DEFAULT_ADVANCE_RULE,
): LevelProgress {
  const counts = (attempt: Attempt) => {
    if (attempt.module !== module) return false
    // Em "Tirar o trecho" quem manda no nível é a música: a parte mais difícil que
    // o nível escolhido também mostra que ele está dominado.
    if (module === 'sequence') return attempt.level >= level
    // Em "Qual é o tom?" o nível escolhe a cadência sintetizada. As respostas com
    // música real ficam de fora: com poucas músicas, o tom acaba decorado.
    return attempt.level === level && !(module === 'key' && attempt.source === 'song')
  }
  const recent = attempts
    .filter(counts)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(-rule.window)
  const correct = recent.filter((attempt) => attempt.correct).length
  const accuracy = recent.length ? correct / recent.length : 0
  const days = new Set(recent.map((attempt) => dayKey(new Date(attempt.at)))).size
  return {
    total: recent.length,
    accuracy,
    days,
    ready: level < 4 && recent.length >= rule.window && accuracy >= rule.minAccuracy && days >= rule.minDays,
  }
}
