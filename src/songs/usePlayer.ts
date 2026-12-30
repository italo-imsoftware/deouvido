import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { notePlayable } from '../data/store.ts'
import type { Song } from '../data/types.ts'
import { excerptWindow } from './song.ts'
import {
  PLAYER_STATE,
  describePlayerError,
  loadYouTubeApi,
  type PlayerError,
  type PlayerState,
  type YouTubePlayer,
} from './youtube.ts'

export interface PlayerControls {
  /** Manda tocar. Antes, traz o player para a tela se ele estiver fora dela. */
  play(): void
  pause(): void
  seekTo(seconds: number): void
  /** Tempo do vídeo em segundos, lido do player. 0 enquanto não há player. */
  currentTime(): number
}

export interface Player {
  /** Onde o player é montado. Fica com `<PlayerFrame>`. */
  frameRef: RefObject<HTMLDivElement | null>
  /** `loading` até o player avisar que está pronto; `failed` quando a API do YouTube não carregou. */
  status: 'loading' | 'ready' | 'failed'
  state: PlayerState
  /** A gravação já chegou a tocar neste player. */
  hasPlayed: boolean
  /** Instante (`performance.now()`) em que tocou pela primeira vez; 0 se ainda não tocou. */
  firstPlayedAt(): number
  /** Último erro do player, até a gravação tocar ou o usuário tentar de novo. */
  error: PlayerError | null
  /** O navegador segurou o início da reprodução; o botão de tocar do próprio vídeo resolve. */
  autoplayBlocked: boolean
  controls: PlayerControls
  /** Monta o player de novo: depois de uma falha de rede ou de um erro passageiro. */
  retry(): void
}

/**
 * Quanto esperar o player avisar que está pronto. Sem rede, o iframe é criado
 * mas nunca carrega e nunca avisa nada: passado este tempo, a tela oferece
 * tentar de novo. Se o aviso chegar depois, o player volta a valer.
 */
export const READY_TIMEOUT_MS = 12_000

/** As regras do YouTube pedem o player visível, com mais da metade na tela, quando o app manda tocar. */
function bringIntoView(element: HTMLElement): void {
  const box = element.getBoundingClientRect()
  const visible = Math.max(0, Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0))
  if (visible < box.height / 2) element.scrollIntoView({ block: 'nearest' })
}

/**
 * Um player do YouTube para uma gravação (SPEC, seção 8.2). O estado e o tempo
 * vêm sempre do próprio player, nunca de um relógio do app: pode haver anúncio,
 * espera de rede ou o usuário mexendo nos controles do vídeo.
 *
 * Um player serve a uma gravação só: a tela que troca de gravação troca a
 * `key` do componente. `startSeconds` vale na criação; mudar depois não
 * recomeça o vídeo.
 */
export function useYouTubePlayer(videoId: string, startSeconds = 0): Player {
  const frameRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YouTubePlayer | null>(null)
  const firstPlay = useRef(0)
  const start = useRef(startSeconds)
  const [status, setStatus] = useState<Player['status']>('loading')
  const [state, setState] = useState<PlayerState>(PLAYER_STATE.UNSTARTED)
  const [hasPlayed, setHasPlayed] = useState(false)
  const [error, setError] = useState<PlayerError | null>(null)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    let cancelled = false
    let player: YouTubePlayer | null = null
    let readyTimer = 0

    loadYouTubeApi().then(
      (api) => {
        if (cancelled) return
        // O YouTube troca o elemento dado por um iframe: ele recebe um elemento
        // só dele, fora do que o React controla.
        const target = document.createElement('div')
        frame.replaceChildren(target)
        const created = new api.Player(target, {
          width: '100%',
          height: '100%',
          videoId,
          playerVars: {
            // Toca dentro da página, sem abrir em tela cheia no celular.
            playsinline: 1,
            // Recomendado pela documentação para quem controla o player por JavaScript.
            origin: window.location.origin,
            start: Math.max(0, Math.floor(start.current)),
            rel: 0,
            iv_load_policy: 3,
            hl: 'pt',
          },
          events: {
            onReady: () => {
              if (cancelled) return
              window.clearTimeout(readyTimer)
              playerRef.current = created
              setStatus('ready')
            },
            onStateChange: (event) => {
              if (cancelled) return
              setState(event.data as PlayerState)
              if (event.data !== PLAYER_STATE.PLAYING) return
              if (firstPlay.current === 0) firstPlay.current = performance.now()
              setHasPlayed(true)
              setAutoplayBlocked(false)
              setError(null)
            },
            onError: (event) => {
              if (!cancelled) setError(describePlayerError(event.data))
            },
            onAutoplayBlocked: () => {
              if (!cancelled) setAutoplayBlocked(true)
            },
          },
        })
        player = created
        readyTimer = window.setTimeout(() => {
          if (!cancelled && playerRef.current === null) setStatus('failed')
        }, READY_TIMEOUT_MS)
      },
      () => {
        if (!cancelled) setStatus('failed')
      },
    )

    return () => {
      cancelled = true
      window.clearTimeout(readyTimer)
      playerRef.current = null
      try {
        player?.destroy()
      } catch {
        // O iframe já pode ter saído da página.
      }
      frame.replaceChildren()
    }
  }, [videoId, attempt])

  const controls = useMemo<PlayerControls>(() => {
    const call = <T>(action: (player: YouTubePlayer) => T, fallback: T): T => {
      const player = playerRef.current
      if (!player) return fallback
      try {
        return action(player)
      } catch {
        return fallback
      }
    }
    return {
      play: () => {
        if (frameRef.current) bringIntoView(frameRef.current)
        call((player) => player.playVideo(), undefined)
      },
      pause: () => call((player) => player.pauseVideo(), undefined),
      seekTo: (seconds) => call((player) => player.seekTo(seconds, true), undefined),
      currentTime: () => {
        const time = call((player) => player.getCurrentTime(), 0)
        return typeof time === 'number' && Number.isFinite(time) ? time : 0
      },
    }
  }, [])

  return {
    frameRef,
    status,
    state,
    hasPlayed,
    firstPlayedAt: () => firstPlay.current,
    error,
    autoplayBlocked,
    controls,
    retry: () => {
      setStatus('loading')
      setError(null)
      setAutoplayBlocked(false)
      setAttempt((count) => count + 1)
    },
  }
}

/**
 * O player de uma música da biblioteca. Além de tocar, anota na música o que o
 * player mostrou (tocou, ou está barrada) e pausa quando o app sai da frente:
 * a gravação só toca com o player na tela.
 */
export function useSongPlayer(
  song: Pick<Song, 'id' | 'videoId' | 'excerpt'>,
  startSeconds: number = excerptWindow(song).start,
): Player {
  const player = useYouTubePlayer(song.videoId, startSeconds)
  const { hasPlayed, error, controls } = player
  const songProblem = error?.songProblem ?? false

  useEffect(() => {
    if (hasPlayed) notePlayable(song.id, 'ok')
  }, [hasPlayed, song.id])

  useEffect(() => {
    if (songProblem) notePlayable(song.id, 'blocked')
  }, [songProblem, song.id])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') controls.pause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [controls])

  return player
}
