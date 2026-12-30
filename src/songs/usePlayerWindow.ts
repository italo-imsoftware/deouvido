import { useEffect, useRef, useState } from 'react'
import { crossedEnd } from './song.ts'
import type { Player } from './usePlayer.ts'
import { PLAYER_STATE } from './youtube.ts'

interface PlayerWindowOptions {
  /** Em segundos. */
  start: number
  /** Sem fim, a música segue até o usuário parar. */
  end?: number
  /** Ao chegar no fim, volta ao começo em vez de parar. */
  loop?: boolean
  /** Desligada, a janela não segura mais a música: ela segue depois do fim. */
  active?: boolean
  /** A janela tocou de novo desde o começo, sozinha ou por um toque. */
  onRepeat?: () => void
  /** A música parou no fim da janela. */
  onEnd?: () => void
}

export interface PlayerWindow {
  /** A música parou no fim da janela, ou acabou. */
  atEnd: boolean
  /** Volta ao começo e toca. */
  restart: () => void
  /** Tocar e pausar. No fim, tocar é ouvir de novo. */
  toggle: () => void
  /** Volta alguns segundos, sem passar do começo da janela. */
  back: (seconds: number) => void
}

/**
 * Um pedaço da gravação: começa num ponto e para, ou repete, em outro. O fim é
 * decidido pelo tempo do player, nunca por um relógio do app: pode haver
 * anúncio, espera de rede ou o usuário mexendo na barra do vídeo.
 */
export function usePlayerWindow(
  player: Player,
  { start, end, loop = false, active = true, onRepeat, onEnd }: PlayerWindowOptions,
): PlayerWindow {
  const { controls, state } = player
  const playing = state === PLAYER_STATE.PLAYING
  const [ended, setEnded] = useState(false)
  const listeners = useRef({ onRepeat, onEnd })

  useEffect(() => {
    listeners.current = { onRepeat, onEnd }
  })

  useEffect(() => {
    if (!playing || !active || end === undefined) return
    let previous = controls.currentTime()
    const interval = window.setInterval(() => {
      const time = controls.currentTime()
      const finished = crossedEnd(previous, time, end)
      previous = time
      if (!finished) return
      if (loop) {
        controls.seekTo(start)
        listeners.current.onRepeat?.()
      } else {
        controls.pause()
        setEnded(true)
        listeners.current.onEnd?.()
      }
    }, 250)
    return () => window.clearInterval(interval)
  }, [playing, active, start, end, loop, controls])

  const restart = () => {
    setEnded(false)
    if (player.hasPlayed) onRepeat?.()
    controls.seekTo(start)
    controls.play()
  }

  const atEnd = ended || state === PLAYER_STATE.ENDED

  return {
    atEnd,
    restart,
    toggle: () => {
      if (playing) controls.pause()
      else if (active && atEnd) restart()
      else controls.play()
    },
    back: (seconds) => {
      setEnded(false)
      onRepeat?.()
      controls.seekTo(Math.max(start, controls.currentTime() - seconds))
      controls.play()
    },
  }
}
