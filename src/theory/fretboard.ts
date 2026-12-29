/**
 * Acordes no cavaquinho: gerador de posições e sobreposições manuais (SPEC 5.4).
 *
 * Uma posição é a lista de casas da 4ª para a 1ª corda; 0 é corda solta.
 */

import { parseChordName } from './chord.ts'
import { mod } from './pitch.ts'
import { POSITION_OVERRIDES } from './positionOverrides.ts'
import type { ChordFamily } from './types.ts'

export type Position = number[]

/** Afinação padrão Ré–Sol–Si–Ré: MIDI das cordas, da 4ª para a 1ª. */
export const STANDARD_TUNING: readonly number[] = [62, 67, 71, 74]

export interface PositionOptions {
  /** Casa mais alta considerada. Padrão: 12. */
  maxFret?: number
  /** Abertura máxima da mão, em casas, contando só as cordas presas. Padrão: 4. */
  maxSpan?: number
  /** Quantas posições devolver. Padrão: 8. */
  limit?: number
}

interface ChordTones {
  /** Notas que precisam soar (semitons acima da fundamental). */
  required: number[]
  /** Notas que podem faltar. */
  optional: number[]
}

/**
 * Notas de cada família. Com sétima da dominante, a quinta pode faltar (é o que
 * as digitações usuais de C7 e B7 fazem). "º" é o diminuto com sétima diminuta.
 */
const FAMILY_TONES: Record<ChordFamily, ChordTones> = {
  maj: { required: [0, 4, 7], optional: [] },
  min: { required: [0, 3, 7], optional: [] },
  dom: { required: [0, 4, 10], optional: [7] },
  dim: { required: [0, 3, 6, 9], optional: [] },
  hdim: { required: [0, 3, 6, 10], optional: [] },
}

/** Classes de altura do acorde, separadas em obrigatórias e opcionais. */
export function chordTones(root: number, family: ChordFamily): ChordTones {
  const tones = FAMILY_TONES[family]
  return {
    required: tones.required.map((interval) => mod(root + interval, 12)),
    optional: tones.optional.map((interval) => mod(root + interval, 12)),
  }
}

/** Notas (MIDI) que soam na posição, da 4ª para a 1ª corda. */
export function positionNotes(position: Position, tuning: readonly number[] = STANDARD_TUNING): number[] {
  return position.map((fret, string) => tuning[string] + fret)
}

/** Número de casas que a mão cobre, contando só as cordas presas. */
export function positionSpan(position: Position): number {
  const fretted = position.filter((fret) => fret > 0)
  return fretted.length === 0 ? 0 : Math.max(...fretted) - Math.min(...fretted) + 1
}

/**
 * A posição toca o acorde? Todas as cordas soam notas do acorde e nenhuma nota
 * obrigatória falta.
 */
export function isChordPosition(
  position: Position,
  root: number,
  family: ChordFamily,
  tuning: readonly number[] = STANDARD_TUNING,
): boolean {
  if (position.length !== tuning.length) return false
  const { required, optional } = chordTones(root, family)
  const sounding = new Set(positionNotes(position, tuning).map((note) => mod(note, 12)))
  const allowed = new Set([...required, ...optional])
  return required.every((pc) => sounding.has(pc)) && [...sounding].every((pc) => allowed.has(pc))
}

/** "2012" ou, com casas de dois dígitos, "10-9-8-10". */
export function formatPosition(position: Position): string {
  return position.join(position.some((fret) => fret > 9) ? '-' : '')
}

/** Lê "2012", "10-9-8-10" ou "2 0 1 2". Devolve `null` se o texto não for uma posição. */
export function parsePosition(text: string): Position | null {
  const trimmed = text.trim()
  const parts = /[-\s,]/.test(trimmed) ? trimmed.split(/[-\s,]+/) : trimmed.split('')
  if (parts.length === 0 || parts.some((part) => !/^\d+$/.test(part))) return null
  return parts.map(Number)
}

/**
 * Ordem de preferência (menor é melhor): posição mais baixa primeiro; depois
 * acorde completo antes de acorde sem a quinta; depois menos casas presas, com
 * peso maior nas cordas graves (prefere corda solta ou casa baixa na 4ª corda).
 */
function positionScore(position: Position, complete: boolean): number {
  const strings = position.length
  const weighted = position.reduce((sum, fret, string) => sum + fret * (1 + 0.1 * (strings - 1 - string)), 0)
  return Math.max(...position) * 1000 + (complete ? 0 : 100) + weighted
}

/**
 * Gera digitações do acorde: todas as cordas soando, mão dentro da abertura
 * máxima, posições baixas primeiro.
 */
export function generatePositions(
  root: number,
  family: ChordFamily,
  tuning: readonly number[] = STANDARD_TUNING,
  options: PositionOptions = {},
): Position[] {
  const { maxFret = 12, maxSpan = 4, limit = 8 } = options
  const { required, optional } = chordTones(root, family)
  const allowed = new Set([...required, ...optional])

  const fretsByString = tuning.map((open) => {
    const frets: number[] = []
    for (let fret = 0; fret <= maxFret; fret++) {
      if (allowed.has(mod(open + fret, 12))) frets.push(fret)
    }
    return frets
  })

  const found: Array<{ position: Position; score: number }> = []
  const current: number[] = []

  const visit = (string: number): void => {
    if (string === tuning.length) {
      const sounding = new Set(current.map((fret, s) => mod(tuning[s] + fret, 12)))
      if (!required.every((pc) => sounding.has(pc))) return
      const complete = optional.every((pc) => sounding.has(pc))
      found.push({ position: [...current], score: positionScore(current, complete) })
      return
    }
    for (const fret of fretsByString[string]) {
      current.push(fret)
      if (positionSpan(current) <= maxSpan) visit(string + 1)
      current.pop()
    }
  }
  visit(0)

  return found
    .sort((a, b) => a.score - b.score || formatPosition(a.position).localeCompare(formatPosition(b.position)))
    .slice(0, limit)
    .map((entry) => entry.position)
}

export function tuningId(tuning: readonly number[]): string {
  return tuning.join('-')
}

const overrideTables = new Map<string, Map<string, Position>>()

/** Sobreposições de uma afinação, indexadas por fundamental e família. */
function overridesFor(tuning: readonly number[]): Map<string, Position> {
  const id = tuningId(tuning)
  let table = overrideTables.get(id)
  if (!table) {
    table = new Map()
    for (const [chordName, text] of Object.entries(POSITION_OVERRIDES[id] ?? {})) {
      const chord = parseChordName(chordName)
      const position = parsePosition(text)
      if (chord && position && position.length === tuning.length) {
        table.set(`${chord.root}:${chord.family}`, position)
      }
    }
    overrideTables.set(id, table)
  }
  return table
}

/** Sobreposição manual para o acorde nessa afinação, se houver. */
export function overridePosition(
  root: number,
  family: ChordFamily,
  tuning: readonly number[] = STANDARD_TUNING,
): Position | null {
  return overridesFor(tuning).get(`${mod(root, 12)}:${family}`) ?? null
}

/**
 * Posições de um acorde pelo nome ("F#m", "Bb7", "C7M"). A sobreposição manual,
 * quando existe, vem primeiro; as demais são do gerador. Extensões são ignoradas:
 * a posição é a da família do acorde. Devolve lista vazia se o nome for inválido.
 */
export function chordPositions(
  chordName: string,
  tuning: readonly number[] = STANDARD_TUNING,
  options: PositionOptions = {},
): Position[] {
  const chord = parseChordName(chordName)
  if (!chord) return []
  const { limit = 8 } = options
  const generated = generatePositions(chord.root, chord.family, tuning, options)
  const override = overridePosition(chord.root, chord.family, tuning)
  if (!override) return generated
  const key = formatPosition(override)
  return [override, ...generated.filter((position) => formatPosition(position) !== key)].slice(0, limit)
}
