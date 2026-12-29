import { useRef, useState, type ReactNode } from 'react'
import { PlayIcon, StopIcon } from '../../app/icons.tsx'
import { useRoundKeys } from '../../app/useRoundKeys.ts'
import { DEFAULT_BPM, SLOW_FACTOR, planSequence, voiceChord } from '../../audio/plan.ts'
import { usePlayback } from '../../audio/usePlayback.ts'
import { ExerciseHeader } from '../../components/ExerciseParts.tsx'
import { KeyPicker } from '../../components/KeyPicker.tsx'
import { newAttempt, recordAttempts } from '../../data/store.ts'
import type { Settings } from '../../data/types.ts'
import { degreeToChord, keyNamePt, type Level, type Mode } from '../../theory/index.ts'
import { gradeKey, keyAttempt, type KeyExercise, type KeyResult } from '../../training/keyExercise.ts'
import { KeyReveal } from './KeyReveal.tsx'

export interface RoundProps {
  /** Texto do canto do cabeçalho: bolinhas da sessão ou tempo restante do Treino do dia. */
  progress: ReactNode
  title: string
  nextLabel: string
  level: Level
  settings: Settings
  sessionId: string
  onNext: (result: KeyResult) => void
}

interface SynthRoundProps extends RoundProps {
  exercise: KeyExercise
}

/** Uma rodada de "Qual é o tom?" com som sintetizado: o app toca uma cadência no tom sorteado. */
export function SynthRound({ exercise, progress, title, nextLabel, level, settings, sessionId, onNext }: SynthRoundProps) {
  const playback = usePlayback()
  const [tonic, setTonic] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const [result, setResult] = useState<KeyResult | null>(null)
  const [heard, setHeard] = useState(false)
  const counters = useRef({ replays: 0, startedAt: 0 })

  const play = (slow: boolean) => {
    const voice = (degree: string) => voiceChord(degreeToChord(exercise.key, degree), settings.tuning)
    const plan = planSequence(exercise.degrees.map(voice), {
      bpm: slow ? DEFAULT_BPM * SLOW_FACTOR : DEFAULT_BPM,
      bassVolume: settings.bassVolume,
    })
    if (!heard) {
      counters.current.startedAt = performance.now()
      setHeard(true)
    } else if (result === null) {
      counters.current.replays += 1
    }
    playback.play(plan, settings.timbre)
  }

  const ready = heard && tonic !== null && mode !== null && result === null

  const check = () => {
    if (!ready || tonic === null || mode === null) return
    const graded = gradeKey(exercise.key, { tonic, mode })
    recordAttempts([
      newAttempt(
        keyAttempt(graded, {
          sessionId,
          level,
          responseMs: Math.round(performance.now() - counters.current.startedAt),
          replays: counters.current.replays,
        }),
      ),
    ])
    setResult(graded)
  }

  // Atalhos de teclado: espaço toca e para; Enter confere e segue.
  useRoundKeys({
    onSpace: () => (playback.playing ? playback.stop() : play(false)),
    onEnter: () => (result ? onNext(result) : check()),
  })

  return (
    <div className="exercise">
      <ExerciseHeader title={title}>{progress}</ExerciseHeader>

      <div className="key-banner">
        <div>
          <span className="field-label">Tom</span>
          <div className="key-banner__name">{result ? keyNamePt(exercise.key) : 'Qual é?'}</div>
        </div>
      </div>

      <div className="slots" style={{ gridTemplateColumns: `repeat(${exercise.degrees.length}, minmax(0, 1fr))` }}>
        {exercise.degrees.map((degree, index) => (
          <div key={index} className={`slot slot--filled${playback.chordIndex === index ? ' slot--playing' : ''}`}>
            <span className="slot__index">{index + 1}</span>
            {result ? degree : '♪'}
            {result && <span className="slot__sub">{degreeToChord(exercise.key, degree)}</span>}
          </div>
        ))}
      </div>

      <button
        type="button"
        className="btn btn--primary btn--large btn--block"
        onClick={() => (playback.playing ? playback.stop() : play(false))}
      >
        {playback.playing ? <StopIcon /> : <PlayIcon />}
        {playback.playing ? 'Parar' : heard ? 'Ouvir de novo' : 'Tocar'}
      </button>

      <button type="button" className="btn btn--block" disabled={!heard} onClick={() => play(true)}>
        Mais devagar
      </button>

      {!result && (
        <>
          {!heard && (
            <p className="notice">
              Toque em “Tocar”, procure no cavaquinho a nota em que a música repousa e responda aqui.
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

      {result && <KeyReveal result={result} tuning={settings.tuning} nextLabel={nextLabel} onNext={() => onNext(result)} />}
    </div>
  )
}
