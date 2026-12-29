/** Tipos compartilhados do motor de teoria (SPEC, seções 5 e 9). */

export type Mode = 'major' | 'minor'

export interface Key {
  /** Classe de altura da tônica, 0–11 (C = 0). */
  tonic: number
  mode: Mode
}

/** Família do acorde, usada na correção. Extensões (7M, 6, 9, sus) não mudam a família. */
export type ChordFamily = 'maj' | 'min' | 'dom' | 'dim' | 'hdim'

/** T = repouso, SD = afastamento, D = tensão. */
export type HarmonicFunction = 'T' | 'SD' | 'D'

export type Level = 1 | 2 | 3 | 4
