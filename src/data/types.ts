/** Modelo de dados (SPEC, seção 9). Tudo fica no aparelho, em IndexedDB. */

import type { TimbreId } from '../audio/pluck.ts'
import type { Key, Level } from '../theory/index.ts'

export type ModuleId = 'flash' | 'degrees' | 'key' | 'sequence' | 'next'

/**
 * Tipo de pergunta dentro do módulo. É uma extensão ao modelo da SPEC: sem ela
 * não dá para separar, nas estatísticas, os subexercícios do mesmo módulo.
 *
 * - `flash`: `degree-to-chord` (tom + grau → acorde), `chord-to-degree`
 *   (tom + acorde → grau), `prepares` (que acorde prepara o alvo).
 * - `degrees`: `degree` (grau de cada acorde), `function` (T, SD ou D),
 *   `cliche` (qual sequência conhecida tocou).
 */
export type AttemptKind = 'degree-to-chord' | 'chord-to-degree' | 'prepares' | 'degree' | 'function' | 'cliche'

export type ErrorKind = 'relative' | 'parallel' | 'dominant' | 'subdominant' | 'same-function' | 'other'

/** Uma resposta do usuário. O registro é só de inclusão; as estatísticas saem dele. */
export interface Attempt {
  id: string
  /** ISO 8601. */
  at: string
  sessionId: string
  module: ModuleId
  source: 'synth' | 'song'
  songId?: string
  sectionId?: string
  key: Key
  level: Level
  /**
   * Rótulo de grau; função ("SD") ou clichê ("I–IV–V7–I") nos subexercícios;
   * tom ("D:major") em "Qual é o tom?".
   */
  expected: string
  /** `null` quando o usuário revelou sem responder. */
  answered: string | null
  correct: boolean
  errorKind?: ErrorKind
  /**
   * Tempo até responder. No treino de graus, os quatro acordes de uma
   * sequência guardam o tempo da sequência inteira.
   */
  responseMs: number
  replays: number
  hints: number
  kind?: AttemptKind
}

export interface Settings {
  level: Record<ModuleId, Level>
  preferredKeys: Key[]
  /** MIDI das cordas, da 4ª para a 1ª. */
  tuning: number[]
  showAs: 'degrees' | 'names'
  /** 0 a 1. */
  bassVolume: number
  tapLatencyMs: number
  /** Timbre do cavaquinho. Extensão ao modelo da SPEC, pedida na validação do M1. */
  timbre: TimbreId
  /** Acerto exigido pela regra de avanço de nível, de 0 a 1 (SPEC 2: "ajustável em configurações"). */
  advanceAccuracy: number
}
