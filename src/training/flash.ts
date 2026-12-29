/**
 * Perguntas do Campo harmônico relâmpago (M-A): sem áudio, quatro alternativas.
 *
 * Três tipos: tom + grau → acorde; tom + acorde → grau; e, do nível 3 em
 * diante, "que acorde prepara o alvo?".
 */

import {
  degreeToChord,
  keyNamePt,
  levelVocabulary,
  type Key,
  type Level,
} from '../theory/index.ts'
import type { AttemptKind } from '../data/types.ts'
import { pickKey } from './sequences.ts'
import { pick, sample, shuffle, weightedPick, type Rng } from './random.ts'
import { UNIFORM_WEIGHTS, type SamplingWeights } from './weights.ts'

export type FlashKind = Extract<AttemptKind, 'degree-to-chord' | 'chord-to-degree' | 'prepares'>

export interface FlashOption {
  /** O que aparece no botão: nome de acorde ou rótulo de grau. */
  label: string
  /** Grau que a alternativa representa; é o que vai para o registro. */
  degree: string
}

export interface FlashQuestion {
  kind: FlashKind
  key: Key
  prompt: string
  /** Grau esperado. */
  expected: string
  /** Acorde da resposta certa, para o diagrama. */
  chord: string
  options: FlashOption[]
}

export const FLASH_OPTION_COUNT = 4

/** Dominante → alvo que ele prepara, em tom maior. O V7 do tom entra junto. */
const PREPARATIONS: ReadonlyArray<readonly [dominant: string, target: string]> = [
  ['V7', 'I'],
  ['VI7', 'IIm'],
  ['VII7', 'IIIm'],
  ['I7', 'IV'],
  ['II7', 'V7'],
  ['III7', 'VIm'],
]

function preparationsFor(level: Level): Array<readonly [string, string]> {
  const vocabulary = new Set(levelVocabulary(level, 'major'))
  return PREPARATIONS.filter(([dominant, target]) => vocabulary.has(dominant) && vocabulary.has(target))
}

/**
 * Graus de onde saem as alternativas erradas: o vocabulário do nível e o do
 * nível seguinte, ou seja, acordes que o usuário já conhece ou vai aprender em
 * seguida. Em tom menor, que só existe no nível 4, é o campo do tom.
 */
function distractorPool(level: Level, key: Key): string[] {
  const next = Math.min(level + 1, 4) as Level
  return [...new Set([...levelVocabulary(level, key.mode), ...levelVocabulary(next, key.mode)])]
}

function buildOptions(rng: Rng, correct: FlashOption, others: FlashOption[]): FlashOption[] {
  const distinct = others.filter(
    (option, index) =>
      option.label !== correct.label && others.findIndex((other) => other.label === option.label) === index,
  )
  return shuffle(rng, [correct, ...sample(rng, distinct, FLASH_OPTION_COUNT - 1)])
}

function degreeToChordQuestion(rng: Rng, level: Level, key: Key, degree: string): FlashQuestion {
  const chord = degreeToChord(key, degree)
  const others = distractorPool(level, key).map((other) => ({ label: degreeToChord(key, other), degree: other }))
  return {
    kind: 'degree-to-chord',
    key,
    prompt: `Em ${keyNamePt(key)}, qual é o ${degree}?`,
    expected: degree,
    chord,
    options: buildOptions(rng, { label: chord, degree }, others),
  }
}

function chordToDegreeQuestion(rng: Rng, level: Level, key: Key, degree: string): FlashQuestion {
  const chord = degreeToChord(key, degree)
  const others = distractorPool(level, key).map((other) => ({ label: other, degree: other }))
  return {
    kind: 'chord-to-degree',
    key,
    prompt: `Em ${keyNamePt(key)}, o ${chord} é que grau?`,
    expected: degree,
    chord,
    options: buildOptions(rng, { label: degree, degree }, others),
  }
}

function preparesQuestion(rng: Rng, level: Level, key: Key): FlashQuestion {
  const [dominant, target] = pick(rng, preparationsFor(level))
  const chord = degreeToChord(key, dominant)
  // As alternativas erradas são os outros dominantes do tom.
  const others = PREPARATIONS.map(([other]) => ({ label: degreeToChord(key, other), degree: other }))
  return {
    kind: 'prepares',
    key,
    prompt: `Em ${keyNamePt(key)}, que acorde prepara o ${degreeToChord(key, target)}?`,
    expected: dominant,
    chord,
    options: buildOptions(rng, { label: chord, degree: dominant }, others),
  }
}

function sameQuestion(a: FlashQuestion, b: FlashQuestion): boolean {
  return a.kind === b.kind && a.expected === b.expected && a.key.tonic === b.key.tonic && a.key.mode === b.key.mode
}

/**
 * Sorteia uma pergunta. Os tons saem dos preferidos em que o nível tem
 * vocabulário; tons e graus mais errados aparecem mais (`weights`); `previous`
 * evita repetir a mesma pergunta em seguida.
 */
export function generateFlashQuestion(
  level: Level,
  preferredKeys: readonly Key[],
  rng: Rng = Math.random,
  previous?: FlashQuestion,
  weights: SamplingWeights = UNIFORM_WEIGHTS,
): FlashQuestion {
  let question: FlashQuestion | undefined
  for (let attempt = 0; attempt < 20; attempt++) {
    const key = pickKey(level, preferredKeys, rng, weights.key)
    const canAskPreparation = key.mode === 'major' && preparationsFor(level).length >= 2
    const kind = weightedPick<FlashKind>(rng, [
      ['degree-to-chord', 4],
      ['chord-to-degree', 4],
      ['prepares', canAskPreparation ? 2 : 0],
    ])

    if (kind === 'prepares') {
      question = preparesQuestion(rng, level, key)
    } else {
      const degree = weightedPick(
        rng,
        levelVocabulary(level, key.mode).map((item) => [item, weights.degree(item)] as const),
      )
      question =
        kind === 'degree-to-chord'
          ? degreeToChordQuestion(rng, level, key, degree)
          : chordToDegreeQuestion(rng, level, key, degree)
    }
    if (!previous || !sameQuestion(question, previous)) return question
  }
  return question!
}
