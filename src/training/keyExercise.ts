/**
 * "Qual é o tom?" (M-C): o usuário ouve, procura a casa no instrumento e
 * responde a tônica e o modo. Aqui ficam a versão sintetizada (o app toca uma
 * cadência em tom sorteado) e a correção, que é a mesma com música real.
 */

import {
  classifyKeyError,
  keyId,
  keyName,
  keyNamePt,
  sameKey,
  type Key,
  type KeyErrorKind,
  type Level,
} from '../theory/index.ts'
import type { Attempt } from '../data/types.ts'
import { weightedPick, type Rng } from './random.ts'
import { generateSequence } from './sequences.ts'
import { UNIFORM_WEIGHTS, type SamplingWeights } from './weights.ts'

export interface KeyExercise {
  key: Key
  /** A cadência que toca, como graus. */
  degrees: string[]
}

const C_MAJOR: Key = { tonic: 0, mode: 'major' }

/**
 * Sorteia o tom e a cadência. Os tons menores entram em todos os níveis,
 * porque decidir entre maior e menor é parte do exercício; o nível escolhe o
 * vocabulário da cadência em tom maior. Nos níveis 1 e 2 a cadência termina em
 * casa, que é a principal pista para achar o tom. O tom da rodada anterior não
 * se repete em seguida, porque a resposta acabou de ser mostrada.
 */
export function createKeyExercise(
  level: Level,
  preferredKeys: readonly Key[],
  rng: Rng = Math.random,
  weights: SamplingWeights = UNIFORM_WEIGHTS,
  previous?: Key,
): KeyExercise {
  const all = preferredKeys.length > 0 ? preferredKeys : [C_MAJOR]
  const others = previous ? all.filter((item) => !sameKey(item, previous)) : all
  const keys = others.length > 0 ? others : all
  const key = weightedPick(
    rng,
    keys.map((item) => [item, weights.key(keyName(item))] as const),
  )
  const home = key.mode === 'major' ? 'I' : 'Im'
  const { degrees } = key.mode === 'major' ? generateSequence(level, 'major', rng) : generateSequence(4, 'minor', rng)
  const endsAtHome = degrees[degrees.length - 1] === home
  return { key, degrees: level <= 2 && !endsAtHome ? [...degrees, home] : degrees }
}

export interface KeyResult {
  expected: Key
  answered: Key
  correct: boolean
  /** Tipo de erro; `null` quando acertou. */
  errorKind: KeyErrorKind | null
}

export function gradeKey(expected: Key, answered: Key): KeyResult {
  const errorKind = classifyKeyError(expected, answered)
  return { expected, answered, correct: errorKind === null, errorKind }
}

/** Texto de feedback (SPEC, seção 10.3, nas linhas de tom). */
export function keyFeedback(result: KeyResult): string {
  switch (result.errorKind) {
    case null:
      return `É isso: a música repousa em ${keyNamePt(result.expected)}.`
    case 'relative':
      return 'Você achou a relativa. Veja onde a música termina: esse acorde costuma ser o tom.'
    case 'dominant':
      return 'Você parou no V. Se o acorde pede para continuar, ainda não é a casa.'
    case 'subdominant':
      return 'Você parou no IV. Ele soa firme, mas a música não descansa nele: a casa fica uma quarta abaixo.'
    case 'parallel':
      return 'A nota de casa está certa; o modo, não. Ouça o acorde de repouso: aberto é maior, escuro é menor.'
    default:
      return 'Não foi dessa vez. Cante a nota em que a música repousa e procure essa nota no braço.'
  }
}

export interface KeyAttemptContext {
  sessionId: string
  level: Level
  /** Tempo para achar o tom: de quando o som começa até conferir. */
  responseMs: number
  replays: number
  /** Presente quando a resposta foi sobre uma música da biblioteca. */
  songId?: string
}

/** Campos da tentativa de uma resposta de tom. O esperado e o respondido vão como "D:major". */
export function keyAttempt(result: KeyResult, context: KeyAttemptContext): Omit<Attempt, 'id' | 'at'> {
  return {
    sessionId: context.sessionId,
    module: 'key',
    ...(context.songId ? { source: 'song' as const, songId: context.songId } : { source: 'synth' as const }),
    key: result.expected,
    level: context.level,
    expected: keyId(result.expected),
    answered: keyId(result.answered),
    correct: result.correct,
    errorKind: result.errorKind ?? undefined,
    responseMs: context.responseMs,
    replays: context.replays,
    hints: 0,
  }
}
