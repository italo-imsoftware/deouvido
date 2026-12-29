/** Classes de altura (C = 0) e grafia de notas. */

export const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const

/** Classe de altura de cada letra natural (C D E F G A B). */
export const NATURAL_PITCH_CLASSES = [0, 2, 4, 5, 7, 9, 11] as const

/** Semitons da escala maior acima da tônica, por grau (I a VII). */
export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const

/** Uma nota com grafia definida: letra + acidente. */
export interface SpelledNote {
  /** 0–6, C = 0. */
  letter: number
  /** −1 = bemol, +1 = sustenido, 0 = natural. */
  accidental: number
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

export function pitchClass(note: SpelledNote): number {
  return mod(NATURAL_PITCH_CLASSES[note.letter] + note.accidental, 12)
}

const NOTE_RE = /^([A-G])([#b♯♭]*)$/

/** Lê "F#", "Bb", "E♭". Devolve `null` se o texto não for uma nota. */
export function parseNote(text: string): SpelledNote | null {
  const match = NOTE_RE.exec(text.trim())
  if (!match) return null
  const letter = (LETTER_NAMES as readonly string[]).indexOf(match[1])
  let accidental = 0
  for (const sign of match[2]) accidental += sign === '#' || sign === '♯' ? 1 : -1
  return { letter, accidental }
}

export function formatNote(note: SpelledNote): string {
  const { accidental } = note
  return LETTER_NAMES[note.letter] + (accidental >= 0 ? '#'.repeat(accidental) : 'b'.repeat(-accidental))
}

/** Escreve a classe de altura com a letra pedida. Pode resultar em acidente dobrado. */
export function spellWithLetter(pc: number, letter: number): SpelledNote {
  let accidental = mod(pc - NATURAL_PITCH_CLASSES[letter], 12)
  if (accidental > 6) accidental -= 12
  return { letter, accidental }
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

/** Grafia mais simples da classe de altura: natural ou com um único acidente. */
export function spellSimple(pc: number, preferFlats: boolean): SpelledNote {
  const name = (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod(pc, 12)]
  return parseNote(name)!
}

const LETTER_NAMES_PT = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'] as const

/** Nome da nota por extenso: "Si bemol", "Fá sustenido". */
export function noteNamePt(note: SpelledNote): string {
  const base = LETTER_NAMES_PT[note.letter]
  if (note.accidental === 0) return base
  const sign = note.accidental > 0 ? 'sustenido' : 'bemol'
  return `${base} ${Math.abs(note.accidental) === 2 ? 'dobrado ' : ''}${sign}`
}
