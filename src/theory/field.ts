/** Campo harmônico, conversão entre graus e acordes, funções e dominantes secundários. */

import { FAMILY_SUFFIX, parseChordName } from './chord.ts'
import {
  canonicalDegree,
  degreeFromSemitones,
  degreeSemitones,
  formatDegree,
  formatDegreeRoot,
  parseDegreeLabel,
  type ParsedDegree,
} from './degree.ts'
import { keySignature, tonicNote } from './key.ts'
import { formatNote, mod, spellSimple, spellWithLetter, type SpelledNote } from './pitch.ts'
import type { ChordFamily, HarmonicFunction, Key, Mode } from './types.ts'

export interface FieldChord {
  /** Rótulo do grau: "IIm", "V7", "bVII". */
  degree: string
  /** Nome do acorde no tom: "Em", "A7". */
  name: string
  function: HarmonicFunction
  /** Fundamental, 0–11. */
  root: number
  family: ChordFamily
}

/** Campo maior. Funções: T = I, VIm, IIIm · SD = IV, IIm · D = V7, VIIm7(b5). */
const MAJOR_FIELD: ReadonlyArray<readonly [string, HarmonicFunction]> = [
  ['I', 'T'],
  ['IIm', 'SD'],
  ['IIIm', 'T'],
  ['IV', 'SD'],
  ['V7', 'D'],
  ['VIm', 'T'],
  ['VIIm7(b5)', 'D'],
]

/**
 * Campo menor, com o V7 da menor harmônica.
 * A SPEC só define funções para o campo maior; aqui vale a leitura mais usada
 * na harmonia funcional brasileira: bIII é tônica (relativo maior) e bVI e bVII
 * são subdominante menor.
 */
const MINOR_FIELD: ReadonlyArray<readonly [string, HarmonicFunction]> = [
  ['Im', 'T'],
  ['IIm7(b5)', 'SD'],
  ['bIII', 'T'],
  ['IVm', 'SD'],
  ['V7', 'D'],
  ['bVI', 'SD'],
  ['bVII', 'SD'],
]

/**
 * Acordes de fora do campo maior que entram no nível 4. A SPEC não define a
 * função deles; vale a leitura usual: IVm e bVII são subdominante menor, e o
 * #IVº é um diminuto de passagem que pede o V.
 */
const MAJOR_BORROWED: ReadonlyArray<readonly [string, HarmonicFunction]> = [
  ['IVm', 'SD'],
  ['bVII', 'SD'],
  ['#IVº', 'D'],
]

function fieldOf(mode: Mode) {
  return mode === 'major' ? MAJOR_FIELD : MINOR_FIELD
}

function requireDegree(label: string): ParsedDegree {
  const degree = parseDegreeLabel(label)
  if (!degree) throw new Error(`Grau inválido: "${label}"`)
  return degree
}

/**
 * Grafia da fundamental de um grau no tom, pela armadura: cada grau usa a sua
 * letra (em Si bemol maior o IV é Eb, não D#). Acidente dobrado vira a nota
 * equivalente mais simples.
 */
export function degreeRootNote(key: Key, degree: Pick<ParsedDegree, 'step' | 'accidental'>): SpelledNote {
  const tonic = tonicNote(key)
  const pc = mod(key.tonic + degreeSemitones(degree), 12)
  const spelled = spellWithLetter(pc, (tonic.letter + degree.step) % 7)
  return Math.abs(spelled.accidental) <= 1 ? spelled : spellSimple(pc, keySignature(key) < 0)
}

/** `degreeToChord(Lá maior, "VIm")` → "F#m". Lança erro se o grau for inválido. */
export function degreeToChord(key: Key, degreeLabel: string): string {
  const degree = requireDegree(degreeLabel)
  return formatNote(degreeRootNote(key, degree)) + FAMILY_SUFFIX[degree.family]
}

/**
 * `chordToDegree(Ré maior, "Bm")` → "VIm". Devolve sempre o rótulo canônico:
 * extensões e baixo invertido são ignorados, e G ou G7 em Dó viram "V7".
 * A conversão usa só a altura, então cifra com grafia trocada (A# em vez de Bb)
 * dá o mesmo grau. Lança erro se o texto não for um acorde.
 */
export function chordToDegree(key: Key, chordName: string): string {
  const chord = parseChordName(chordName)
  if (!chord) throw new Error(`Acorde inválido: "${chordName}"`)
  return formatDegree(degreeFromSemitones(chord.root - key.tonic, chord.family))
}

/** Acordes do campo harmônico do tom, com grau, nome e função. */
export function harmonicField(key: Key): FieldChord[] {
  return fieldOf(key.mode).map(([degree, fn]) => {
    const parsed = requireDegree(degree)
    return {
      degree,
      name: degreeToChord(key, degree),
      function: fn,
      root: mod(key.tonic + degreeSemitones(parsed), 12),
      family: parsed.family,
    }
  })
}

/** Dominante secundário: acorde da família `dom` fora do grau V. */
export function isSecondaryDominant(degreeLabel: string): boolean {
  const degree = parseDegreeLabel(degreeLabel)
  return degree !== null && degree.family === 'dom' && degreeSemitones(degree) !== 7
}

/**
 * Função do grau no modo dado. Cobre o campo harmônico, os acordes emprestados
 * do nível 4 e os dominantes secundários (tensão). Os demais devolvem `null`.
 */
export function degreeFunction(mode: Mode, degreeLabel: string): HarmonicFunction | null {
  const degree = parseDegreeLabel(degreeLabel)
  if (!degree) return null
  const canonical = formatDegree(canonicalDegree(degree))
  const known = mode === 'major' ? [...MAJOR_FIELD, ...MAJOR_BORROWED] : MINOR_FIELD
  const match = known.find(([label]) => label === canonical)
  if (match) return match[1]
  return degree.family === 'dom' ? 'D' : null
}

/**
 * Rótulo analítico de um dominante secundário, só para exibição: "VI7" seguido
 * de "IIm" vira "V7/II". Devolve `null` quando o acorde não é dominante
 * secundário ou quando o acorde seguinte não está uma quinta abaixo.
 */
export function secondaryDominantLabel(degreeLabel: string, nextDegreeLabel?: string | null): string | null {
  if (!nextDegreeLabel || !isSecondaryDominant(degreeLabel)) return null
  const degree = parseDegreeLabel(degreeLabel)
  const next = parseDegreeLabel(nextDegreeLabel)
  if (!degree || !next) return null
  if (mod(degreeSemitones(degree) - degreeSemitones(next), 12) !== 7) return null
  return `V7/${formatDegreeRoot(canonicalDegree(next))}`
}

/** Transpõe um acorde de um tom para outro, com a grafia do tom de destino. */
export function transposeChord(chordName: string, from: Key, to: Key): string {
  return degreeToChord(to, chordToDegree(from, chordName))
}
