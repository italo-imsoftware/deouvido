/**
 * "Tirar primeiro, conferir depois" (SPEC, M-D): o usuário tira o tom e os
 * acordes de ouvido; depois cola a cifra. Aqui se decide em que tom está a
 * gravação e se compara uma coisa com a outra.
 */

import type { Attempt } from '../data/types.ts'
import { relativeKey, sameKey, type Key, type Level } from '../theory/index.ts'
import { gradeKey, keyAttempt, type KeyResult } from './keyExercise.ts'
import {
  gradeAligned,
  partLevel,
  restateDegree,
  sequenceAttempts,
  sequenceScore,
  type SequenceSlot,
} from './songSequence.ts'

export interface FirstTry {
  /** Tom em que o usuário trabalhou: o que ele achou ou, se a música já tinha, o da gravação. */
  key: Key
  /** O tom foi achado por ele, e não informado antes. */
  foundKey: boolean
  /** Acordes tirados de ouvido, como graus de `key`. */
  degrees: string[]
}

export interface Sheet {
  /** Tom da cifra. */
  key: Key
  /** Acordes da cifra, como graus de `key`. */
  degrees: string[]
}

/**
 * A cifra está na mesma altura da gravação? O usuário achou os acordes dele no
 * braço, junto com a música: se boa parte tem o mesmo nome na cifra, as duas
 * estão no mesmo tom, ainda que ele e a cifra discordem de qual é a casa.
 */
export function samePitch(tried: Pick<FirstTry, 'key' | 'degrees'>, sheet: Sheet): boolean {
  if (tried.degrees.length === 0 || sheet.degrees.length === 0) return false
  const written = sheet.degrees.map((degree) => restateDegree(degree, sheet.key, tried.key))
  const { right } = sequenceScore(gradeAligned(tried.key.mode, written, tried.degrees))
  return right >= Math.max(written.length, tried.degrees.length) / 2
}

/**
 * A cifra pode estar transposta: mesmo modo, outra tônica e acordes de outra
 * altura. Só então há dúvida sobre o tom da gravação. Com os mesmos acordes, ou
 * com modos diferentes, o que muda é onde está a casa.
 */
export function mayBeTransposed(tried: FirstTry, sheet: Sheet): boolean {
  return (
    tried.foundKey &&
    tried.key.mode === sheet.key.mode &&
    !sameKey(tried.key, sheet.key) &&
    !samePitch(tried, sheet)
  )
}

/**
 * Os graus da cifra no tom da gravação. Uma cifra transposta tem os mesmos
 * graus; se ela foi lida no relativo (Lá menor para uma música em Dó maior),
 * os graus são reescritos.
 */
export function sheetInRecording(sheet: Sheet, recording: Key): string[] {
  if (sheet.key.mode === recording.mode) return sheet.degrees
  return sheet.degrees.map((degree) => restateDegree(degree, sheet.key, relativeKey(sheet.key)))
}

export interface Comparison {
  /** Tom da gravação. */
  key: Key
  /** O gabarito, como graus de `key`. */
  expected: string[]
  slots: SequenceSlot[]
  /** Presente quando o tom foi achado pelo usuário. */
  keyResult: KeyResult | null
}

/**
 * Compara. `transposed` diz que a gravação está no tom que o usuário achou, e
 * a cifra, em outro. Os acordes dele são lidos no tom certo antes de comparar:
 * quem errou a casa mas ouviu os acordes não perde as casas todas.
 */
export function compareFirstTry(tried: FirstTry, sheet: Sheet, transposed = false): Comparison {
  const recording = tried.foundKey && !(transposed && mayBeTransposed(tried, sheet)) ? sheet.key : tried.key

  const expected = sheetInRecording(sheet, recording)
  const answered = tried.degrees.map((degree) => restateDegree(degree, tried.key, recording))

  return {
    key: recording,
    expected,
    slots: gradeAligned(recording.mode, expected, answered),
    keyResult: tried.foundKey ? gradeKey(recording, tried.key) : null,
  }
}

export interface FirstTryContext {
  songId: string
  sectionId: string
  /** Nível da paleta usada. */
  level: Level
  keySessionId: string
  sequenceSessionId: string
  keyMs: number
  keyReplays: number
  chordsMs: number
  replays: number
}

/**
 * As tentativas do fluxo: a do tom, como em "Qual é o tom?", e uma por acorde
 * do gabarito. Ficam em sessões separadas, porque são treinos diferentes.
 */
export function firstTryAttempts(
  comparison: Comparison,
  context: FirstTryContext,
): { key: Array<Omit<Attempt, 'id' | 'at'>>; sequence: Array<Omit<Attempt, 'id' | 'at'>> } {
  const level = partLevel(context.level, comparison.expected)
  return {
    key: comparison.keyResult
      ? [
          keyAttempt(comparison.keyResult, {
            sessionId: context.keySessionId,
            level,
            responseMs: context.keyMs,
            replays: context.keyReplays,
            songId: context.songId,
          }),
        ]
      : [],
    sequence: sequenceAttempts(comparison.slots, {
      sessionId: context.sequenceSessionId,
      songId: context.songId,
      sectionId: context.sectionId,
      key: comparison.key,
      level,
      responseMs: context.chordsMs,
      replays: context.replays,
    }),
  }
}

// ---------------------------------------------------------------------------
// Rascunho
// ---------------------------------------------------------------------------

/**
 * O que já foi tirado e ainda não foi conferido. Para copiar a cifra o usuário
 * sai do app, e o celular pode fechá-lo enquanto isso. O texto da cifra não
 * entra: pode ter letra, e letra nunca é guardada.
 */
export interface FirstTryDraft {
  songId: string
  step: 'part' | 'chords' | 'sheet'
  name: string
  start?: number
  end?: number
  /** Tom achado pelo usuário, quando a música ainda não tinha. */
  key?: Key
  degrees: string[]
  keyMs: number
  keyReplays: number
  chordsMs: number
  replays: number
}

const DRAFT_KEY = 'deouvido.tirar'

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function saveDraft(draft: FirstTryDraft, storage: DraftStorage = localStorage): void {
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Sem armazenamento, o fluxo segue; só não sobrevive ao app ser fechado.
  }
}

export function clearDraft(storage: DraftStorage = localStorage): void {
  try {
    storage.removeItem(DRAFT_KEY)
  } catch {
    // Nada a limpar.
  }
}

/** O rascunho desta música, se houver um legível. */
export function readDraft(songId: string, storage: DraftStorage = localStorage): FirstTryDraft | null {
  try {
    const draft = JSON.parse(storage.getItem(DRAFT_KEY) ?? 'null') as FirstTryDraft | null
    const steps = ['part', 'chords', 'sheet']
    const valid =
      draft !== null &&
      draft.songId === songId &&
      steps.includes(draft.step) &&
      typeof draft.name === 'string' &&
      Array.isArray(draft.degrees) &&
      draft.degrees.every((degree) => typeof degree === 'string') &&
      [draft.keyMs, draft.keyReplays, draft.chordsMs, draft.replays].every((value) => Number.isFinite(value))
    return valid ? draft : null
  } catch {
    return null
  }
}
