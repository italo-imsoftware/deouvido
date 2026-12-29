import { describe, expect, it } from 'vitest'
import {
  BASS_LOW,
  BEATS_PER_BAR,
  DEFAULT_BPM,
  SLOW_FACTOR,
  STRUM_GAP_SECONDS,
  bassNote,
  chordAt,
  planSequence,
  voiceChord,
} from './plan.ts'
import { BASS, CAVAQUINHO, midiToHz, renderPluck } from './pluck.ts'

const SAMPLE_RATE = 48000

/** Energia do sinal numa frequência (Goertzel), no primeiro meio segundo. */
function energyAt(samples: Float32Array, hz: number): number {
  const length = Math.min(samples.length, SAMPLE_RATE / 2)
  const w = (2 * Math.PI * hz) / SAMPLE_RATE
  const coefficient = 2 * Math.cos(w)
  let s1 = 0
  let s2 = 0
  for (let n = 0; n < length; n++) {
    const s0 = samples[n] + coefficient * s1 - s2
    s2 = s1
    s1 = s0
  }
  return s1 * s1 + s2 * s2 - coefficient * s1 * s2
}

/** Frequência do fundamental estimada pela autocorrelação. */
function estimateHz(samples: Float32Array, expectedHz: number): number {
  const start = Math.round(0.02 * SAMPLE_RATE)
  const window = Math.round(0.25 * SAMPLE_RATE)
  const expectedLag = SAMPLE_RATE / expectedHz
  let bestLag = 0
  let best = -Infinity
  for (let lag = Math.floor(expectedLag * 0.75); lag <= Math.ceil(expectedLag * 1.25); lag++) {
    let sum = 0
    for (let n = start; n < start + window; n++) sum += samples[n] * samples[n + lag]
    if (sum > best) {
      best = sum
      bestLag = lag
    }
  }
  return SAMPLE_RATE / bestLag
}

describe('timbre', () => {
  it('nota pinçada: começa em zero, termina em zero, pico em 1', () => {
    for (const [midi, timbre] of [
      [62, CAVAQUINHO],
      [83, CAVAQUINHO],
      [40, BASS],
      [51, BASS],
    ] as const) {
      const samples = renderPluck(midiToHz(midi), SAMPLE_RATE, timbre)
      let peak = 0
      for (const sample of samples) {
        expect(Number.isFinite(sample)).toBe(true)
        peak = Math.max(peak, Math.abs(sample))
      }
      expect(samples[0]).toBe(0)
      expect(Math.abs(samples[samples.length - 1])).toBeLessThan(1e-3)
      expect(peak).toBeCloseTo(1, 5)
      expect(samples.length / SAMPLE_RATE).toBeGreaterThan(0.4)
      expect(samples.length / SAMPLE_RATE).toBeLessThanOrEqual(3)
    }
  })

  it('afinação exata em toda a extensão usada (erro menor que 5 cents)', () => {
    const notes: Array<[number, typeof CAVAQUINHO]> = [
      [62, CAVAQUINHO], // corda solta mais grave, D4
      [67, CAVAQUINHO],
      [71, CAVAQUINHO],
      [74, CAVAQUINHO],
      [81, CAVAQUINHO],
      [40, BASS], // E2
      [45, BASS],
      [51, BASS], // D#3
    ]
    for (const [midi, timbre] of notes) {
      const hz = midiToHz(midi)
      const samples = renderPluck(hz, SAMPLE_RATE, timbre)
      const cents = 1200 * Math.log2(estimateHz(samples, hz) / hz)
      // A autocorrelação tem resolução de uma amostra; o limite cobre isso nas notas agudas.
      const resolution = 1200 * Math.log2(1 + hz / SAMPLE_RATE)
      expect(Math.abs(cents), `MIDI ${midi}`).toBeLessThan(Math.max(5, resolution))
      // E a energia está na nota, não nas vizinhas de semitom.
      const own = energyAt(samples, hz)
      expect(own, `MIDI ${midi}`).toBeGreaterThan(20 * energyAt(samples, hz * 2 ** (1 / 12)))
      expect(own, `MIDI ${midi}`).toBeGreaterThan(20 * energyAt(samples, hz * 2 ** (-1 / 12)))
    }
  })

  it('o baixo tem harmônicos fortes acima de 200 Hz, para soar em alto-falante pequeno', () => {
    const hz = midiToHz(40) // E2, 82 Hz
    const samples = renderPluck(hz, SAMPLE_RATE, BASS)
    const fundamental = energyAt(samples, hz)
    // Do 3º ao 6º harmônico (247 a 494 Hz): é o que um alto-falante pequeno toca.
    const upper = [3, 4, 5, 6].reduce((sum, k) => sum + energyAt(samples, hz * k), 0)
    expect(upper).toBeGreaterThan(0.5 * fundamental)
  })

  it('midiToHz: Lá 440 e oitavas', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 6)
    expect(midiToHz(57)).toBeCloseTo(220, 6)
    expect(midiToHz(62)).toBeCloseTo(293.66, 1)
  })
})

describe('vozes do acorde', () => {
  it('o baixo é a fundamental entre E2 e E3', () => {
    for (let pc = 0; pc < 12; pc++) {
      const midi = bassNote(pc)
      expect(midi % 12).toBe(pc)
      expect(midi).toBeGreaterThanOrEqual(BASS_LOW)
      expect(midi).toBeLessThanOrEqual(52)
    }
    expect(bassNote(4)).toBe(40) // E2
    expect(bassNote(0)).toBe(48) // C3
  })

  it('o acorde soa na posição do cavaquinho', () => {
    expect(voiceChord('C')).toEqual({ name: 'C', bass: 48, strings: [64, 67, 72, 76] }) // 2012
    expect(voiceChord('G7')).toEqual({ name: 'G7', bass: 43, strings: [62, 67, 71, 77] }) // 0003
    expect(voiceChord('Am').bass).toBe(45)
  })

  it('usa a afinação pedida', () => {
    expect(voiceChord('G', [62, 67, 71, 76]).strings).toEqual([62, 67, 71, 79])
  })

  it('acorde inválido lança erro', () => {
    expect(() => voiceChord('Xyz')).toThrow(/Sem posição/)
  })
})

describe('plano de reprodução', () => {
  const chords = ['C', 'Am', 'Dm', 'G7'].map((name) => voiceChord(name))
  const beat = 60 / DEFAULT_BPM
  const bar = BEATS_PER_BAR * beat

  it('andamento padrão entre 70 e 90 bpm, compasso 2/4, um acorde por compasso', () => {
    expect(DEFAULT_BPM).toBeGreaterThanOrEqual(70)
    expect(DEFAULT_BPM).toBeLessThanOrEqual(90)
    const plan = planSequence(chords)
    expect(plan.beatSeconds).toBeCloseTo(beat, 9)
    expect(plan.chordStarts).toEqual([0, bar, 2 * bar, 3 * bar])
    expect(plan.referenceStart).toBeNull()
    expect(plan.duration).toBeGreaterThan(4 * bar)
  })

  it('cada acorde é baixo + cavaquinho: 1 nota de baixo e 4 cordas por ataque', () => {
    const plan = planSequence(chords)
    chords.forEach((chord, index) => {
      const events = plan.events.filter((event) => event.chordIndex === index)
      const bass = events.filter((event) => event.voice === 'bass')
      const strings = events.filter((event) => event.voice === 'string')
      expect(bass).toHaveLength(2)
      expect(strings).toHaveLength(8)
      for (const event of bass) expect(event.midi).toBe(chord.bass)
      expect(new Set(strings.map((event) => event.midi))).toEqual(new Set(chord.strings))
      // O baixo cai no tempo; nunca depois das cordas.
      expect(bass[0].time).toBeCloseTo(plan.chordStarts[index], 9)
      expect(bass[1].time).toBeCloseTo(plan.chordStarts[index] + beat, 9)
    })
  })

  it('as cordas entram defasadas em 15 a 25 ms, como batida', () => {
    expect(STRUM_GAP_SECONDS).toBeGreaterThanOrEqual(0.015)
    expect(STRUM_GAP_SECONDS).toBeLessThanOrEqual(0.025)
    const plan = planSequence(chords)
    const firstStrum = plan.events.filter((event) => event.voice === 'string' && event.chordIndex === 0).slice(0, 4)
    // Batida para baixo: da 4ª para a 1ª corda.
    expect(firstStrum.map((event) => event.channel)).toEqual([1, 2, 3, 4])
    for (let i = 1; i < firstStrum.length; i++) {
      expect(firstStrum[i].time - firstStrum[i - 1].time).toBeCloseTo(STRUM_GAP_SECONDS, 9)
    }
    // Segundo tempo: batida para cima.
    const secondStrum = plan.events.filter((event) => event.voice === 'string' && event.chordIndex === 0).slice(4)
    expect(secondStrum.map((event) => event.channel)).toEqual([4, 3, 2, 1])
  })

  it('"só o baixo" tira as cordas; "sem baixo" tira o baixo', () => {
    const onlyBass = planSequence(chords, { bass: 'only' })
    expect(onlyBass.events.every((event) => event.voice === 'bass')).toBe(true)
    expect(onlyBass.events).toHaveLength(8)

    const noBass = planSequence(chords, { bass: 'none' })
    expect(noBass.events.every((event) => event.voice === 'string')).toBe(true)
    expect(noBass.events).toHaveLength(32)
    // O andamento não muda.
    expect(onlyBass.chordStarts).toEqual(noBass.chordStarts)
  })

  it('o volume do baixo só mexe no baixo', () => {
    const loud = planSequence(chords, { bassVolume: 1 })
    const quiet = planSequence(chords, { bassVolume: 0.25 })
    const gains = (plan: typeof loud, voice: 'bass' | 'string') =>
      plan.events.filter((event) => event.voice === voice).map((event) => event.gain)
    expect(gains(quiet, 'string')).toEqual(gains(loud, 'string'))
    gains(quiet, 'bass').forEach((gain, index) => expect(gain).toBeCloseTo(gains(loud, 'bass')[index] * 0.25, 9))
    expect(planSequence(chords, { bassVolume: 0 }).events.filter((e) => e.voice === 'bass').every((e) => e.gain === 0)).toBe(true)
  })

  it('"mais devagar" alarga os tempos na mesma proporção', () => {
    const normal = planSequence(chords)
    const slow = planSequence(chords, { bpm: DEFAULT_BPM * SLOW_FACTOR })
    expect(SLOW_FACTOR).toBeLessThan(1)
    slow.chordStarts.forEach((start, index) => {
      expect(start).toBeCloseTo(normal.chordStarts[index] / SLOW_FACTOR, 9)
    })
    // A batida continua com a mesma defasagem entre cordas.
    const strings = slow.events.filter((event) => event.voice === 'string')
    expect(strings[1].time - strings[0].time).toBeCloseTo(STRUM_GAP_SECONDS, 9)
  })

  it('com referência: o I soa antes, há um respiro e depois vem a sequência', () => {
    const plan = planSequence(chords, { reference: voiceChord('C') })
    expect(plan.referenceStart).toBe(0)
    expect(plan.chordStarts[0]).toBeCloseTo(bar + beat, 9)
    const reference = plan.events.filter((event) => event.chordIndex === -1)
    // Um ataque só: 1 baixo + 4 cordas.
    expect(reference).toHaveLength(5)
    expect(Math.max(...reference.map((event) => event.time))).toBeLessThan(0.1)
    // Nada toca no respiro.
    const firstOfSequence = Math.min(...plan.events.filter((event) => event.chordIndex === 0).map((event) => event.time))
    expect(firstOfSequence).toBeCloseTo(plan.chordStarts[0], 9)
  })

  it('os eventos saem em ordem de tempo', () => {
    const times = planSequence(chords, { reference: voiceChord('C') }).events.map((event) => event.time)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })

  it('chordAt acompanha a reprodução', () => {
    const plan = planSequence(chords, { reference: voiceChord('C') })
    expect(chordAt(plan, -0.01)).toBeNull()
    expect(chordAt(plan, 0)).toBe(-1)
    expect(chordAt(plan, plan.chordStarts[0] - 0.01)).toBe(-1)
    expect(chordAt(plan, plan.chordStarts[0])).toBe(0)
    expect(chordAt(plan, plan.chordStarts[2] + 0.1)).toBe(2)
    expect(chordAt(plan, plan.duration - 0.01)).toBe(3)
    expect(chordAt(plan, plan.duration + 0.01)).toBeNull()

    const plain = planSequence(chords)
    expect(chordAt(plain, 0)).toBe(0)
  })
})
