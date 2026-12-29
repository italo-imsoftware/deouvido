/**
 * Motor de áudio (SPEC, seção 6): Web Audio API, sem biblioteca.
 *
 * As notas são agendadas pelo relógio do AudioContext, nunca por setTimeout.
 * O contexto só pode ser criado e destravado dentro de um toque do usuário,
 * por isso todo exercício abre com um botão "Tocar".
 */

import { BASS, CAVAQUINHO_BRIGHT, midiToHz, renderPluck, type Timbre } from './pluck.ts'
import type { PlaybackPlan } from './plan.ts'

/** Folga entre o pedido e a primeira nota, para o agendamento sair certo. */
const LEAD_SECONDS = 0.08
/** Tempo para abafar a nota anterior da mesma corda quando entra uma nova. */
const DAMP_SECONDS = 0.025

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
  level: number
}

export interface ScheduleOptions {
  /** Timbre das cordas do cavaquinho. Padrão: o brilhante. */
  stringTimbre?: Timbre
  /** Notas já calculadas, para não refazer a cada reprodução. */
  buffers?: Map<string, AudioBuffer>
}

/**
 * Agenda as notas de um plano num contexto de áudio, a partir de `startTime`.
 * Serve tanto para o AudioContext ao vivo quanto para um OfflineAudioContext.
 */
export function schedulePlan(
  context: BaseAudioContext,
  destination: AudioNode,
  plan: PlaybackPlan,
  startTime: number,
  options: ScheduleOptions = {},
): Voice[] {
  const { stringTimbre = CAVAQUINHO_BRIGHT, buffers = new Map<string, AudioBuffer>() } = options
  const voices: Voice[] = []
  const lastOnChannel = new Map<number, Voice>()

  for (const event of plan.events) {
    const timbre = event.voice === 'bass' ? BASS : stringTimbre
    const key = `${timbre.id}:${event.midi}:${context.sampleRate}`
    let buffer = buffers.get(key)
    if (!buffer) {
      const samples = renderPluck(midiToHz(event.midi), context.sampleRate, timbre)
      buffer = context.createBuffer(1, samples.length, context.sampleRate)
      buffer.getChannelData(0).set(samples)
      buffers.set(key, buffer)
    }

    const time = startTime + event.time
    const source = context.createBufferSource()
    source.buffer = buffer
    const gain = context.createGain()
    gain.gain.setValueAtTime(event.gain, time)
    source.connect(gain).connect(destination)
    source.start(time)

    // A corda só soa uma nota por vez: a nova abafa a anterior.
    const previous = lastOnChannel.get(event.channel)
    if (previous) {
      previous.gain.gain.setValueAtTime(previous.level, time)
      previous.gain.gain.linearRampToValueAtTime(0, time + DAMP_SECONDS)
      previous.source.stop(time + DAMP_SECONDS + 0.01)
    }

    const voice = { source, gain, level: event.gain }
    lastOnChannel.set(event.channel, voice)
    voices.push(voice)
  }
  return voices
}

export class AudioEngine {
  private context: AudioContext | null = null
  private output: AudioNode | null = null
  private readonly buffers = new Map<string, AudioBuffer>()
  private voices: Voice[] = []
  private plan: PlaybackPlan | null = null
  private startedAt = 0

  /** Cria e destrava o contexto. Chamar dentro de um toque ou clique do usuário. */
  unlock(): AudioContext {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' })
      // Limitador na saída: cinco notas somadas não podem estourar.
      const limiter = this.context.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.2
      limiter.connect(this.context.destination)
      this.output = limiter
    }
    if (this.context.state !== 'running') void this.context.resume()
    return this.context
  }

  /** Toca um plano do início. Interrompe o que estiver tocando. */
  play(plan: PlaybackPlan, stringTimbre?: Timbre): void {
    const context = this.unlock()
    this.stop()
    this.plan = plan
    this.startedAt = context.currentTime + LEAD_SECONDS
    this.voices = schedulePlan(context, this.output!, plan, this.startedAt, { stringTimbre, buffers: this.buffers })
  }

  stop(): void {
    if (!this.context) return
    const now = this.context.currentTime
    for (const voice of this.voices) {
      try {
        voice.gain.gain.cancelScheduledValues(now)
        voice.gain.gain.setTargetAtTime(0, now, 0.015)
        voice.source.stop(now + 0.1)
      } catch {
        // A nota já tinha terminado.
      }
    }
    this.voices = []
    this.plan = null
  }

  /**
   * Segundos desde o início do plano em reprodução, lidos do relógio do áudio.
   * `null` quando nada está tocando ou o plano já terminou.
   */
  position(): number | null {
    if (!this.context || !this.plan) return null
    const seconds = this.context.currentTime - this.startedAt
    return seconds > this.plan.duration ? null : seconds
  }

  /** O plano em reprodução, se houver. */
  currentPlan(): PlaybackPlan | null {
    return this.position() === null ? null : this.plan
  }
}

/** Um motor só para o app inteiro. */
export const audioEngine = new AudioEngine()
