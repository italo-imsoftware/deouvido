import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PlayIcon, StopIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { DEFAULT_BPM, SLOW_FACTOR, planSequence, voiceChord } from '../audio/plan.ts'
import { usePlayback } from '../audio/usePlayback.ts'
import { ChordDiagram } from '../components/ChordDiagram.tsx'
import { ExerciseHeader, LevelAdvice, LevelPicker, Toggle } from '../components/ExerciseParts.tsx'
import { newAttempts, recordAttempts, updateSettings, useAttempts, useSettings, useStorageStatus } from '../data/store.ts'
import type { Settings } from '../data/types.ts'
import {
  chordPositions,
  degreeToChord,
  keyName,
  keyNamePt,
  type HarmonicFunction,
  type Level,
} from '../theory/index.ts'
import {
  createDegreesExercise,
  degreesAttempts,
  degreesFeedback,
  gradeDegreesExercise,
  optionsAtDegree,
  type DegreesExercise,
  type DegreesVariant,
  type SlotResult,
} from '../training/degreesExercise.ts'
import { formatClock, type DailyPart } from '../training/daily.ts'
import { FUNCTION_NAMES } from '../training/feedback.ts'
import { samplingWeights } from '../training/weights.ts'

const SEQUENCES_PER_SESSION = 5

const VARIANTS: Array<{ id: DegreesVariant; label: string; hint: string }> = [
  { id: 'degree', label: 'Graus', hint: 'Marque o grau de cada um dos quatro acordes.' },
  { id: 'function', label: 'Função', hint: 'Antes do acorde exato: repouso, afastamento ou tensão.' },
  { id: 'cliche', label: 'Clichês', hint: 'Reconheça a sequência inteira, como um bloco.' },
]

interface SessionOptions {
  variant: DegreesVariant
  /** Não anuncia o tom nem toca o acorde de referência. */
  hiddenKey: boolean
  /** Só o cavaquinho, sem o baixo. */
  noBass: boolean
}

interface FinishedSequence {
  exercise: DegreesExercise
  results: SlotResult[]
}

type PlayMode = 'normal' | 'slow' | 'bass'

// ---------------------------------------------------------------------------
// Uma sequência
// ---------------------------------------------------------------------------

interface SequenceProps {
  exercise: DegreesExercise
  title: string
  /** Canto do cabeçalho: bolinhas da sessão ou tempo restante do Treino do dia. */
  progress: ReactNode
  nextLabel: string
  level: Level
  options: SessionOptions
  settings: Settings
  sessionId: string
  onNext: (results: SlotResult[]) => void
}

function Sequence({ exercise, title, progress, nextLabel, level, options, settings, sessionId, onNext }: SequenceProps) {
  const playback = usePlayback()
  const slotCount = exercise.expected.length
  const [answers, setAnswers] = useState<Array<string | null>>(() => Array<string | null>(slotCount).fill(null))
  const [selected, setSelected] = useState(0)
  const [results, setResults] = useState<SlotResult[] | null>(null)
  const [heard, setHeard] = useState(false)
  const counters = useRef({ replays: 0, hints: 0, startedAt: 0 })

  const tonic = exercise.key.mode === 'major' ? 'I' : 'Im'
  // Conferida a resposta, o tom deixa de ser segredo.
  const keyVisible = !options.hiddenKey || results !== null
  const isCliche = exercise.variant === 'cliche'

  const play = (mode: PlayMode) => {
    const voice = (degree: string) => voiceChord(degreeToChord(exercise.key, degree), settings.tuning)
    const plan = planSequence(exercise.degrees.map(voice), {
      bpm: mode === 'slow' ? DEFAULT_BPM * SLOW_FACTOR : DEFAULT_BPM,
      bass: mode === 'bass' ? 'only' : options.noBass ? 'none' : 'normal',
      bassVolume: settings.bassVolume,
      reference: keyVisible ? voice(tonic) : null,
    })
    if (!heard) {
      counters.current.startedAt = performance.now()
      setHeard(true)
    } else if (results === null) {
      // "Só o baixo" conta como dica; as outras repetições, como repetição.
      if (mode === 'bass') counters.current.hints += 1
      else counters.current.replays += 1
    }
    playback.play(plan, settings.timbre)
  }

  const finish = (finalAnswers: Array<string | null>) => {
    if (results) return
    const graded = gradeDegreesExercise(exercise, finalAnswers)
    const { replays, hints, startedAt } = counters.current
    recordAttempts(
      newAttempts(
        degreesAttempts(exercise, graded, {
          sessionId,
          level,
          responseMs: heard ? Math.round(performance.now() - startedAt) : 0,
          replays,
          hints,
        }),
      ),
    )
    setAnswers(finalAnswers)
    setResults(graded)
  }

  const fill = (value: string | null, advance: boolean) => {
    const next = answers.map((answer, index) => (index === selected ? value : answer))
    setAnswers(next)
    if (!advance) return
    const after = next.findIndex((answer, index) => answer === null && index > selected)
    const firstEmpty = after >= 0 ? after : next.findIndex((answer) => answer === null)
    if (firstEmpty >= 0) setSelected(firstEmpty)
  }

  const choose = (value: string) => {
    if (!heard || results) return
    if (isCliche) finish([value])
    else fill(value, true)
  }

  // Atalhos de teclado: espaço toca e para; números marcam; Enter confere e segue.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === ' ') {
        event.preventDefault()
        if (playback.playing) playback.stop()
        else play('normal')
        return
      }
      if (results) {
        if (event.key === 'Enter') {
          event.preventDefault()
          onNext(results)
        }
        return
      }
      if (!heard) return

      if (event.key === 'Enter') {
        if (!isCliche && answers.every((answer) => answer !== null)) {
          event.preventDefault()
          finish(answers)
        }
      } else if (event.key === 'ArrowRight') {
        setSelected((index) => Math.min(slotCount - 1, index + 1))
      } else if (event.key === 'ArrowLeft') {
        setSelected((index) => Math.max(0, index - 1))
      } else if (event.key === 'Backspace') {
        fill(null, false)
      } else if (/^[1-9]$/.test(event.key)) {
        const number = Number(event.key)
        if (exercise.variant === 'degree') {
          // O número é o grau; apertar de novo alterna entre os acordes desse grau.
          const candidates = optionsAtDegree(exercise.options, number)
          if (candidates.length === 0) return
          const current = answers[selected]
          const index = current ? candidates.indexOf(current) : -1
          fill(candidates[(index + 1) % candidates.length], false)
        } else if (exercise.options[number - 1]) {
          choose(exercise.options[number - 1])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const feedback = results ? degreesFeedback(exercise, results) : null

  return (
    <div className="exercise">
      <ExerciseHeader title={title}>{progress}</ExerciseHeader>

      <div className="key-banner">
        <div>
          <span className="field-label">Tom</span>
          <div className="key-banner__name">{keyVisible ? keyNamePt(exercise.key) : 'Oculto'}</div>
        </div>
        {keyVisible && (
          <span className={`reference${playback.chordIndex === -1 ? ' reference--playing' : ''}`}>
            Referência: {tonic}
          </span>
        )}
      </div>

      <div className="slots">
        {exercise.degrees.map((_, index) => {
          const playing = playback.chordIndex === index
          if (isCliche) {
            return (
              <div key={index} className={`slot slot--filled${playing ? ' slot--playing' : ''}`}>
                <span className="slot__index">{index + 1}</span>
                {results ? exercise.degrees[index] : '♪'}
              </div>
            )
          }
          const result = results?.[index]
          const state = result
            ? result.correct
              ? ' slot--right'
              : ' slot--wrong'
            : `${answers[index] ? ' slot--filled' : ''}${index === selected && heard ? ' slot--selected' : ''}`
          return (
            <button
              key={index}
              type="button"
              className={`slot${state}${playing ? ' slot--playing' : ''}`}
              disabled={!heard || results !== null}
              aria-label={`Acorde ${index + 1}: ${answers[index] ?? 'sem resposta'}`}
              onClick={() => setSelected(index)}
            >
              <span className="slot__index">{index + 1}</span>
              {result ? result.expected : (answers[index] ?? '?')}
              {result && !result.correct && <span className="slot__struck">{result.answered ?? '—'}</span>}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        className="btn btn--primary btn--large btn--block"
        onClick={() => (playback.playing ? playback.stop() : play('normal'))}
      >
        {playback.playing ? <StopIcon /> : <PlayIcon />}
        {playback.playing ? 'Parar' : heard ? 'Ouvir de novo' : 'Tocar'}
      </button>

      <div className="aux-row">
        <button type="button" className="btn" disabled={!heard} onClick={() => play('slow')}>
          Mais devagar
        </button>
        <button type="button" className="btn" disabled={!heard} onClick={() => play('bass')}>
          Só o baixo
        </button>
        <button type="button" className="btn" disabled={!heard || results !== null} onClick={() => finish(answers)}>
          Revelar
        </button>
      </div>

      {!results && !heard && <p className="notice">Toque em “Tocar” para ouvir. As respostas liberam em seguida.</p>}

      {!results && exercise.variant === 'degree' && (
        <div className="palette">
          {exercise.options.map((option) => (
            <button key={option} type="button" className="palette__btn" disabled={!heard} onClick={() => choose(option)}>
              {option}
            </button>
          ))}
        </div>
      )}

      {!results && exercise.variant === 'function' && (
        <div className="palette palette--functions">
          {(exercise.options as HarmonicFunction[]).map((option) => (
            <button
              key={option}
              type="button"
              className={`palette__btn palette__btn--fn fn--${option}`}
              disabled={!heard}
              onClick={() => choose(option)}
            >
              {option}
              <small>{FUNCTION_NAMES[option]}</small>
            </button>
          ))}
        </div>
      )}

      {!results && isCliche && (
        <div className="palette palette--cliches">
          {exercise.options.map((option) => (
            <button key={option} type="button" className="palette__btn" disabled={!heard} onClick={() => choose(option)}>
              {option}
            </button>
          ))}
        </div>
      )}

      {!results && !isCliche && (
        <button
          type="button"
          className="btn btn--primary btn--large btn--block"
          disabled={answers.some((answer) => answer === null)}
          onClick={() => finish(answers)}
        >
          Conferir
        </button>
      )}

      {results && (
        <>
          <p className="feedback">{feedback}</p>
          <div className="answers">
            {exercise.degrees.map((degree, index) => {
              const chord = degreeToChord(exercise.key, degree)
              const position = chordPositions(chord, settings.tuning)[0]
              return (
                <div key={index} className="answer">
                  <span>{degree}</span>
                  <span className="answer__name">{chord}</span>
                  {position && <ChordDiagram position={position} name={chord} width={66} />}
                </div>
              )
            })}
          </div>
          <button type="button" className="btn btn--primary btn--large btn--block" onClick={() => onNext(results)}>
            {nextLabel}
          </button>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// A sessão: abertura, cinco sequências, resumo
// ---------------------------------------------------------------------------

/** M-B, Treino de graus: som sintetizado, quatro acordes por sequência. */
interface DegreesScreenProps {
  /** Presente quando a tela roda como parte do Treino do dia. */
  daily?: DailyPart
}

export function DegreesScreen({ daily }: DegreesScreenProps) {
  const settings = useSettings()
  const storage = useStorageStatus()
  const attempts = useAttempts()
  const level = settings.level.degrees

  const [options, setOptions] = useState<SessionOptions>({ variant: 'degree', hiddenKey: false, noBass: false })

  // O que foi mais errado nas últimas respostas aparece mais (SPEC 10.2).
  const nextExercise = () =>
    createDegreesExercise(options.variant, level, settings.preferredKeys, Math.random, samplingWeights(attempts, 'degrees'))

  // No Treino do dia a tela já nasce na primeira sequência, sem a abertura.
  const [phase, setPhase] = useState<'intro' | 'exercise' | 'summary'>(daily ? 'exercise' : 'intro')
  const [exercise, setExercise] = useState<DegreesExercise | null>(() => (daily ? nextExercise() : null))
  const [finished, setFinished] = useState<FinishedSequence[]>([])
  const [sessionId, setSessionId] = useState(daily?.sessionId ?? '')
  const [remaining, setRemaining] = useState(daily?.budgetMs ?? 0)
  const startedAt = useRef(0)

  useWakeLock(phase === 'exercise')

  const start = () => {
    setSessionId(crypto.randomUUID())
    setFinished([])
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

  const onNext = (results: SlotResult[]) => {
    if (!exercise) return
    const list = [...finished, { exercise, results }]
    setFinished(list)
    if (daily) {
      // O tempo acabou: a parte termina na sequência em que o usuário estava.
      if (performance.now() - startedAt.current >= daily.budgetMs) {
        const slots = list.flatMap((item) => item.results)
        daily.onDone({ right: slots.filter((slot) => slot.correct).length, total: slots.length })
      } else {
        setExercise(nextExercise())
      }
    } else if (list.length >= SEQUENCES_PER_SESSION) {
      setPhase('summary')
    } else {
      setExercise(nextExercise())
    }
  }

  if (phase === 'exercise' && exercise) {
    const variantLabel = VARIANTS.find((variant) => variant.id === exercise.variant)!.label
    const number = finished.length + 1
    return (
      <Sequence
        key={finished.length}
        exercise={exercise}
        title={daily ? `${daily.label} · Treino de graus` : variantLabel}
        progress={
          daily ? (
            <span aria-label="Tempo restante da parte">{formatClock(remaining)}</span>
          ) : (
            <span className="dots" role="img" aria-label={`Sequência ${number} de ${SEQUENCES_PER_SESSION}`}>
              {Array.from({ length: SEQUENCES_PER_SESSION }, (_, index) => (
                <span key={index} data-done={index < number} />
              ))}
            </span>
          )
        }
        nextLabel={
          daily
            ? remaining <= 0
              ? 'Concluir esta parte'
              : 'Continuar'
            : number === SEQUENCES_PER_SESSION
              ? 'Ver resumo'
              : 'Próxima sequência'
        }
        level={level}
        options={options}
        settings={settings}
        sessionId={sessionId}
        onNext={onNext}
      />
    )
  }

  if (daily) return null

  if (phase === 'summary') {
    const slots = finished.flatMap((item) => item.results)
    const right = slots.filter((slot) => slot.correct).length
    const perfect = finished.filter((item) => item.results.every((slot) => slot.correct)).length
    return (
      <div className="exercise">
        <ExerciseHeader title="Fim da sessão" />
        <div className="stats">
          <div className="stat">
            <span className="stat__value">
              {right}/{slots.length}
            </span>
            <span className="stat__label">acertos</span>
          </div>
          <div className="stat">
            <span className="stat__value">{slots.length ? Math.round((100 * right) / slots.length) : 0}%</span>
            <span className="stat__label">de acerto</span>
          </div>
          <div className="stat">
            <span className="stat__value">
              {perfect}/{finished.length}
            </span>
            <span className="stat__label">sem erro</span>
          </div>
        </div>

        <div className="card">
          <h2 className="card__title">Sequências</h2>
          <ul className="mistakes">
            {finished.map((item, index) => (
              <li key={index}>
                <span>
                  <strong>{keyName(item.exercise.key)}</strong> · {item.exercise.degrees.join('–')}
                </span>
                <span className="muted small">
                  {item.results.filter((slot) => slot.correct).length} de {item.results.length}
                  {item.results.some((slot) => !slot.correct) &&
                    ` · você marcou ${item.results.map((slot) => slot.answered ?? '—').join('–')}`}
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

  const setLevel = (next: Level) => updateSettings({ level: { ...settings.level, degrees: next } })
  const variant = VARIANTS.find((item) => item.id === options.variant)!

  return (
    <div className="exercise">
      <ExerciseHeader title="Treino de graus" />
      <p className="exercise__lede">
        O app toca quatro acordes, com baixo e cavaquinho. Ouça quantas vezes quiser e marque o que ouviu. Cada sessão
        tem {SEQUENCES_PER_SESSION} sequências.
      </p>

      <div className="card">
        <span className="field-label">Nível</span>
        <LevelPicker name="degrees-level" value={level} onChange={setLevel} />
        <LevelAdvice module="degrees" level={level} onAdvance={setLevel} />
      </div>

      <div className="card">
        <span className="field-label">Exercício</span>
        <div className="segmented" role="radiogroup" aria-label="Exercício">
          {VARIANTS.map((item) => (
            <label key={item.id} className="segmented__option">
              <input
                type="radio"
                name="degrees-variant"
                checked={options.variant === item.id}
                onChange={() => setOptions({ ...options, variant: item.id })}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
        <p className="muted small">{variant.hint}</p>
      </div>

      <div className="card settings">
        <Toggle
          label="Tom oculto"
          hint="Sem anunciar o tom nem tocar o acorde de referência."
          checked={options.hiddenKey}
          onChange={(hiddenKey) => setOptions({ ...options, hiddenKey })}
        />
        <Toggle
          label="Sem baixo"
          hint="Só o cavaquinho. Mais difícil."
          checked={options.noBass}
          onChange={(noBass) => setOptions({ ...options, noBass })}
        />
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
