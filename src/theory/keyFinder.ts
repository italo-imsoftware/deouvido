/** Em que tom está uma lista de acordes: usado para sugerir o tom de uma cifra colada. */

import { degreeFunction, harmonicField, chordToDegree, isSecondaryDominant } from './field.ts'
import { ALL_KEYS, relativeKey, sameKey } from './key.ts'
import type { Key } from './types.ts'

export interface RankedKey {
  key: Key
  score: number
}

/** Valor de um acorde no tom: do campo, dominante secundário, empréstimo comum ou de fora. */
function fit(key: Key, degree: string, field: ReadonlySet<string>): number {
  if (field.has(degree)) return 3
  // Em tom menor, o V menor e o bVII com sétima são da menor natural.
  if (key.mode === 'minor' && (degree === 'Vm' || degree === 'bVII7')) return 1
  if (isSecondaryDominant(degree)) return 1
  return degreeFunction(key.mode, degree) !== null ? 0.5 : -2
}

/**
 * Os 24 tons, do que melhor explica os acordes para o que pior explica. Conta
 * quantos acordes cabem no campo harmônico e onde a sequência descansa: o
 * último acorde, o primeiro e as chegadas V7 → casa.
 */
export function rankKeys(chords: readonly string[]): RankedKey[] {
  return ALL_KEYS.map((key) => {
    const degrees = chords.map((chord) => chordToDegree(key, chord))
    const home = key.mode === 'major' ? 'I' : 'Im'
    const field = new Set(harmonicField(key).map((chord) => chord.degree))

    const counts = new Map<string, number>()
    for (const degree of degrees) counts.set(degree, (counts.get(degree) ?? 0) + 1)
    let score = 0
    for (const [degree, times] of counts) score += fit(key, degree, field) * (1 + 0.25 * Math.min(times - 1, 2))

    if (counts.has(home)) score += 1
    if (degrees[0] === home) score += 2
    if (degrees[degrees.length - 1] === home) score += 3
    const arrivals = degrees.filter((degree, index) => degree === home && degrees[index - 1] === 'V7').length
    score += 2 * Math.min(arrivals, 2)
    // Sequência que termina no V7 e volta ao começo: a chegada é na repetição.
    if (degrees[0] === home && degrees[degrees.length - 1] === 'V7') score += 1
    return { key, score }
  }).sort((a, b) => b.score - a.score)
}

/**
 * Tom a sugerir para uma cifra. Quando o tom da gravação já é conhecido, ele
 * tem preferência: vale se explica os acordes quase tão bem quanto o melhor, ou
 * se o melhor é o relativo dele. Uma parte pode girar em torno do relativo sem
 * que a música tenha mudado de tom.
 */
export function suggestChordKey(chords: readonly string[], recording?: Key): Key | null {
  if (chords.length === 0) return null
  const ranked = rankKeys(chords)
  if (!recording) return ranked[0].key
  if (sameKey(ranked[0].key, relativeKey(recording))) return recording
  const known = ranked.find((item) => sameKey(item.key, recording))
  if (known && known.score > 0 && known.score >= ranked[0].score * 0.7) return known.key
  // Cifra em outro tom: maior continua maior, menor continua menor.
  return (ranked.find((item) => item.key.mode === recording.mode) ?? ranked[0]).key
}
