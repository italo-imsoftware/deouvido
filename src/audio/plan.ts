/**
 * Plano de reprodução: transforma uma sequência de acordes na lista de notas a
 * tocar, com os tempos em segundos. É puro (sem Web Audio), para poder ser
 * testado; quem agenda as notas no relógio do áudio é o engine.ts.
 *
 * Cada acorde soa como baixo + cavaquinho (SPEC, seção 6): a fundamental na
 * região grave e o acorde na posição do cavaquinho, com as cordas defasadas
 * para soar como batida. Compasso 2/4, um acorde por compasso.
 */

import { STANDARD_TUNING, chordPositions, parseChordName, positionNotes } from '../theory/index.ts'

export interface ChordVoicing {
  name: string
  /** MIDI do baixo: a fundamental entre E2 e E3. */
  bass: number
  /** MIDI de cada corda, da 4ª para a 1ª. */
  strings: number[]
}

/** `only`: só o baixo (dica). `none`: sem baixo (dificuldade extra). */
export type BassMode = 'normal' | 'only' | 'none'

export interface PlanOptions {
  bpm?: number
  bass?: BassMode
  /** 0 a 1. */
  bassVolume?: number
  /** Acorde de referência (o I do tom), tocado antes da sequência. */
  reference?: ChordVoicing | null
}

export interface NoteEvent {
  /** Segundos desde o início do plano. */
  time: number
  midi: number
  voice: 'bass' | 'string'
  /** 0 = baixo; 1 a 4 = cordas. Uma nota nova no mesmo canal abafa a anterior. */
  channel: number
  gain: number
  /** Posição do acorde na sequência; −1 para o acorde de referência. */
  chordIndex: number
}

export interface PlaybackPlan {
  events: NoteEvent[]
  /** Início de cada acorde da sequência, em segundos. */
  chordStarts: number[]
  /** Início do acorde de referência, se houver. */
  referenceStart: number | null
  beatSeconds: number
  /** Duração total, contando a cauda do último acorde. */
  duration: number
}

export const DEFAULT_BPM = 80
/** "Mais devagar": andamento multiplicado por este fator. */
export const SLOW_FACTOR = 0.7
export const BEATS_PER_BAR = 2
/**
 * Defasagem entre cordas na batida (SPEC: 15 a 25 ms). Fica no mínimo: batida
 * de palheta no cavaquinho é rápida; mais aberta que isso soa dedilhado.
 */
export const STRUM_GAP_SECONDS = 0.015
/** O baixo fica entre E2 (40) e E3 (52). */
export const BASS_LOW = 40

const TAIL_SECONDS = 1.4
const BASS_GAIN = 0.75
const STRING_GAIN = 0.3

/** A fundamental na região grave: de E2 (40) a D#3 (51). */
export function bassNote(rootPitchClass: number): number {
  return BASS_LOW + ((((rootPitchClass - BASS_LOW) % 12) + 12) % 12)
}

/** Notas de um acorde pelo nome: baixo e posição no cavaquinho. */
export function voiceChord(chordName: string, tuning: readonly number[] = STANDARD_TUNING): ChordVoicing {
  const chord = parseChordName(chordName)
  const position = chordPositions(chordName, tuning)[0]
  if (!chord || !position) throw new Error(`Sem posição para o acorde "${chordName}"`)
  return { name: chordName, bass: bassNote(chord.root), strings: positionNotes(position, tuning) }
}

interface BarOptions {
  bass: BassMode
  bassVolume: number
  beatSeconds: number
  /** Acorde de referência: um ataque só, que fica soando. */
  single: boolean
}

function barEvents(chord: ChordVoicing, start: number, chordIndex: number, options: BarOptions): NoteEvent[] {
  const events: NoteEvent[] = []
  const beats = options.single ? [0] : [0, 1]

  for (const beat of beats) {
    const time = start + beat * options.beatSeconds
    const accent = beat === 0 ? 1 : 0.55

    if (options.bass !== 'none') {
      events.push({
        time,
        midi: chord.bass,
        voice: 'bass',
        channel: 0,
        gain: BASS_GAIN * options.bassVolume * accent,
        chordIndex,
      })
    }

    if (options.bass !== 'only') {
      // Primeiro tempo: batida para baixo (da 4ª para a 1ª corda). Segundo: para cima.
      const order = chord.strings.map((_, string) => string)
      if (beat === 1) order.reverse()
      order.forEach((string, step) => {
        events.push({
          time: time + step * STRUM_GAP_SECONDS,
          midi: chord.strings[string],
          voice: 'string',
          channel: string + 1,
          gain: STRING_GAIN * accent,
          chordIndex,
        })
      })
    }
  }
  return events
}

/** Monta o plano de uma sequência: referência (opcional), pausa e os acordes. */
export function planSequence(chords: readonly ChordVoicing[], options: PlanOptions = {}): PlaybackPlan {
  const { bpm = DEFAULT_BPM, bass = 'normal', bassVolume = 0.8, reference = null } = options
  const beatSeconds = 60 / bpm
  const barSeconds = BEATS_PER_BAR * beatSeconds
  const bar: Omit<BarOptions, 'single'> = { bass, bassVolume, beatSeconds }

  const events: NoteEvent[] = []
  let cursor = 0
  let referenceStart: number | null = null

  if (reference) {
    referenceStart = 0
    events.push(...barEvents(reference, 0, -1, { ...bar, single: true }))
    // A referência soa por um compasso e há um tempo de respiro antes da sequência.
    cursor = barSeconds + beatSeconds
  }

  const chordStarts = chords.map((chord, index) => {
    const start = cursor + index * barSeconds
    events.push(...barEvents(chord, start, index, { ...bar, single: false }))
    return start
  })

  events.sort((a, b) => a.time - b.time)
  return {
    events,
    chordStarts,
    referenceStart,
    beatSeconds,
    duration: cursor + chords.length * barSeconds + TAIL_SECONDS,
  }
}

/**
 * Qual acorde está soando em `seconds`: índice na sequência, −1 na referência,
 * `null` antes do início ou depois do fim.
 */
export function chordAt(plan: PlaybackPlan, seconds: number): number | null {
  if (seconds < 0 || seconds > plan.duration) return null
  let current: number | null = plan.referenceStart !== null && seconds >= plan.referenceStart ? -1 : null
  plan.chordStarts.forEach((start, index) => {
    if (seconds >= start) current = index
  })
  return current
}
