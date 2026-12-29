/** Tons: nomes, armadura, relações entre tons e classificação de erro. */

import { formatNote, mod, noteNamePt, parseNote, pitchClass, type SpelledNote } from './pitch.ts'
import type { Key, Mode } from './types.ts'

/**
 * Grafia da tônica de cada tom. `Key` guarda só a classe de altura, então cada
 * tom tem um nome fixo: o de armadura mais simples. Nos dois empates (6 acidentes)
 * ficam F# maior e Eb menor, que são os nomes mais comuns em cifra.
 */
const MAJOR_TONICS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_TONICS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

export function makeKey(tonic: number, mode: Mode): Key {
  return { tonic: mod(tonic, 12), mode }
}

export function sameKey(a: Key, b: Key): boolean {
  return mod(a.tonic, 12) === mod(b.tonic, 12) && a.mode === b.mode
}

export function tonicNote(key: Key): SpelledNote {
  const names = key.mode === 'major' ? MAJOR_TONICS : MINOR_TONICS
  return parseNote(names[mod(key.tonic, 12)])!
}

/** Nome do tom em cifra: "Bb", "F#m". */
export function keyName(key: Key): string {
  return formatNote(tonicNote(key)) + (key.mode === 'minor' ? 'm' : '')
}

/** Nome do tom por extenso: "Si bemol maior", "Lá menor". */
export function keyNamePt(key: Key): string {
  return `${noteNamePt(tonicNote(key))} ${key.mode === 'major' ? 'maior' : 'menor'}`
}

/** Lê "C", "Am", "F#m", "Bb". Aceita qualquer grafia da tônica ("Gb" vira o tom de F#). */
export function parseKeyName(text: string): Key | null {
  const match = /^([A-G][#b♯♭]?)(m?)$/.exec(text.trim())
  if (!match) return null
  const note = parseNote(match[1])
  if (!note) return null
  return { tonic: pitchClass(note), mode: match[2] ? 'minor' : 'major' }
}

/** Tom como texto, no formato do registro de tentativas: "D:major", "F#:minor". */
export function keyId(key: Key): string {
  return `${formatNote(tonicNote(key))}:${key.mode}`
}

/** Lê "D:major" ou "F#:minor". Devolve `null` se o texto não for um tom nesse formato. */
export function parseKeyId(text: string): Key | null {
  const match = /^([A-G][#b]?):(major|minor)$/.exec(text)
  if (!match) return null
  const note = parseNote(match[1])
  return note ? { tonic: pitchClass(note), mode: match[2] as Mode } : null
}

/** Posição de cada letra natural no ciclo de quintas (C = 0, G = 1, F = −1…). */
const FIFTHS_BY_LETTER = [0, 2, 4, -1, 1, 3, 5]

/** Armadura do tom: positivo = número de sustenidos, negativo = número de bemóis. */
export function keySignature(key: Key): number {
  const tonic = tonicNote(key)
  const major = FIFTHS_BY_LETTER[tonic.letter] + 7 * tonic.accidental
  return key.mode === 'major' ? major : major - 3
}

/** Tom relativo: C ↔ Am. */
export function relativeKey(key: Key): Key {
  return key.mode === 'major' ? makeKey(key.tonic + 9, 'minor') : makeKey(key.tonic + 3, 'major')
}

/** Tom homônimo: C ↔ Cm. */
export function parallelKey(key: Key): Key {
  return makeKey(key.tonic, key.mode === 'major' ? 'minor' : 'major')
}

/** Transpõe o tom em semitons (positivo sobe, negativo desce). */
export function transpose(key: Key, semitones: number): Key {
  return makeKey(key.tonic + semitones, key.mode)
}

export type KeyErrorKind = 'relative' | 'parallel' | 'dominant' | 'subdominant' | 'other'

/**
 * Classifica um tom respondido errado (módulo "Qual é o tom?").
 * Devolve `null` quando a resposta está certa.
 *
 * Dominante e subdominante olham só a tônica respondida (o V ou o IV do tom
 * esperado), em qualquer modo: o erro que interessa é ter parado na nota errada.
 */
export function classifyKeyError(expected: Key, answered: Key): KeyErrorKind | null {
  if (sameKey(expected, answered)) return null
  if (sameKey(relativeKey(expected), answered)) return 'relative'
  const interval = mod(answered.tonic - expected.tonic, 12)
  if (interval === 0) return 'parallel'
  if (interval === 7) return 'dominant'
  if (interval === 5) return 'subdominant'
  return 'other'
}

/** Os 24 tons: 12 maiores e 12 menores, em ordem cromática. */
export const ALL_KEYS: readonly Key[] = [
  ...Array.from({ length: 12 }, (_, tonic) => makeKey(tonic, 'major')),
  ...Array.from({ length: 12 }, (_, tonic) => makeKey(tonic, 'minor')),
]

/** Tons preferidos de fábrica (SPEC, M-A): C, D, E, F, G, A, Am, Dm, Em, Bm. */
export const DEFAULT_PREFERRED_KEYS: readonly Key[] = ['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em', 'Bm'].map(
  (name) => parseKeyName(name)!,
)
