/**
 * Timbre de corda pinçada, calculado uma vez por nota e guardado em buffer.
 *
 * Cada nota é a soma de harmônicos que decaem, os agudos mais rápido que os
 * graves, como numa corda de verdade. Não é Karplus-Strong: aqui a afinação é
 * exata por construção, o que importa mais num treino de ouvido do que o
 * realismo do ataque.
 */

export interface Timbre {
  /** Onde a corda é tocada: 0 = na ponte, 0,5 = no meio. Define o peso de cada harmônico. */
  pluckPosition: number
  /** Brilho: a amplitude do harmônico k cai com 1 / k^rolloff. Menor = mais brilhante. */
  rolloff: number
  /** Segundos para o fundamental cair 60 dB na nota de referência. */
  decaySeconds: number
  referenceHz: number
  /** Quanto mais rápido os harmônicos agudos morrem. */
  damping: number
  maxPartials: number
  maxHz: number
  /** Rigidez da corda: afasta de leve os harmônicos agudos, como em corda de aço. */
  stiffness: number
}

/** Cordas de aço, palheta perto da ponte: brilhante e de sustentação curta. */
export const CAVAQUINHO: Timbre = {
  pluckPosition: 0.17,
  rolloff: 1.1,
  decaySeconds: 1.7,
  referenceHz: 440,
  damping: 0.03,
  maxPartials: 24,
  maxHz: 11000,
  stiffness: 0.00012,
}

/**
 * Baixo: tocado perto da ponte, como a baixaria do violão de sete cordas, para
 * ter harmônicos fortes entre 250 Hz e 1 kHz. Alto-falante de celular quase não
 * reproduz abaixo de 200 Hz; são esses harmônicos que fazem a nota grave ser
 * ouvida ali.
 */
export const BASS: Timbre = {
  pluckPosition: 0.13,
  rolloff: 1.15,
  decaySeconds: 2.4,
  referenceHz: 110,
  damping: 0.015,
  maxPartials: 40,
  maxHz: 5000,
  stiffness: 0.00005,
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

const FADE_OUT_SECONDS = 0.04

/** Amostras de uma nota pinçada, com pico em 1. */
export function renderPluck(hz: number, sampleRate: number, timbre: Timbre): Float32Array {
  // Notas agudas sustentam menos.
  const fundamentalDecay = Math.min(3.5, Math.max(0.5, timbre.decaySeconds * Math.sqrt(timbre.referenceHz / hz)))
  const duration = Math.min(3, fundamentalDecay * 0.85)
  const length = Math.ceil(duration * sampleRate)
  const sum = new Float64Array(length)
  const highest = Math.min(timbre.maxHz, sampleRate * 0.45)

  for (let k = 1; k <= timbre.maxPartials; k++) {
    const partialHz = hz * k * Math.sqrt(1 + timbre.stiffness * k * k)
    if (partialHz > highest) break
    const amplitude = Math.sin(Math.PI * k * timbre.pluckPosition) / k ** timbre.rolloff
    if (Math.abs(amplitude) < 1e-4) continue

    // Senoide amortecida A·r^n·sin(w·n), calculada por recorrência (sem Math.sin por amostra).
    const decay = fundamentalDecay / (1 + timbre.damping * (k - 1) ** 2)
    const r = 10 ** (-3 / (decay * sampleRate))
    const w = (2 * Math.PI * partialHz) / sampleRate
    const a1 = 2 * r * Math.cos(w)
    const a2 = -r * r
    let older = (-amplitude * Math.sin(w)) / r
    let previous = 0
    for (let n = 1; n < length; n++) {
      const sample = a1 * previous + a2 * older
      sum[n] += sample
      older = previous
      previous = sample
    }
  }

  let peak = 0
  for (let n = 0; n < length; n++) peak = Math.max(peak, Math.abs(sum[n]))
  const fadeLength = Math.min(length, Math.round(FADE_OUT_SECONDS * sampleRate))
  const samples = new Float32Array(length)
  for (let n = 0; n < length; n++) {
    const fade = n >= length - fadeLength ? (length - 1 - n) / fadeLength : 1
    samples[n] = peak > 0 ? (sum[n] / peak) * fade : 0
  }
  return samples
}
