/**
 * Sequências de quatro acordes para o treino de graus (M-B).
 *
 * Vêm de duas fontes: a lista de clichês e um gerador por gramática funcional
 * (repouso → afastamento → tensão → repouso, com atalhos). Nunca de sorteio
 * puro, para soarem como música.
 */

import { keyName, levelAdditions, levelVocabulary, type Key, type Level, type Mode } from '../theory/index.ts'
import { clicheLabel, clichesFor } from './cliches.ts'
import { weightedPick, type Rng } from './random.ts'
import { UNIFORM_WEIGHTS, type SamplingWeights } from './weights.ts'

type Weighted = ReadonlyArray<readonly [degree: string, weight: number]>

/**
 * Para onde cada acorde costuma ir, em tom maior, com o peso de cada caminho.
 * Dominantes secundários só resolvem no alvo, uma quinta abaixo.
 */
const MAJOR_NEXT: Record<string, Weighted> = {
  I: [
    ['IV', 3], ['V7', 3], ['VIm', 3], ['IIm', 3], ['IIIm', 1.5],
    ['I7', 2], ['VI7', 2], ['II7', 1.5], ['III7', 1.5], ['VII7', 1],
    ['bVII', 1], ['VIIm7(b5)', 0.7],
  ],
  IIm: [['V7', 6], ['IIIm', 0.6], ['IV', 0.6]],
  IIIm: [['VIm', 3], ['VI7', 3], ['IV', 2.5], ['IIm', 1.5]],
  IV: [['V7', 4], ['I', 3], ['IIm', 1.5], ['IVm', 2.5], ['#IVº', 1.5], ['bVII', 1]],
  V7: [['I', 6], ['VIm', 1.5], ['I7', 0.6], ['IV', 0.4]],
  VIm: [['IIm', 4], ['IV', 3], ['II7', 2], ['V7', 1], ['IIIm', 0.6]],
  'VIIm7(b5)': [['III7', 5], ['I', 1]],
  I7: [['IV', 1]],
  II7: [['V7', 1]],
  III7: [['VIm', 1]],
  VI7: [['IIm', 1]],
  VII7: [['IIIm', 1]],
  IVm: [['I', 4], ['V7', 2]],
  bVII: [['I', 4], ['IV', 2]],
  '#IVº': [['V7', 3], ['I', 3]],
}

const MINOR_NEXT: Record<string, Weighted> = {
  Im: [['IVm', 3], ['V7', 3], ['bVII', 2.5], ['bVI', 2], ['bIII', 2], ['IIm7(b5)', 2]],
  'IIm7(b5)': [['V7', 6]],
  bIII: [['bVI', 2.5], ['IVm', 2], ['bVII', 1.5], ['V7', 1], ['IIm7(b5)', 1]],
  IVm: [['V7', 4], ['Im', 3], ['bVII', 1], ['IIm7(b5)', 1]],
  V7: [['Im', 6], ['bVI', 1.5]],
  bVI: [['V7', 3], ['bVII', 2], ['IIm7(b5)', 2], ['IVm', 1], ['Im', 1], ['bIII', 1]],
  bVII: [['bVI', 3], ['Im', 3], ['bIII', 3]],
}

interface Grammar {
  next: Record<string, Weighted>
  /** Onde a sequência pode começar. */
  start: Weighted
  /** Onde pode terminar: em repouso ou em suspensão, nunca num acorde que pede resolução. */
  end: readonly string[]
}

const GRAMMARS: Record<Mode, Grammar> = {
  major: {
    next: MAJOR_NEXT,
    start: [['I', 6], ['VIm', 1.5], ['IIm', 1], ['IV', 1], ['IIIm', 0.7]],
    end: ['I', 'V7', 'IV', 'VIm'],
  },
  minor: {
    next: MINOR_NEXT,
    start: [['Im', 6], ['IVm', 1], ['bVI', 0.7], ['bIII', 0.5]],
    end: ['Im', 'V7'],
  },
}

export const SEQUENCE_LENGTH = 4

/** Acordes para onde `degree` pode ir, segundo a gramática do modo. */
export function allowedNext(mode: Mode, degree: string): string[] {
  return (GRAMMARS[mode].next[degree] ?? []).map(([next]) => next)
}

/**
 * Uma caminhada pela gramática, restrita ao vocabulário. `null` se cair num beco.
 * O peso de cada caminho é o da gramática vezes o peso do acorde de destino:
 * o que o usuário mais erra aparece mais, sem a sequência deixar de soar como música.
 */
function walk(mode: Mode, vocabulary: ReadonlySet<string>, rng: Rng, degreeWeight: (degree: string) => number): string[] | null {
  const grammar = GRAMMARS[mode]
  const inVocabulary = (options: Weighted): Weighted =>
    options.filter(([degree]) => vocabulary.has(degree)).map(([degree, weight]) => [degree, weight * degreeWeight(degree)] as const)

  const starts = inVocabulary(grammar.start)
  if (starts.length === 0) return null
  const sequence = [weightedPick(rng, starts)]

  while (sequence.length < SEQUENCE_LENGTH) {
    let options = inVocabulary(grammar.next[sequence[sequence.length - 1]] ?? [])
    if (sequence.length === SEQUENCE_LENGTH - 1) {
      options = options.filter(([degree]) => grammar.end.includes(degree))
    }
    if (options.length === 0) return null
    sequence.push(weightedPick(rng, options))
  }
  // Vaivém A–B–A–B: a segunda metade só repete a primeira, não treina nada novo.
  if (sequence[0] === sequence[2] && sequence[1] === sequence[3]) return null
  return sequence
}

export interface GeneratedSequence {
  degrees: string[]
  source: 'cliche' | 'grammar'
}

/** Sorteia um clichê do modo, preferindo os do próprio nível e os mais errados. */
export function pickCliche(
  level: Level,
  mode: Mode,
  rng: Rng,
  clicheWeight: (label: string) => number = UNIFORM_WEIGHTS.cliche,
): string[] | null {
  const cliches = clichesFor(level, mode)
  if (cliches.length === 0) return null
  return [
    ...weightedPick(
      rng,
      cliches.map((cliche) => [cliche.degrees, (cliche.level === level ? 3 : 1) * clicheWeight(clicheLabel(cliche.degrees))] as const),
    ),
  ]
}

/** Gera uma sequência pela gramática. `null` quando o modo não tem vocabulário no nível. */
export function generateByGrammar(
  level: Level,
  mode: Mode,
  rng: Rng,
  degreeWeight: (degree: string) => number = UNIFORM_WEIGHTS.degree,
): string[] | null {
  const vocabulary = new Set(levelVocabulary(level, mode))
  if (vocabulary.size === 0) return null
  const additions = new Set(levelAdditions(level, mode))
  // Na maior parte das vezes, a sequência tem de usar o que o nível traz de novo.
  const mustUseNew = rng() < 0.75

  let fallback: string[] | null = null
  for (let attempt = 0; attempt < 200; attempt++) {
    const sequence = walk(mode, vocabulary, rng, degreeWeight)
    if (!sequence) continue
    if (!mustUseNew || sequence.some((degree) => additions.has(degree))) return sequence
    fallback ??= sequence
  }
  return fallback
}

/**
 * Uma sequência para o nível e o modo: às vezes um clichê, às vezes uma
 * sequência nova da gramática.
 */
export function generateSequence(
  level: Level,
  mode: Mode,
  rng: Rng = Math.random,
  weights: SamplingWeights = UNIFORM_WEIGHTS,
): GeneratedSequence {
  const cliche = pickCliche(level, mode, rng, weights.cliche)
  if (cliche && rng() < 0.4) return { degrees: cliche, source: 'cliche' }

  const generated = generateByGrammar(level, mode, rng, weights.degree)
  if (generated) return { degrees: generated, source: 'grammar' }
  if (cliche) return { degrees: cliche, source: 'cliche' }
  throw new Error(`Sem vocabulário para o nível ${level} em tom ${mode === 'major' ? 'maior' : 'menor'}`)
}

/**
 * Tons em que o nível tem vocabulário: até o nível 3 só os maiores; no 4, também
 * os menores. Se nenhum tom preferido servir, vale Dó maior.
 */
export function eligibleKeys(level: Level, preferredKeys: readonly Key[]): Key[] {
  const eligible = preferredKeys.filter((key) => levelVocabulary(level, key.mode).length > 0)
  return eligible.length > 0 ? eligible : [{ tonic: 0, mode: 'major' }]
}

/** Sorteia o tom entre os possíveis, com peso maior nos que o usuário mais erra. */
export function pickKey(
  level: Level,
  preferredKeys: readonly Key[],
  rng: Rng = Math.random,
  keyWeight: (name: string) => number = UNIFORM_WEIGHTS.key,
): Key {
  return weightedPick(
    rng,
    eligibleKeys(level, preferredKeys).map((key) => [key, keyWeight(keyName(key))] as const),
  )
}
