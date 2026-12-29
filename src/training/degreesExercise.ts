/**
 * Monta e corrige um exercício do Treino de graus (M-B), em suas três formas:
 * grau de cada acorde, função de cada acorde, ou qual clichê tocou.
 */

import {
  degreeFunction,
  levelVocabulary,
  parseDegreeLabel,
  sameDegree,
  type Key,
  type Level,
} from '../theory/index.ts'
import type { Attempt, AttemptKind } from '../data/types.ts'
import { clicheLabel, clichesFor } from './cliches.ts'
import { degreeErrorKind, degreeFeedback, functionFeedback } from './feedback.ts'
import { sample, shuffle, type Rng } from './random.ts'
import { generateSequence, pickCliche, pickKey } from './sequences.ts'
import { UNIFORM_WEIGHTS, type SamplingWeights } from './weights.ts'

export type DegreesVariant = Extract<AttemptKind, 'degree' | 'function' | 'cliche'>

export interface DegreesExercise {
  variant: DegreesVariant
  key: Key
  /** Os quatro acordes que tocam, como graus. */
  degrees: string[]
  /** O que se espera em cada casa de resposta: quatro graus, quatro funções ou um clichê. */
  expected: string[]
  /** Alternativas da paleta. */
  options: string[]
}

const FUNCTION_OPTIONS = ['T', 'SD', 'D']
const CLICHE_OPTION_COUNT = 4

export function createDegreesExercise(
  variant: DegreesVariant,
  level: Level,
  preferredKeys: readonly Key[],
  rng: Rng = Math.random,
  weights: SamplingWeights = UNIFORM_WEIGHTS,
): DegreesExercise {
  const key = pickKey(level, preferredKeys, rng, weights.key)

  if (variant === 'cliche') {
    const played = pickCliche(level, key.mode, rng, weights.cliche)
    if (played) {
      const label = clicheLabel(played)
      const others = clichesFor(level, key.mode)
        .map((cliche) => clicheLabel(cliche.degrees))
        .filter((other) => other !== label)
      return {
        variant,
        key,
        degrees: played,
        expected: [label],
        options: shuffle(rng, [label, ...sample(rng, others, CLICHE_OPTION_COUNT - 1)]),
      }
    }
  }

  const { degrees } = generateSequence(level, key.mode, rng, weights)
  if (variant === 'function') {
    return {
      variant,
      key,
      degrees,
      // Todo acorde do vocabulário tem função definida (há teste para isso).
      expected: degrees.map((degree) => degreeFunction(key.mode, degree) ?? 'T'),
      options: FUNCTION_OPTIONS,
    }
  }
  return { variant: 'degree', key, degrees, expected: degrees, options: levelVocabulary(level, key.mode) }
}

export interface SlotResult {
  expected: string
  answered: string | null
  correct: boolean
}

/** Corrige casa a casa. Casa vazia (o usuário revelou) conta como erro. */
export function gradeDegreesExercise(exercise: DegreesExercise, answers: ReadonlyArray<string | null>): SlotResult[] {
  return exercise.expected.map((expected, index) => {
    const answered = answers[index] ?? null
    const correct =
      answered !== null && (exercise.variant === 'degree' ? sameDegree(expected, answered) : expected === answered)
    return { expected, answered, correct }
  })
}

export interface AttemptContext {
  sessionId: string
  level: Level
  /** Tempo da sequência inteira, do primeiro "Tocar" até conferir. */
  responseMs: number
  replays: number
  hints: number
}

/** Campos das tentativas de um exercício corrigido: uma por casa de resposta. */
export function degreesAttempts(
  exercise: DegreesExercise,
  results: readonly SlotResult[],
  context: AttemptContext,
): Array<Omit<Attempt, 'id' | 'at'>> {
  return results.map((result) => ({
    sessionId: context.sessionId,
    module: 'degrees',
    source: 'synth',
    key: exercise.key,
    level: context.level,
    expected: result.expected,
    answered: result.answered,
    correct: result.correct,
    errorKind:
      exercise.variant === 'degree' && !result.correct && result.answered !== null
        ? degreeErrorKind(exercise.key.mode, result.expected, result.answered)
        : undefined,
    responseMs: context.responseMs,
    replays: context.replays,
    hints: context.hints,
    kind: exercise.variant,
  }))
}

/** Texto de feedback: fala do primeiro erro, ou confirma o acerto. */
export function degreesFeedback(exercise: DegreesExercise, results: readonly SlotResult[]): string {
  const wrong = results.find((result) => !result.correct)
  if (!wrong) return exercise.variant === 'cliche' ? 'É esse o clichê.' : 'Tudo certo.'
  if (wrong.answered === null) {
    return exercise.variant === 'cliche' ? `Era ${wrong.expected}.` : 'Veja a resposta e ouça de novo, acompanhando o baixo.'
  }
  if (exercise.variant === 'degree') return degreeFeedback(exercise.key.mode, wrong.expected, wrong.answered)
  if (exercise.variant === 'function') {
    return functionFeedback(wrong.expected as 'T' | 'SD' | 'D', wrong.answered as 'T' | 'SD' | 'D')
  }
  return `Era ${wrong.expected}.`
}

/**
 * Atalho de teclado "número para grau": as alternativas da paleta que ficam no
 * grau `number` (1 a 7), na ordem da paleta. Apertar de novo alterna entre elas.
 */
export function optionsAtDegree(options: readonly string[], number: number): string[] {
  return options.filter((option) => parseDegreeLabel(option)?.step === number - 1)
}
