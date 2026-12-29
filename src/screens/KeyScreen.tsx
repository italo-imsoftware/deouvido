import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PlayIcon, StopIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { DEFAULT_BPM, SLOW_FACTOR, planSequence, voiceChord } from '../audio/plan.ts'
import { usePlayback } from '../audio/usePlayback.ts'
import { ExerciseHeader, LevelAdvice, LevelPicker } from '../components/ExerciseParts.tsx'
import { FieldDiagrams } from '../components/FieldDiagrams.tsx'
import { newAttempt, recordAttempts, updateSettings, useAttempts, useSettings, useStorageStatus } from '../data/store.ts'
import type { Settings } from '../data/types.ts'
import { medianResponseMs } from '../stats/stats.ts'
import { degreeToChord, keyNamePt, type Level, type Mode } from '../theory/index.ts'
import { formatClock, type DailyPart } from '../training/daily.ts'
import { createKeyExercise, gradeKey, keyAttempt, keyFeedback, type KeyExercise, type KeyResult } from '../training/keyExercise.ts'
import { samplingWeights } from '../training/weights.ts'

const ROUNDS_PER_SESSION = 5

/** As doze notas, com as duas grafias onde há duas. */
const NOTE_LABELS = ['C', 'C# · Db', 'D', 'D# · Eb', 'E', 'F', 'F# · Gb', 'G', 'G# · Ab', 'A', 'A# · Bb', 'B']

interface RoundProps {
  exercise: KeyExercise
  /** Texto do canto do cabeçalho: bolinhas da sessão ou tempo restante do Treino do dia. */
  progress: ReactNode
  title: string
  nextLabel: string
  level: Level
  settings: Settings
  sessionId: string
  onNext: (result: KeyResult) => void
}

function Round({ exercise, progress, title, nextLabel, level, settings, sessionId, onNext }: RoundProps) {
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
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      // Com o foco num botão ou numa opção, a tecla vale para ele: é assim que se escolhe a nota pelo teclado.
      if (event.target instanceof Element && event.target.closest('button, a, input')) return
      if (event.key === ' ') {
        event.preventDefault()
        if (playback.playing) playback.stop()
        else play(false)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        if (result) onNext(result)
        else check()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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
            <div className="palette palette--notes">
              {NOTE_LABELS.map((label, pitchClass) => (
                <button
                  key={label}
                  type="button"
                  className="palette__btn"
                  aria-pressed={tonic === pitchClass}
                  disabled={!heard}
                  onClick={() => setTonic(pitchClass)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="segmented" role="radiogroup" aria-label="Maior ou menor">
              {(['major', 'minor'] as const).map((value) => (
                <label key={value} className="segmented__option">
                  <input
                    type="radio"
                    name="key-mode"
                    checked={mode === value}
                    disabled={!heard}
                    onChange={() => setMode(value)}
                  />
                  <span>{value === 'major' ? 'Maior' : 'Menor'}</span>
                </label>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn--primary btn--large btn--block" disabled={!ready} onClick={check}>
            Conferir
          </button>
        </>
      )}

      {result && (
        <>
          <p className="feedback">
            {!result.correct && (
              <>
                Você respondeu <strong>{keyNamePt(result.answered)}</strong>.{' '}
              </>
            )}
            {keyFeedback(result)}
          </p>
          <div className="stack">
            <span className="field-label">Campo harmônico de {keyNamePt(exercise.key)}</span>
            <FieldDiagrams keyValue={exercise.key} tuning={settings.tuning} />
          </div>
          <button type="button" className="btn btn--primary btn--large btn--block" onClick={() => onNext(result)}>
            {nextLabel}
          </button>
        </>
      )}
    </div>
  )
}

interface KeyScreenProps {
  /** Presente quando a tela roda como parte do Treino do dia. */
  daily?: DailyPart
}

/** M-C, Qual é o tom?, com som sintetizado. A versão com música real chega no M3. */
export function KeyScreen({ daily }: KeyScreenProps) {
  const settings = useSettings()
  const storage = useStorageStatus()
  const attempts = useAttempts()
  const level = settings.level.key

  // O tom que foi mais errado nas últimas respostas aparece mais (SPEC 10.2).
  const nextExercise = (previous?: KeyExercise) =>
    createKeyExercise(level, settings.preferredKeys, Math.random, samplingWeights(attempts, 'key'), previous?.key)

  // No Treino do dia a tela já nasce no primeiro tom, sem a abertura.
  const [phase, setPhase] = useState<'intro' | 'exercise' | 'summary'>(daily ? 'exercise' : 'intro')
  const [exercise, setExercise] = useState<KeyExercise | null>(() => (daily ? nextExercise() : null))
  const [results, setResults] = useState<Array<{ exercise: KeyExercise; result: KeyResult }>>([])
  const [sessionId, setSessionId] = useState(daily?.sessionId ?? '')
  const [remaining, setRemaining] = useState(daily?.budgetMs ?? 0)
  const startedAt = useRef(0)

  useWakeLock(phase === 'exercise')

  const start = () => {
    setSessionId(crypto.randomUUID())
    setResults([])
    setExercise(nextExercise())
    setPhase('exercise')
  }

  // Início da contagem do tempo da parte, no Treino do dia.
  useEffect(() => {
    startedAt.current = performance.now()
  }, [])

  useEffect(() => {
    if (!daily || phase !== 'exercise') return
    const interval = window.setInterval(() => {
      setRemaining(Math.max(0, daily.budgetMs - (performance.now() - startedAt.current)))
    }, 500)
    return () => window.clearInterval(interval)
  }, [daily, phase])

  const onNext = (result: KeyResult) => {
    if (!exercise) return
    const list = [...results, { exercise, result }]
    setResults(list)
    const right = list.filter((item) => item.result.correct).length
    if (daily) {
      // O tempo acabou: a parte termina na resposta em que o usuário estava.
      if (performance.now() - startedAt.current >= daily.budgetMs) daily.onDone({ right, total: list.length })
      else setExercise(nextExercise(exercise))
    } else if (list.length >= ROUNDS_PER_SESSION) {
      setPhase('summary')
    } else {
      setExercise(nextExercise(exercise))
    }
  }

  if (phase === 'exercise' && exercise) {
    return (
      <Round
        key={results.length}
        exercise={exercise}
        title={daily ? `${daily.label} · Qual é o tom?` : 'Qual é o tom?'}
        progress={
          daily ? (
            <span aria-label="Tempo restante da parte">{formatClock(remaining)}</span>
          ) : (
            <span className="dots" role="img" aria-label={`Tom ${results.length + 1} de ${ROUNDS_PER_SESSION}`}>
              {Array.from({ length: ROUNDS_PER_SESSION }, (_, index) => (
                <span key={index} data-done={index <= results.length} />
              ))}
            </span>
          )
        }
        nextLabel={
          daily
            ? remaining <= 0
              ? 'Concluir esta parte'
              : 'Continuar'
            : results.length + 1 === ROUNDS_PER_SESSION
              ? 'Ver resumo'
              : 'Próximo tom'
        }
        level={level}
        settings={settings}
        sessionId={sessionId}
        onNext={onNext}
      />
    )
  }

  if (daily) return null

  if (phase === 'summary') {
    const right = results.filter((item) => item.result.correct).length
    const time = medianResponseMs(
      attempts.filter((attempt) => attempt.sessionId === sessionId),
      'key',
    )
    return (
      <div className="exercise">
        <ExerciseHeader title="Fim da sessão" />
        <div className="stats">
          <div className="stat">
            <span className="stat__value">
              {right}/{results.length}
            </span>
            <span className="stat__label">tons certos</span>
          </div>
          <div className="stat">
            <span className="stat__value">{results.length ? Math.round((100 * right) / results.length) : 0}%</span>
            <span className="stat__label">de acerto</span>
          </div>
          {time !== null && (
            <div className="stat">
              <span className="stat__value">{Math.round(time / 1000)} s</span>
              <span className="stat__label">para achar o tom</span>
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="card__title">Tons</h2>
          <ul className="mistakes">
            {results.map((item, index) => (
              <li key={index}>
                <span>
                  <strong>{keyNamePt(item.exercise.key)}</strong> · {item.exercise.degrees.join('–')}
                </span>
                <span className="muted small">
                  {item.result.correct ? 'Certo' : `Você respondeu ${keyNamePt(item.result.answered)}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="btn-row">
          <a className="btn" href={routeHref('treinar')}>
            Voltar
          </a>
          <button type="button" className="btn btn--primary" onClick={start}>
            Outra sessão
          </button>
        </div>
      </div>
    )
  }

  const setLevel = (next: Level) => updateSettings({ level: { ...settings.level, key: next } })

  return (
    <div className="exercise">
      <ExerciseHeader title="Qual é o tom?" />
      <p className="exercise__lede">
        O app toca uma cadência em um tom sorteado. Procure no cavaquinho a nota em que a música repousa e diga se o tom
        é maior ou menor. Cada sessão tem {ROUNDS_PER_SESSION} tons. Por enquanto o som é sintetizado; com música real,
        no marco M3.
      </p>
      <div className="card">
        <span className="field-label">Nível</span>
        <LevelPicker name="key-level" value={level} onChange={setLevel} />
        <p className="muted small">
          O nível escolhe os acordes da cadência. Nos níveis 1 e 2 ela termina em casa; nos seguintes pode terminar em
          suspenso. Os tons menores entram em todos os níveis.
        </p>
        <LevelAdvice module="key" level={level} onAdvance={setLevel} />
      </div>
      {storage === 'unavailable' && (
        <p className="notice">Este navegador não deixou gravar no aparelho. As respostas desta sessão não ficam salvas.</p>
      )}
      <button type="button" className="btn btn--primary btn--large btn--block" onClick={start}>
        Começar
      </button>
    </div>
  )
}
