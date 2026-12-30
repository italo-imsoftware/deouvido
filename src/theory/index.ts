/**
 * Motor de teoria (SPEC, seção 5): módulo puro, sem UI. O resto do app importa
 * daqui.
 */

export type { ChordFamily, HarmonicFunction, Key, Level, Mode } from './types.ts'

export { formatNote, noteNamePt, parseNote, pitchClass, type SpelledNote } from './pitch.ts'

export {
  ALL_KEYS,
  DEFAULT_PREFERRED_KEYS,
  classifyKeyError,
  keyId,
  keyName,
  keyNamePt,
  keySignature,
  makeKey,
  parallelKey,
  parseKeyId,
  parseKeyName,
  relativeKey,
  sameKey,
  tonicNote,
  transpose,
  type KeyErrorKind,
} from './key.ts'

export { FAMILY_SUFFIX, familyFromSuffix, parseChordName, type ParsedChord } from './chord.ts'

export {
  canonicalDegree,
  canonicalDegreeLabel,
  degreeFromSemitones,
  degreeSemitones,
  formatDegree,
  formatDegreeRoot,
  normalizeDegreeLabel,
  parseDegreeLabel,
  sameDegree,
  type ParsedDegree,
} from './degree.ts'

export {
  chordToDegree,
  degreeFunction,
  degreeRootNote,
  degreeToChord,
  harmonicField,
  isSecondaryDominant,
  secondaryDominantLabel,
  transposeChord,
  type FieldChord,
} from './field.ts'

export { LEVELS, degreeLevel, levelAdditions, levelVocabulary, songLevel } from './levels.ts'

export { rankKeys, suggestChordKey, type RankedKey } from './keyFinder.ts'

export {
  STANDARD_TUNING,
  chordPositions,
  chordTones,
  formatPosition,
  generatePositions,
  isChordPosition,
  overridePosition,
  parsePosition,
  positionNotes,
  positionSpan,
  type Position,
  type PositionOptions,
} from './fretboard.ts'

export { POSITION_OVERRIDES } from './positionOverrides.ts'
