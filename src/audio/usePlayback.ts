import { useCallback, useEffect, useRef, useState } from 'react'
import { audioEngine } from './engine.ts'
import { chordAt, type PlaybackPlan } from './plan.ts'
import { CAVAQUINHO_TIMBRES, type TimbreId } from './pluck.ts'

export interface Playback {
  playing: boolean
  /** Acorde que está soando: índice na sequência, −1 na referência, `null` em silêncio. */
  chordIndex: number | null
  play: (plan: PlaybackPlan, timbre?: TimbreId) => void
  stop: () => void
}

/**
 * Reprodução com acompanhamento visual. A posição vem do relógio do áudio, lida
 * a cada quadro; a tela nunca conta o tempo por conta própria.
 */
export function usePlayback(): Playback {
  const [playing, setPlaying] = useState(false)
  const [chordIndex, setChordIndex] = useState<number | null>(null)
  const frame = useRef(0)

  const follow = useCallback(() => {
    const tick = () => {
      const plan = audioEngine.currentPlan()
      const position = audioEngine.position()
      if (!plan || position === null) {
        setPlaying(false)
        setChordIndex(null)
        return
      }
      setChordIndex(chordAt(plan, position))
      frame.current = requestAnimationFrame(tick)
    }
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(tick)
  }, [])

  const play = useCallback(
    (plan: PlaybackPlan, timbre?: TimbreId) => {
      audioEngine.play(plan, timbre ? CAVAQUINHO_TIMBRES[timbre] : undefined)
      setPlaying(true)
      follow()
    },
    [follow],
  )

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current)
    audioEngine.stop()
    setPlaying(false)
    setChordIndex(null)
  }, [])

  // Ao sair da tela, o som para.
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      audioEngine.stop()
    },
    [],
  )

  return { playing, chordIndex, play, stop }
}
