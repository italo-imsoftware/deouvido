/**
 * Seleção de exercícios (SPEC, seção 10.2): o que foi mais errado recentemente
 * aparece mais. Peso de um item = 1 + 3 × taxa de erro nas últimas 20
 * tentativas dele; item que nunca apareceu entra com peso 2.
 */

import type { Attempt, ModuleId } from '../data/types.ts'
import { canonicalDegreeLabel, keyName } from '../theory/index.ts'

export const RECENT = 20
export const NEW_ITEM_WEIGHT = 2

/** Peso de um item a partir dos resultados dele, do mais antigo para o mais novo. */
export function itemWeight(results: readonly boolean[]): number {
  if (results.length === 0) return NEW_ITEM_WEIGHT
  const recent = results.slice(-RECENT)
  const errors = recent.filter((correct) => !correct).length
  return 1 + (3 * errors) / recent.length
}

type WeightOf = (item: string) => number

/** Tabela de pesos: agrupa as tentativas por item. Item sem tentativa recebe o peso de item novo. */
export function weightTable(attempts: readonly Attempt[], itemOf: (attempt: Attempt) => string | null): WeightOf {
  const results = new Map<string, boolean[]>()
  for (const attempt of [...attempts].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) {
    const item = itemOf(attempt)
    if (item === null) continue
    const list = results.get(item)
    if (list) list.push(attempt.correct)
    else results.set(item, [attempt.correct])
  }
  const weights = new Map([...results].map(([item, list]) => [item, itemWeight(list)]))
  return (item) => weights.get(item) ?? NEW_ITEM_WEIGHT
}

/** Pesos usados no sorteio de um treino: por tom, por grau e por clichê. */
export interface SamplingWeights {
  key: WeightOf
  degree: WeightOf
  cliche: WeightOf
}

/** Sem histórico, tudo pesa igual. */
export const UNIFORM_WEIGHTS: SamplingWeights = {
  key: () => 1,
  degree: () => 1,
  cliche: () => 1,
}

/**
 * Pesos de um módulo, a partir das tentativas dele. Graus contam as perguntas
 * em que o esperado é um grau (relâmpago e treino de graus); clichês, as do
 * subexercício de clichês. Em "Qual é o tom?" só o peso por tom tem histórico.
 */
export function samplingWeights(attempts: readonly Attempt[], module: ModuleId): SamplingWeights {
  const own = attempts.filter((attempt) => attempt.module === module)
  const asksDegree = (attempt: Attempt) =>
    module === 'flash' || (module === 'degrees' && (attempt.kind ?? 'degree') === 'degree')
  return {
    key: weightTable(own, (attempt) => keyName(attempt.key)),
    degree: weightTable(own, (attempt) => (asksDegree(attempt) ? canonicalDegreeLabel(attempt.expected) : null)),
    cliche: weightTable(own, (attempt) => (attempt.kind === 'cliche' ? attempt.expected : null)),
  }
}
