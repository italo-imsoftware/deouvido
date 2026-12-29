/**
 * Clichês: sequências prontas que valem a pena reconhecer como um bloco (pilar P5).
 *
 * A lista é a das sementes da SPEC (M-B). Para acrescentar um clichê, inclua
 * uma linha no nível em que todos os acordes dele já existem.
 */

import type { Level, Mode } from '../theory/index.ts'

export interface Cliche {
  level: Level
  mode: Mode
  degrees: string[]
}

const SEEDS: Record<Level, string[]> = {
  1: ['I–IV–V7–I', 'I–V7–I–IV', 'I–IV–I–V7'],
  2: ['I–VIm–IIm–V7', 'I–IIm–V7–I', 'VIm–IIm–V7–I', 'I–VIm–IV–V7'],
  3: ['I–VI7–IIm–V7', 'I–I7–IV–V7', 'I–II7–V7–I', 'IIIm–VI7–IIm–V7'],
  4: ['I–I7–IV–IVm', 'Im–IVm–V7–Im', 'Im–bVII–bVI–V7'],
}

export function clicheLabel(degrees: readonly string[]): string {
  return degrees.join('–')
}

export const CLICHES: readonly Cliche[] = ([1, 2, 3, 4] as const).flatMap((level) =>
  SEEDS[level].map((label) => {
    const degrees = label.split('–')
    return { level, mode: degrees.includes('Im') ? 'minor' : 'major', degrees }
  }),
)

/** Clichês disponíveis até o nível dado, no modo do tom. */
export function clichesFor(level: Level, mode: Mode): Cliche[] {
  return CLICHES.filter((cliche) => cliche.level <= level && cliche.mode === mode)
}
