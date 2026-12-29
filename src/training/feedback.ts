/**
 * Classificação e texto de feedback para erros de grau (SPEC, seção 10.3).
 * O vocabulário é o dos pilares: repouso, afastamento, tensão, ouvir o baixo.
 */

import { degreeFunction, sameDegree, type HarmonicFunction, type Mode } from '../theory/index.ts'
import type { ErrorKind } from '../data/types.ts'

export const FUNCTION_NAMES: Record<HarmonicFunction, string> = {
  T: 'repouso',
  SD: 'afastamento',
  D: 'tensão',
}

/** Pares da tabela da SPEC. Valem nos dois sentidos (esperado × respondido). */
const PAIR_MESSAGES: ReadonlyArray<readonly [string, string, string]> = [
  ['IV', 'IIm', 'Mesma função: saiu de casa. Ouça o baixo: no IV ele está no 4º grau; no IIm, no 2º.'],
  ['I', 'VIm', 'Mesma função: repouso. O VIm soa mais escuro e o baixo desce uma terça.'],
  ['V7', 'IV', 'O V7 pede a volta para casa; o IV só se afasta. Cante a tônica por cima: no V7 ela incomoda.'],
  ['VI7', 'VIm', 'Mesmo baixo. O VI7 é maior e empurra para o IIm.'],
]

/** Erro de grau: `same-function` quando os dois acordes têm a mesma função. */
export function degreeErrorKind(mode: Mode, expected: string, answered: string): ErrorKind {
  const expectedFunction = degreeFunction(mode, expected)
  return expectedFunction !== null && expectedFunction === degreeFunction(mode, answered) ? 'same-function' : 'other'
}

/** Texto para um grau respondido errado. */
export function degreeFeedback(mode: Mode, expected: string, answered: string): string {
  for (const [a, b, message] of PAIR_MESSAGES) {
    const direct = sameDegree(expected, a) && sameDegree(answered, b)
    const reverse = sameDegree(expected, b) && sameDegree(answered, a)
    if (direct || reverse) return message
  }

  const expectedFunction = degreeFunction(mode, expected)
  const answeredFunction = degreeFunction(mode, answered)
  if (expectedFunction === null || answeredFunction === null) {
    return `Era ${expected}. Ouça o baixo: ele dá a fundamental do acorde.`
  }
  if (expectedFunction === answeredFunction) {
    return `Mesma função: ${FUNCTION_NAMES[expectedFunction]}. Ouça o baixo para separar o ${expected} do ${answered}.`
  }
  return `O ${expected} é ${FUNCTION_NAMES[expectedFunction]}; o ${answered} é ${FUNCTION_NAMES[answeredFunction]}.`
}

/** Texto para uma função respondida errada, no subexercício "função". */
export function functionFeedback(expected: HarmonicFunction, answered: HarmonicFunction): string {
  return `Era ${FUNCTION_NAMES[expected]} (${expected}), não ${FUNCTION_NAMES[answered]} (${answered}).`
}
