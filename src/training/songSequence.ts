/**
 * "Tirar o trecho" (M-D): regras de uma parte de música real. Monta a paleta,
 * corrige casa a casa ou por alinhamento e gera as tentativas. Sem UI.
 */

import type { Attempt, Section, Settings, Song } from '../data/types.ts'
import {
  canonicalDegreeLabel,
  chordToDegree,
  degreeFunction,
  degreeToChord,
  levelVocabulary,
  sameDegree,
  sameKey,
  songLevel,
  type Key,
  type Level,
  type Mode,
} from '../theory/index.ts'
import { degreeErrorKind, degreeFeedback } from './feedback.ts'
import { weightedPick, type Rng } from './random.ts'
import { weightTable } from './weights.ts'

/** Nomes de parte oferecidos num toque. */
export const PART_NAMES = ['Introdução', 'Parte A', 'Parte B', 'Refrão', 'Ponte', 'Final'] as const

// ---------------------------------------------------------------------------
// A parte
// ---------------------------------------------------------------------------

/** Tom da parte: o dela, se ela modula; senão, o da música. */
export function sectionKey(song: Pick<Song, 'key'>, section: Pick<Section, 'key'>): Key | undefined {
  return section.key ?? song.key
}

/** Partes que dá para treinar: com acordes e com tom conhecido. */
export function trainableSections(song: Pick<Song, 'key' | 'sections'>): Section[] {
  return song.sections.filter((section) => section.chords.length > 0 && sectionKey(song, section) !== undefined)
}

export interface PartWindow {
  start: number
  /** Sem fim marcado, a parte não para nem repete sozinha. */
  end?: number
}

/** De onde a parte toca. Sem começo marcado, vale o do trecho do treino, ou o começo da música. */
export function sectionWindow(song: Pick<Song, 'excerpt'>, section: Pick<Section, 'start' | 'end'>): PartWindow {
  const start = section.start ?? song.excerpt?.start ?? 0
  return section.end !== undefined && section.end > start ? { start, end: section.end } : { start }
}

/** Sem repetir nomes dentro da música: "Refrão", "Refrão 2". */
export function uniquePartName(name: string, sections: ReadonlyArray<Pick<Section, 'name'>>): string {
  const taken = new Set(sections.map((section) => section.name))
  if (!taken.has(name)) return name
  let number = 2
  while (taken.has(`${name} ${number}`)) number += 1
  return `${name} ${number}`
}

// ---------------------------------------------------------------------------
// Paleta
// ---------------------------------------------------------------------------

/** Como um acorde aparece na tela: como grau ou com o nome real no tom da gravação (SPEC, M-D). */
export function chordLabel(degree: string, key: Key, showAs: Settings['showAs']): string {
  return showAs === 'names' ? degreeToChord(key, degree) : degree
}

/**
 * Nível usado numa parte: o escolhido pelo usuário, ou o dos acordes dela, se
 * for maior. Sem isso haveria acorde certo fora da paleta.
 */
export function partLevel(chosen: Level, degrees: readonly string[]): Level {
  return Math.max(chosen, degrees.length > 0 ? songLevel(degrees) : 1) as Level
}

/** Acordes da paleta. Em tom menor o vocabulário é o do nível 4, que é onde ele existe. */
export function partPalette(level: Level, mode: Mode): string[] {
  return mode === 'minor' ? levelVocabulary(4, 'minor') : levelVocabulary(level)
}

/** Fundamentais e tipos de "Outro acorde", para o que não está na paleta. */
export const OTHER_ROOTS = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'] as const
export const OTHER_KINDS = [
  { suffix: '', label: 'Maior' },
  { suffix: 'm', label: 'Menor' },
  { suffix: '7', label: 'Com 7ª' },
  { suffix: 'º', label: 'Diminuto' },
  { suffix: 'm7(b5)', label: 'm7(b5)' },
] as const

// ---------------------------------------------------------------------------
// Correção
// ---------------------------------------------------------------------------

export interface SequenceSlot {
  /** Acorde do gabarito; `null` quando o usuário marcou um acorde a mais. */
  expected: string | null
  /** Acorde respondido; `null` quando faltou. */
  answered: string | null
  correct: boolean
}

/** Correção casa a casa. Casa vazia conta como erro. */
export function gradeSlots(expected: readonly string[], answers: ReadonlyArray<string | null>): SequenceSlot[] {
  return expected.map((degree, index) => {
    const answered = answers[index] ?? null
    return { expected: degree, answered, correct: answered !== null && sameDegree(degree, answered) }
  })
}

/** Custo de trocar um acorde por outro. Mesma função custa menos, para o par mais parecido ficar junto. */
function swapCost(mode: Mode, a: string, b: string): number {
  if (sameDegree(a, b)) return 0
  const left = degreeFunction(mode, a)
  return left !== null && left === degreeFunction(mode, b) ? 0.9 : 1
}

/**
 * Correção por alinhamento (distância de edição), para quando o usuário não
 * sabe quantos acordes são: um acorde esquecido ou a mais não estraga as casas
 * seguintes.
 */
export function gradeAligned(mode: Mode, expected: readonly string[], answered: readonly string[]): SequenceSlot[] {
  const rows = expected.length
  const columns = answered.length
  const cost = Array.from({ length: rows + 1 }, () => new Array<number>(columns + 1).fill(0))
  for (let i = 0; i <= rows; i++) cost[i][0] = i
  for (let j = 0; j <= columns; j++) cost[0][j] = j
  for (let i = 1; i <= rows; i++) {
    for (let j = 1; j <= columns; j++) {
      cost[i][j] = Math.min(
        cost[i - 1][j - 1] + swapCost(mode, expected[i - 1], answered[j - 1]),
        cost[i - 1][j] + 1,
        cost[i][j - 1] + 1,
      )
    }
  }

  const slots: SequenceSlot[] = []
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-9
  let i = rows
  let j = columns
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const swap = swapCost(mode, expected[i - 1], answered[j - 1])
      if (close(cost[i][j], cost[i - 1][j - 1] + swap)) {
        slots.push({ expected: expected[i - 1], answered: answered[j - 1], correct: swap === 0 })
        i -= 1
        j -= 1
        continue
      }
    }
    if (i > 0 && close(cost[i][j], cost[i - 1][j] + 1)) {
      slots.push({ expected: expected[i - 1], answered: null, correct: false })
      i -= 1
    } else {
      slots.push({ expected: null, answered: answered[j - 1], correct: false })
      j -= 1
    }
  }
  return slots.reverse()
}

export interface SequenceScore {
  right: number
  /** Acordes do gabarito. */
  total: number
  /** Acordes que o usuário marcou e não existem. */
  extra: number
}

export function sequenceScore(slots: readonly SequenceSlot[]): SequenceScore {
  return {
    right: slots.filter((slot) => slot.correct).length,
    total: slots.filter((slot) => slot.expected !== null).length,
    extra: slots.filter((slot) => slot.expected === null).length,
  }
}

/** Feedback por função (SPEC 10.3): uma frase para cada troca diferente, na ordem em que apareceram. */
export function sequenceFeedback(mode: Mode, slots: readonly SequenceSlot[], limit = 3): string[] {
  const messages: string[] = []
  for (const slot of slots) {
    if (slot.correct || slot.expected === null || slot.answered === null) continue
    const message = `${slot.expected} × ${slot.answered}: ${degreeFeedback(mode, slot.expected, slot.answered)}`
    if (!messages.includes(message)) messages.push(message)
    if (messages.length === limit) break
  }
  return messages
}

/**
 * O mesmo acorde visto de outro tom. Quem achou Lá menor numa música em Dó
 * maior chamou o Am de Im; no tom certo ele é o VIm, e o ouvido acertou.
 */
export function restateDegree(degree: string, from: Key, to: Key): string {
  if (sameKey(from, to)) return canonicalDegreeLabel(degree) ?? degree
  return chordToDegree(to, degreeToChord(from, degree))
}

// ---------------------------------------------------------------------------
// Tentativas
// ---------------------------------------------------------------------------

export interface SequenceContext {
  sessionId: string
  songId: string
  sectionId: string
  key: Key
  level: Level
  /** Tempo da parte inteira, de quando o som começa até conferir. */
  responseMs: number
  replays: number
}

/**
 * Uma tentativa por acorde do gabarito. O acorde a mais aparece na correção,
 * mas não vira tentativa: não há o que era esperado ali.
 */
export function sequenceAttempts(slots: readonly SequenceSlot[], context: SequenceContext): Array<Omit<Attempt, 'id' | 'at'>> {
  return slots.flatMap((slot) => {
    if (slot.expected === null) return []
    return [
      {
        sessionId: context.sessionId,
        module: 'sequence' as const,
        source: 'song' as const,
        songId: context.songId,
        sectionId: context.sectionId,
        key: context.key,
        level: context.level,
        expected: slot.expected,
        answered: slot.answered,
        correct: slot.correct,
        errorKind:
          !slot.correct && slot.answered !== null
            ? degreeErrorKind(context.key.mode, slot.expected, slot.answered)
            : undefined,
        responseMs: context.responseMs,
        replays: context.replays,
        hints: 0,
      },
    ]
  })
}

/** Escolhe uma parte da música: a que foi mais errada nas últimas respostas tende a vir antes (SPEC 10.2). */
export function drawSection(song: Song, attempts: readonly Attempt[], rng: Rng = Math.random): Section | null {
  const sections = trainableSections(song)
  if (sections.length === 0) return null
  const weight = weightTable(
    attempts.filter((attempt) => attempt.module === 'sequence' && attempt.songId === song.id),
    (attempt) => attempt.sectionId ?? null,
  )
  return weightedPick(
    rng,
    sections.map((section) => [section, weight(section.id)] as const),
  )
}

/**
 * Reescreve os graus de uma música quando o tom dela é trocado sem que os
 * acordes mudem: a casa estava no lugar errado, e não a música.
 */
export function rekeySections(sections: readonly Section[], from: Key, to: Key): Section[] {
  return sections.map((section) =>
    section.key
      ? section
      : { ...section, chords: section.chords.map((chord) => ({ ...chord, degree: restateDegree(chord.degree, from, to) })) },
  )
}
