import { useEffect, useRef, useState } from 'react'
import { PauseIcon, PlayIcon } from '../../app/icons.tsx'
import { songHref } from '../../app/routes.ts'
import { useRoundKeys } from '../../app/useRoundKeys.ts'
import { ExerciseHeader } from '../../components/ExerciseParts.tsx'
import { KeyPicker } from '../../components/KeyPicker.tsx'
import { PlayerFrame, PlayerNotices } from '../../components/PlayerFrame.tsx'
import { newAttempt, recordAttempts } from '../../data/store.ts'
import type { Song } from '../../data/types.ts'
import { EXCERPT_SECONDS, crossedEnd, excerptWindow, songAttemptLevel } from '../../songs/song.ts'
import { useSongPlayer } from '../../songs/usePlayer.ts'
import { PLAYER_STATE } from '../../songs/youtube.ts'
import { keyNamePt, type Key, type Mode } from '../../theory/index.ts'
import { gradeKey, keyAttempt, type KeyResult } from '../../training/keyExercise.ts'
import { KeyReveal } from './KeyReveal.tsx'
import type { RoundProps } from './SynthRound.tsx'

interface SongRoundProps extends RoundProps {
  /** Música com o tom da gravação cadastrado. */
  song: Song & { key: Key }
  /** Para onde o "fechar" leva, quando não é a lista de treinos. */
  close?: { href: string; label: string }
  /** A gravação não toca dentro do app: segue para a próxima, sem registrar resposta. */
  onSkip?: () => void
  /** O player não carregou: troca o resto da sessão para o som sintetizado. */
  onUseSynth?: () => void
}

/**
 * Uma rodada de "Qual é o tom?" com música real (SPEC, M-C): toca um trecho da
 * gravação pelo player do YouTube; depois da resposta, a música segue para o
 * usuário acompanhar com o campo harmônico.
 */
export function SongRound({
  song,
  progress,
  title,
  nextLabel,
  level,
  settings,
  sessionId,
  onNext,
  close,
  onSkip,
  onUseSynth,
}: SongRoundProps) {
  const player = useSongPlayer(song)
  const { controls } = player
  const excerpt = excerptWindow(song)
  const [tonic, setTonic] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const [result, setResult] = useState<KeyResult | null>(null)
  const [excerptEnded, setExcerptEnded] = useState(false)
  const replays = useRef(0)

  const playing = player.state === PLAYER_STATE.PLAYING
  // A resposta só abre depois que a música toca de verdade: é o player que diz.
  const heard = player.hasPlayed
  const answered = result !== null

  // O trecho acaba pelo tempo do player, nunca por um relógio do app: pode
  // haver anúncio, espera de rede ou o usuário mexendo na barra do vídeo.
  useEffect(() => {
    if (!playing || answered) return
    let previous = controls.currentTime()
    const interval = window.setInterval(() => {
      const time = controls.currentTime()
      if (crossedEnd(previous, time, excerpt.end)) {
        controls.pause()
        setExcerptEnded(true)
      }
      previous = time
    }, 250)
    return () => window.clearInterval(interval)
  }, [playing, answered, excerpt.end, controls])

  const restart = () => {
    if (heard && !answered) replays.current += 1
    setExcerptEnded(false)
    controls.seekTo(excerpt.start)
    controls.play()
  }

  const atEnd = excerptEnded || player.state === PLAYER_STATE.ENDED

  const toggle = () => {
    if (playing) controls.pause()
    else if (!answered && atEnd) restart()
    else controls.play()
  }

  const ready = heard && tonic !== null && mode !== null && !answered

  const check = () => {
    if (!ready || tonic === null || mode === null) return
    const graded = gradeKey(song.key, { tonic, mode })
    recordAttempts([
      newAttempt(
        keyAttempt(graded, {
          sessionId,
          level: songAttemptLevel(song, level),
          responseMs: Math.round(performance.now() - player.firstPlayedAt()),
          replays: replays.current,
          songId: song.id,
        }),
      ),
    ])
    setResult(graded)
    // Depois da resposta a música fica tocando, para acompanhar (SPEC, M-C).
    if (!playing) controls.play()
  }

  // Atalhos de teclado: espaço toca e pausa; Enter confere e segue.
  useRoundKeys({
    onSpace: toggle,
    onEnter: () => (result ? onNext(result) : check()),
  })

  const skipButton = onSkip && (
    <button type="button" className="btn btn--primary" onClick={onSkip}>
      Pular esta música
    </button>
  )

  const playLabel = !heard
    ? 'Tocar o trecho'
    : playing
      ? 'Pausar'
      : answered
        ? 'Tocar a música'
        : atEnd
          ? 'Ouvir de novo'
          : 'Continuar'

  return (
    <div className="exercise exercise--wide">
      <ExerciseHeader title={title} close={close}>
        {progress}
      </ExerciseHeader>

      <div className="stage">
        <div className="stage__player">
          <PlayerFrame player={player} />
          <PlayerNotices
            player={player}
            videoId={song.videoId}
            whenBlocked={
              <>
                <a className="btn" href={songHref(song.id)}>
                  Trocar o link
                </a>
                {skipButton}
              </>
            }
            // Depois da resposta não há o que pular: a rodada já contou.
            whenError={!answered && skipButton}
            whenOffline={
              onUseSynth && (
                <button type="button" className="btn btn--primary" onClick={onUseSynth}>
                  Usar som sintetizado
                </button>
              )
            }
          />
        </div>

        <div className="stage__panel">
          <div className="key-banner">
            <div>
              <span className="field-label">Tom</span>
              <div className="key-banner__name">{result ? keyNamePt(song.key) : 'Qual é?'}</div>
            </div>
            <div className="key-banner__song">
              <span className="key-banner__title">{song.title}</span>
              {song.artist && <span className="muted small">{song.artist}</span>}
            </div>
          </div>

          <div className="play-pair">
            <button
              type="button"
              className="btn btn--primary btn--large"
              disabled={player.status !== 'ready'}
              onClick={toggle}
            >
              {playing ? <PauseIcon /> : <PlayIcon />}
              {playLabel}
            </button>
            <button type="button" className="btn btn--large" disabled={!heard} onClick={restart}>
              Do começo
            </button>
          </div>

          {!result && (
            <>
              {!heard && (
                <p className="notice">
                  Toque em “Tocar o trecho”: são {EXCERPT_SECONDS} segundos da gravação. Procure no cavaquinho a nota em
                  que a música repousa e responda aqui.
                </p>
              )}
              <div className="stack">
                <span className="field-label">A casa</span>
                <KeyPicker tonic={tonic} mode={mode} onTonic={setTonic} onMode={setMode} name="key-mode" disabled={!heard} />
              </div>
              <button type="button" className="btn btn--primary btn--large btn--block" disabled={!ready} onClick={check}>
                Conferir
              </button>
            </>
          )}

          {result && (
            <KeyReveal result={result} tuning={settings.tuning} nextLabel={nextLabel} onNext={() => onNext(result)}>
              <p className="muted small">
                A música segue tocando: acompanhe com os acordes abaixo.
                {!song.verified &&
                  ' O tom desta música ainda não foi conferido: se tocando junto ele não bater, corrija na página dela, em Músicas.'}
              </p>
            </KeyReveal>
          )}
        </div>
      </div>
    </div>
  )
}
