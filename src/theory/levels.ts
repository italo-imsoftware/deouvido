/** Níveis de vocabulário (SPEC, seção 2) e nível de uma música. */

import { degreeSemitones, normalizeDegreeLabel, parseDegreeLabel } from './degree.ts'
import type { Level, Mode } from './types.ts'

/**
 * O que cada nível acrescenta em tom maior. Dentro de cada nível, o acorde do
 * campo vem antes do alterado na mesma nota (ordem usada na paleta).
 */
const MAJOR_ADDED_BY_LEVEL: Record<Level, readonly string[]> = {
  1: ['I', 'IV', 'V7'],
  2: ['VIm', 'IIm'],
  3: ['IIIm', 'I7', 'II7', 'III7', 'VI7'],
  4: ['VIIm7(b5)', 'VII7', 'IVm', 'bVII', '#IVº'],
}

/** Tons menores só entram no nível 4. */
const MINOR_VOCABULARY: readonly string[] = ['Im', 'IIm7(b5)', 'bIII', 'IVm', 'V7', 'bVI', 'bVII']

export const LEVELS: readonly Level[] = [1, 2, 3, 4]

function byScaleOrder(a: string, b: string): number {
  return degreeSemitones(parseDegreeLabel(a)!) - degreeSemitones(parseDegreeLabel(b)!)
}

/**
 * Acordes disponíveis no nível, em ordem de grau. Em tom menor a lista é vazia
 * abaixo do nível 4.
 */
export function levelVocabulary(level: Level, mode: Mode = 'major'): string[] {
  if (mode === 'minor') return level === 4 ? [...MINOR_VOCABULARY] : []
  const degrees = LEVELS.filter((l) => l <= level).flatMap((l) => MAJOR_ADDED_BY_LEVEL[l])
  // `sort` é estável: graus na mesma nota (I e I7) ficam na ordem em que entram.
  return degrees.sort(byScaleOrder)
}

/** Acordes que entram exatamente nesse nível (em tom menor, tudo entra no 4). */
export function levelAdditions(level: Level, mode: Mode = 'major'): string[] {
  if (mode === 'minor') return level === 4 ? [...MINOR_VOCABULARY] : []
  return [...MAJOR_ADDED_BY_LEVEL[level]]
}

const LEVEL_BY_DEGREE = new Map<string, Level>()
for (const level of LEVELS) {
  for (const degree of MAJOR_ADDED_BY_LEVEL[level]) LEVEL_BY_DEGREE.set(degree, level)
}
for (const degree of MINOR_VOCABULARY) {
  if (!LEVEL_BY_DEGREE.has(degree)) LEVEL_BY_DEGREE.set(degree, 4)
}

/**
 * Menor nível em que o grau aparece. Graus fora de todo o vocabulário contam
 * como nível 4, o teto.
 */
export function degreeLevel(degreeLabel: string): Level {
  return LEVEL_BY_DEGREE.get(normalizeDegreeLabel(degreeLabel)) ?? 4
}

/**
 * Menor nível cujo vocabulário cobre a música. Aceita rótulos de grau ou
 * eventos de acorde do gabarito (`{ degree }`).
 */
export function songLevel(chords: ReadonlyArray<string | { degree: string }>): Level {
  let level: Level = 1
  for (const chord of chords) {
    const current = degreeLevel(typeof chord === 'string' ? chord : chord.degree)
    if (current > level) level = current
  }
  return level
}
