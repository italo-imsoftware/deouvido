/**
 * Graus: rótulos como "I", "IIm", "V7", "VI7", "bVII", "#IVº", "IIm7(b5)".
 *
 * Os graus são sempre relativos à escala maior da tônica, inclusive em tom
 * menor: em Lá menor, C é bIII, F é bVI e G é bVII.
 */

import { FAMILY_SUFFIX, familyFromSuffix, isChordSuffix } from './chord.ts'
import { MAJOR_SCALE, mod } from './pitch.ts'
import type { ChordFamily } from './types.ts'

export interface ParsedDegree {
  /** Grau da escala, 0–6 (I = 0 … VII = 6). */
  step: number
  /** −1 = bemol (bVII), +1 = sustenido (#IV), 0 = natural. */
  accidental: number
  family: ChordFamily
}

export const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const

const DEGREE_RE = /^([b#♭♯]*)(VII|VI|IV|V|III|II|I)(.*)$/

/** Lê um rótulo de grau. Devolve `null` se o texto não for um grau. */
export function parseDegreeLabel(label: string): ParsedDegree | null {
  const match = DEGREE_RE.exec(label.trim())
  if (!match) return null
  const suffix = match[3]
  if (!isChordSuffix(suffix)) return null
  let accidental = 0
  for (const sign of match[1]) accidental += sign === '#' || sign === '♯' ? 1 : -1
  const step = (ROMAN_NUMERALS as readonly string[]).indexOf(match[2])
  return { step, accidental, family: familyFromSuffix(suffix) }
}

/** Numeral com acidente, sem a família: "bVII", "#IV", "II". */
export function formatDegreeRoot(degree: Pick<ParsedDegree, 'step' | 'accidental'>): string {
  const { accidental } = degree
  const prefix = accidental >= 0 ? '#'.repeat(accidental) : 'b'.repeat(-accidental)
  return prefix + ROMAN_NUMERALS[degree.step]
}

/** Escreve o grau exatamente como dado, com o sufixo canônico da família. */
export function formatDegree(degree: ParsedDegree): string {
  return formatDegreeRoot(degree) + FAMILY_SUFFIX[degree.family]
}

/** Distância da fundamental do grau até a tônica, em semitons (0–11). */
export function degreeSemitones(degree: Pick<ParsedDegree, 'step' | 'accidental'>): number {
  return mod(MAJOR_SCALE[degree.step] + degree.accidental, 12)
}

/**
 * Nome padrão de cada distância em semitons. Nas cinco notas fora da escala
 * maior, diminutos recebem o nome ascendente (#Iº, #IIº, #IVº, #Vº, #VIº) e os
 * demais o nome com bemol (bII, bIII, bVI, bVII); o trítono é sempre #IV.
 */
function degreeRootAt(semitones: number, family: ChordFamily): Pick<ParsedDegree, 'step' | 'accidental'> {
  const natural = (MAJOR_SCALE as readonly number[]).indexOf(semitones)
  if (natural >= 0) return { step: natural, accidental: 0 }
  if (semitones === 6) return { step: 3, accidental: 1 }
  const lowerStep = (MAJOR_SCALE as readonly number[]).indexOf(semitones - 1)
  return family === 'dim' ? { step: lowerStep, accidental: 1 } : { step: lowerStep + 1, accidental: -1 }
}

/** Grau canônico a partir da distância em semitons e da família. */
export function degreeFromSemitones(semitones: number, family: ChordFamily): ParsedDegree {
  const normalized = mod(semitones, 12)
  // No grau V, tríade maior e V7 são o mesmo item (SPEC 5.1).
  const mergedFamily = normalized === 7 && family === 'maj' ? 'dom' : family
  return { ...degreeRootAt(normalized, mergedFamily), family: mergedFamily }
}

/**
 * Forma canônica de um grau, a que identifica o item nas estatísticas:
 * "V" vira "V7"; grafias equivalentes viram o nome padrão ("bV7" → "#IV7").
 */
export function canonicalDegree(degree: ParsedDegree): ParsedDegree {
  return degreeFromSemitones(degreeSemitones(degree), degree.family)
}

/** Rótulo canônico, ou `null` se o texto não for um grau. Para dados que vêm de fora, como um backup. */
export function canonicalDegreeLabel(label: string): string | null {
  const degree = parseDegreeLabel(label)
  return degree ? formatDegree(canonicalDegree(degree)) : null
}

/** Rótulo canônico. Lança erro se o texto não for um grau. */
export function normalizeDegreeLabel(label: string): string {
  const degree = parseDegreeLabel(label)
  if (!degree) throw new Error(`Grau inválido: "${label}"`)
  return formatDegree(canonicalDegree(degree))
}

/** Dois rótulos são o mesmo item? ("V" e "V7" são; "I" e "I7" não.) */
export function sameDegree(a: string, b: string): boolean {
  const left = parseDegreeLabel(a)
  const right = parseDegreeLabel(b)
  if (!left || !right) return false
  return formatDegree(canonicalDegree(left)) === formatDegree(canonicalDegree(right))
}
