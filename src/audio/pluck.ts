/**
 * Timbre de corda pinçada, calculado uma vez por nota e guardado em buffer.
 *
 * Cada nota é a soma de harmônicos que decaem, os agudos mais rápido que os
 * graves, como numa corda de verdade. Não é Karplus-Strong: aqui a afinação é
 * exata por construção, o que importa mais num treino de ouvido do que o
 * realismo do ataque.
 *
 * O que separa o cavaquinho do violão, e que os parâmetros abaixo reproduzem:
 * corda de aço tocada com palheta perto da ponte (muito brilho e um estalo no
 * ataque), corpo pequeno (pouco grave, presença na região de 1 a 3 kHz) e
 * sustentação curta.
 */

export interface Timbre {
  /** Identifica o timbre no cache de notas já calculadas. */
  id: string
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
  /** Subida do ataque, em segundos. Zero = ataque seco, de palheta. */
  attackSeconds: number
  /** Estalo da palheta: volume do ruído do ataque em relação à nota. Zero = sem estalo. */
  pickNoise: number
  /** Corpo pequeno: abaixo desta frequência o som perde força. Zero = sem corte. */
  bodyLowCutHz: number
  /** Região que o corpo realça, e quanto (0 = nada; 1 = dobra a amplitude no centro). */
  presenceHz: number
  presenceGain: number
}

const CAVAQUINHO_BASE = {
  pluckPosition: 0.11,
  rolloff: 1,
  referenceHz: 440,
  maxPartials: 32,
  maxHz: 13000,
  stiffness: 0.0001,
  attackSeconds: 0,
  bodyLowCutHz: 330,
  presenceHz: 2300,
  presenceGain: 0.8,
}

/** Cavaquinho: brilhante, com estalo de palheta e sustentação curta. */
export const CAVAQUINHO_BRIGHT: Timbre = {
  ...CAVAQUINHO_BASE,
  id: 'cavaquinho-bright',
  decaySeconds: 0.9,
  damping: 0.02,
  pickNoise: 0.3,
}

/** Cavaquinho mais seco: a nota morre mais depressa e a palheta aparece mais. */
export const CAVAQUINHO_DRY: Timbre = {
  ...CAVAQUINHO_BASE,
  id: 'cavaquinho-dry',
  decaySeconds: 0.5,
  damping: 0.03,
  pickNoise: 0.45,
}

export const CAVAQUINHO_TIMBRES = {
  bright: CAVAQUINHO_BRIGHT,
  dry: CAVAQUINHO_DRY,
} as const

export type TimbreId = keyof typeof CAVAQUINHO_TIMBRES

export const DEFAULT_TIMBRE: TimbreId = 'bright'

/**
 * Baixo: redondo, de ataque macio e sem brilho acima de 1,5 kHz, para não se
 * confundir com o cavaquinho. Mantém os harmônicos entre 250 Hz e 1 kHz:
 * alto-falante de celular quase não reproduz abaixo de 200 Hz, e são eles que
 * fazem a nota grave ser ouvida ali.
 */
export const BASS: Timbre = {
  id: 'bass',
  pluckPosition: 0.13,
  rolloff: 1.15,
  decaySeconds: 2,
  referenceHz: 110,
  damping: 0.02,
  maxPartials: 24,
  maxHz: 1500,
  stiffness: 0.00005,
  attackSeconds: 0.004,
  pickNoise: 0,
  bodyLowCutHz: 0,
  // Reforço na faixa que o alto-falante do celular reproduz.
  presenceHz: 550,
  presenceGain: 0.8,
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

const FADE_OUT_SECONDS = 0.04
const PICK_SECONDS = 0.03
/** O estalo da palheta morre em poucos milissegundos. */
const PICK_DECAY_SECONDS = 0.004

/** Quanto o corpo do instrumento deixa passar de cada frequência. */
function bodyGain(hz: number, timbre: Timbre): number {
  let gain = 1
  if (timbre.bodyLowCutHz > 0) {
    gain *= (hz * hz) / (hz * hz + timbre.bodyLowCutHz * timbre.bodyLowCutHz)
  }
  if (timbre.presenceGain > 0) {
    const octaves = Math.log2(hz / timbre.presenceHz)
    gain *= 1 + timbre.presenceGain * Math.exp(-(octaves * octaves) / (2 * 0.75 * 0.75))
  }
  return gain
}

/** Ruído determinístico (a mesma nota sai sempre igual), com pico em 1. */
function pickBurst(length: number, sampleRate: number, seed: number): Float64Array {
  const burst = new Float64Array(length)
  let state = seed >>> 0 || 1
  const random = () => {
    // xorshift32
    state ^= state << 13
    state >>>= 0
    state ^= state >>> 17
    state ^= state << 5
    state >>>= 0
    return state / 4294967296 - 0.5
  }
  // Passa-faixa simples: diferença (tira o grave) seguida de um polo (tira o chiado).
  const smoothing = 1 - Math.exp((-2 * Math.PI * 6000) / sampleRate)
  const rise = 0.001 * sampleRate
  let previousNoise = 0
  let filtered = 0
  let peak = 0
  for (let n = 0; n < length; n++) {
    const noise = random()
    filtered += smoothing * (noise - previousNoise - filtered)
    previousNoise = noise
    // Sobe em 1 ms (a primeira amostra é zero) e morre em poucos milissegundos.
    burst[n] = filtered * Math.min(1, n / rise) * Math.exp(-n / (PICK_DECAY_SECONDS * sampleRate))
    peak = Math.max(peak, Math.abs(burst[n]))
  }
  if (peak > 0) for (let n = 0; n < length; n++) burst[n] /= peak
  return burst
}

/** Amostras de uma nota pinçada, com pico em 1. */
export function renderPluck(hz: number, sampleRate: number, timbre: Timbre): Float32Array {
  // Notas agudas sustentam menos.
  const fundamentalDecay = Math.min(3.5, Math.max(0.3, timbre.decaySeconds * Math.sqrt(timbre.referenceHz / hz)))
  const duration = Math.min(3, fundamentalDecay * 0.85)
  const length = Math.ceil(duration * sampleRate)
  const sum = new Float64Array(length)
  const highest = Math.min(timbre.maxHz, sampleRate * 0.45)

  for (let k = 1; k <= timbre.maxPartials; k++) {
    const partialHz = hz * k * Math.sqrt(1 + timbre.stiffness * k * k)
    if (partialHz > highest) break
    const amplitude =
      (Math.sin(Math.PI * k * timbre.pluckPosition) / k ** timbre.rolloff) * bodyGain(partialHz, timbre)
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

  if (timbre.attackSeconds > 0) {
    const attackLength = Math.min(length, Math.round(timbre.attackSeconds * sampleRate))
    for (let n = 0; n < attackLength; n++) sum[n] *= 0.5 - 0.5 * Math.cos((Math.PI * n) / attackLength)
  }

  if (timbre.pickNoise > 0 && peak > 0) {
    const burst = pickBurst(Math.min(length, Math.round(PICK_SECONDS * sampleRate)), sampleRate, Math.round(hz * 100))
    for (let n = 0; n < burst.length; n++) sum[n] += burst[n] * timbre.pickNoise * peak
  }

  peak = 0
  for (let n = 0; n < length; n++) peak = Math.max(peak, Math.abs(sum[n]))
  const fadeLength = Math.min(length, Math.round(FADE_OUT_SECONDS * sampleRate))
  const samples = new Float32Array(length)
  for (let n = 0; n < length; n++) {
    const fade = n >= length - fadeLength ? (length - 1 - n) / fadeLength : 1
    samples[n] = peak > 0 ? (sum[n] / peak) * fade : 0
  }
  return samples
}
