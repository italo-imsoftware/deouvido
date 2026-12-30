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
   * Tempo até responder. No treino de graus e em "Tirar o trecho", os acordes
   * de uma sequência guardam o tempo da sequência inteira.
   */
  responseMs: number
  replays: number
  hints: number
  kind?: AttemptKind
}

/** Um acorde do gabarito: o grau e, quando marcado, o tempo em que ele entra. */
export interface ChordEvent {
  /** "I", "IIm", "V7", "VI7", "bVII", "IVm". */
  degree: string
  /** Segundo em que o acorde entra. Vem do modo de marcação (M5). */
  t?: number
}

export interface Section {
  id: string
  /** "Introdução", "Parte A", "Refrão". */
  name: string
  /** Só se a seção modula. */
  key?: Key
  /** Em segundos. */
  start?: number
  end?: number
  chords: ChordEvent[]
}

/** O player incorporado toca esta gravação? `unknown` enquanto ninguém tentou. */
export type Playable = 'ok' | 'blocked' | 'unknown'

/**
 * Uma música da biblioteca (SPEC, seções 8.3 e 9). O gabarito tem só tom, nomes
 * de seção e graus: letra nunca é guardada.
 */
export interface Song {
  id: string
  title: string
  artist?: string
  /** Vídeo do YouTube: 11 caracteres. */
  videoId: string
  /** Tom da gravação desse vídeo. */
  key?: Key
  /** Trecho para "Qual é o tom?", em segundos. */
  excerpt?: { start: number; end?: number }
  sections: Section[]
  /** O usuário conferiu o gabarito tocando junto. */
  verified: boolean
  /** De onde veio o gabarito: "cifra", "tirada por mim", "informado por mim". */
  source?: string
  playable: Playable
  /**
   * Quando `playable` foi observado (ISO 8601). Extensão ao modelo da SPEC: a
   * observação vale por 30 dias e depois volta a `unknown`, porque o dono do
   * vídeo pode mudar a permissão.
   */
  playableAt?: string
  /** Quando a música entrou na biblioteca (ISO 8601). Extensão ao modelo da SPEC. */
  addedAt?: string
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
  /** Em "Tirar o trecho", não dizer quantos acordes a parte tem (SPEC, M-D: nível avançado). */
  hideCount: boolean
}
