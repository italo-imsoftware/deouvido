/** Leitura de cifra brasileira: `C`, `Cm`, `C7`, `C7M`, `Cm7(b5)`, `Cº`, `C/E`. */

import { parseNote, pitchClass, type SpelledNote } from './pitch.ts'
import type { ChordFamily } from './types.ts'

export interface ParsedChord {
  /** Fundamental, 0–11 (C = 0). */
  root: number
  /** Fundamental como foi escrita. */
  rootNote: SpelledNote
  family: ChordFamily
  /** Sufixo como foi escrito, sem o baixo: "m7(b5)", "7M", "". */
  suffix: string
  /** Baixo invertido ("C/E" → 4), ou `null`. Não entra na correção da v1. */
  bass: number | null
}

/** Sufixo canônico de cada família, usado para escrever acordes e graus. */
export const FAMILY_SUFFIX: Record<ChordFamily, string> = {
  maj: '',
  min: 'm',
  dom: '7',
  dim: 'º',
  hdim: 'm7(b5)',
}

const ROOT_RE = /^([A-G][#b♯♭]?)(.*)$/
/** Barra seguida de nota é baixo ("C/E"); barra seguida de número é extensão ("C7/9"). */
const BASS_RE = /\/([A-G][#b♯♭]?)$/
/** Pedaços que podem aparecer num sufixo de cifra, já em minúsculas. */
const SUFFIX_RE = /^(?:maj|min|dim|aug|sus|add|alt|omit|no|m|º|°|ø|δ|\+|-|#|b|\d|[()/,.])*$/

function normalizeSuffix(suffix: string): string {
  return suffix.replace(/\s+/g, '').replace(/♭/g, 'b').replace(/♯/g, '#')
}

/**
 * Diz se o texto parece um sufixo de acorde. Evita ler palavras como acorde
 * ("Coro", "Bis", "Do"); por isso o diminuto escrito com a letra "o" não é aceito.
 */
export function isChordSuffix(suffix: string): boolean {
  return SUFFIX_RE.test(normalizeSuffix(suffix).toLowerCase())
}

/**
 * Família de um sufixo de cifra.
 *
 * Convenções da cifra brasileira: "7M" e "7+" são sétima maior (família maior);
 * "9" sem "7" é nona adicionada (família maior); "m7(b5)", "m7(5b)", "m7(5-)" e "ø" são
 * meio-diminuto; "º", "°" e "dim" são diminuto.
 */
export function familyFromSuffix(suffix: string): ChordFamily {
  const s = normalizeSuffix(suffix)
  if (/^(?:º|°|dim)/i.test(s)) return 'dim'
  if (/^ø/i.test(s)) return 'hdim'

  // Maiúscula importa aqui: "M7" é sétima maior, "m7" é menor com sétima.
  const isMinor = /^(?:min|m(?!aj)|-)/.test(s)
  if (isMinor) {
    const hasFlatFive = /b5|5b|5-|-5/.test(s.slice(1))
    if (hasFlatFive) return s.includes('7') ? 'hdim' : 'dim'
    return 'min'
  }

  const hasMajorSeventh = /maj/i.test(s) || /M7|7M|Δ|7\+(?!\d)/.test(s)
  if (hasMajorSeventh) return 'maj'
  if (s.includes('7') || /^(?:11|13)/.test(s)) return 'dom'
  return 'maj'
}

/**
 * Lê o nome de um acorde: `parseChordName("F#m7(b5)/A")` → fundamental F# (6),
 * família `hdim`, baixo A (9). Devolve `null` se o texto não for um acorde.
 */
export function parseChordName(text: string): ParsedChord | null {
  const match = ROOT_RE.exec(text.trim())
  if (!match) return null
  const rootNote = parseNote(match[1])
  if (!rootNote) return null

  let suffix = match[2]
  let bass: number | null = null
  const bassMatch = BASS_RE.exec(suffix)
  if (bassMatch) {
    bass = pitchClass(parseNote(bassMatch[1])!)
    suffix = suffix.slice(0, bassMatch.index)
  }
  if (!isChordSuffix(suffix)) return null

  return { root: pitchClass(rootNote), rootNote, family: familyFromSuffix(suffix), suffix, bass }
}
