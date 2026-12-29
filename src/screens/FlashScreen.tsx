import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckIcon, CloseIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { ChordDiagram } from '../components/ChordDiagram.tsx'
import { ExerciseHeader, LevelPicker } from '../components/ExerciseParts.tsx'
import { newAttempt, recordAttempts, updateSettings, useSettings, useStorageStatus } from '../data/store.ts'
import { chordPositions, keyName, keyNamePt, type Level } from '../theory/index.ts'
import { degreeErrorKind } from '../training/feedback.ts'
import { generateFlashQuestion, type FlashQuestion } from '../training/flash.ts'
import { eligibleKeys } from '../training/sequences.ts'

/** Duração da rodada. O relógio só corre enquanto há uma pergunta esperando resposta. */
const ROUND_MS = 60_000
/** Tempo em que a resposta certa fica na tela antes da próxima pergunta. */
const CORRECT_PAUSE_MS = 900

type Phase = 'intro' | 'question' | 'reveal' | 'summary'

interface Answer {
  question: FlashQuestion
  /** Rótulo da alternativa tocada. */
  chosen: string
  correct: boolean
}

function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** M-A, Campo harmônico relâmpago: rodadas de 60 segundos, sem áudio. */
export function FlashScreen() {
  const settings = useSettings()
  const storage = useStorageStatus()
  const level = settings.level.flash

  const [phase, setPhase] = useState<Phase>('intro')
  const [question, setQuestion] = useState<FlashQuestion | null>(null)
  const [chosen, setChosen] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(ROUND_MS)
  const [answers, setAnswers] = useState<Answer[]>([])

  // Dados de tempo ficam em refs: mudam a cada quadro e não devem redesenhar a tela.
  const sessionId = useRef('')
  const remainingAtQuestion = useRef(ROUND_MS)
  const questionShownAt = useRef(0)
  const pauseTimer = useRef(0)

  useWakeLock(phase === 'question' || phase === 'reveal')

  const showQuestion = useCallback(
    (previous?: FlashQuestion) => {
      setQuestion(generateFlashQuestion(level, settings.preferredKeys, Math.random, previous))
      setChosen(null)
      questionShownAt.current = performance.now()
      setPhase('question')
    },
    [level, settings.preferredKeys],
  )

  const start = useCallback(() => {
    sessionId.current = crypto.randomUUID()
    remainingAtQuestion.current = ROUND_MS
    setRemaining(ROUND_MS)
    setAnswers([])
    showQuestion()
  }, [showQuestion])

  const advance = useCallback(() => {
    window.clearTimeout(pauseTimer.current)
    if (remainingAtQuestion.current <= 0) setPhase('summary')
    else showQuestion(question ?? undefined)
  }, [question, showQuestion])

  const answer = useCallback(
    (index: number) => {
      if (phase !== 'question' || !question || !question.options[index]) return
      const elapsed = performance.now() - questionShownAt.current
      remainingAtQuestion.current = Math.max(0, remainingAtQuestion.current - elapsed)
      setRemaining(remainingAtQuestion.current)

      const option = question.options[index]
      const correct = option.degree === question.expected
      recordAttempts([
        newAttempt({
          sessionId: sessionId.current,
          module: 'flash',
          source: 'synth',
          key: question.key,
          level,
          expected: question.expected,
          answered: option.degree,
          correct,
          errorKind: correct ? undefined : degreeErrorKind(question.key.mode, question.expected, option.degree),
          responseMs: Math.round(elapsed),
          replays: 0,
          hints: 0,
          kind: question.kind,
        }),
      ])
      setAnswers((list) => [...list, { question, chosen: option.label, correct }])
      setChosen(index)
      setPhase('reveal')
    },
    [phase, question, level],
  )

  // Depois de um acerto, a próxima pergunta vem sozinha; depois de um erro, espera o toque.
  useEffect(() => {
    if (phase !== 'reveal' || chosen === null || !question) return
    if (question.options[chosen].degree !== question.expected) return
    pauseTimer.current = window.setTimeout(advance, CORRECT_PAUSE_MS)
    return () => window.clearTimeout(pauseTimer.current)
  }, [phase, chosen, question, advance])

  // Relógio da rodada.
  useEffect(() => {
    if (phase !== 'question') return
    const interval = window.setInterval(() => {
      const left = remainingAtQuestion.current - (performance.now() - questionShownAt.current)
      setRemaining(Math.max(0, left))
      if (left <= 0) {
        remainingAtQuestion.current = 0
        setPhase('summary')
      }
    }, 100)
    return () => window.clearInterval(interval)
  }, [phase])

  // Atalhos de teclado: 1 a 4 respondem; Enter ou espaço seguem adiante.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (phase === 'question' && /^[1-4]$/.test(event.key)) {
        event.preventDefault()
        answer(Number(event.key) - 1)
      } else if (phase === 'reveal' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        advance()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, answer, advance])

  const setLevel = (next: Level) => updateSettings({ level: { ...settings.level, flash: next } })
  const right = answers.filter((item) => item.correct).length
  const wrong = answers.length - right

  if (phase === 'intro') {
    return (
      <div className="exercise">
        <ExerciseHeader title="Campo harmônico relâmpago" />
        <p className="exercise__lede">
          Rodada de 60 segundos, sem áudio. O app diz o tom e pergunta o acorde ou o grau; você responde com um toque.
          O relógio só corre enquanto a pergunta está na tela.
        </p>
        <div className="card">
          <span className="field-label">Nível</span>
          <LevelPicker name="flash-level" value={level} onChange={setLevel} />
          <p className="muted small">
            Tons desta rodada: <strong>{eligibleKeys(level, settings.preferredKeys).map(keyName).join(' · ')}</strong>
          </p>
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

  if (phase === 'summary') {
    const mistakes = answers.filter((item) => !item.correct)
    return (
      <div className="exercise">
        <ExerciseHeader title="Fim da rodada" />
        <div className="stats">
          <div className="stat">
            <span className="stat__value">{right}</span>
            <span className="stat__label">acertos por minuto</span>
          </div>
          <div className="stat">
            <span className="stat__value">{wrong}</span>
            <span className="stat__label">{wrong === 1 ? 'erro' : 'erros'}</span>
          </div>
          <div className="stat">
            <span className="stat__value">{answers.length ? Math.round((100 * right) / answers.length) : 0}%</span>
            <span className="stat__label">de acerto</span>
          </div>
        </div>

        {mistakes.length > 0 && (
          <div className="card">
            <h2 className="card__title">Para rever</h2>
            <ul className="mistakes">
              {mistakes.map((item, index) => (
                <li key={index}>
                  <span>{item.question.prompt}</span>
                  <span className="muted small">
                    Certo:{' '}
                    <strong>
                      {item.question.chord} ({item.question.expected})
                    </strong>{' '}
                    · você marcou {item.chosen}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {answers.length === 0 && <p className="notice">Nenhuma resposta nesta rodada.</p>}

        <div className="btn-row">
          <a className="btn" href={routeHref('treinar')}>
            Voltar
          </a>
          <button type="button" className="btn btn--primary" onClick={start}>
            Outra rodada
          </button>
        </div>
      </div>
    )
  }

  if (!question) return null
  const revealed = phase === 'reveal'
  const answeredRight = revealed && chosen !== null && question.options[chosen].degree === question.expected
  const position = chordPositions(question.chord, settings.tuning)[0]

  return (
    <div className="exercise exercise--fill">
      <ExerciseHeader title={`Nível ${level}`}>
        <span className="score" aria-label={`${right} acertos`}>
          <CheckIcon size={18} /> {right}
        </span>
        <span className="score muted" aria-label={`${wrong} erros`}>
          <CloseIcon size={18} /> {wrong}
        </span>
        <span aria-label="Tempo restante">{formatClock(remaining)}</span>
      </ExerciseHeader>

      <div className="timer" aria-hidden="true">
        <div className="timer__fill" style={{ width: `${(100 * remaining) / ROUND_MS}%` }} />
      </div>

      <p className="question" aria-live="polite">
        {question.prompt}
      </p>

      {/* A resposta aparece no meio; as alternativas ficam paradas embaixo, ao alcance do polegar. */}
      <div className="exercise__middle">
        {revealed && (
          <div className="reveal">
            {position && <ChordDiagram position={position} name={question.chord} />}
            <div className="reveal__text">
              <span className="reveal__verdict">{answeredRight ? 'Certo' : 'Não foi dessa vez'}</span>
              <span className="reveal__chord">{question.chord}</span>
              <span className="muted">
                {question.expected} de {keyNamePt(question.key)}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="options">
        {question.options.map((option, index) => {
          const isRight = option.degree === question.expected
          const state = !revealed ? '' : isRight ? ' option--right' : index === chosen ? ' option--wrong' : ' option--dim'
          return (
            <button
              key={option.label}
              type="button"
              className={`option${state}`}
              disabled={revealed}
              onClick={() => answer(index)}
            >
              <span className="option__key" aria-hidden="true">
                {index + 1}
              </span>
              {option.label}
            </button>
          )
        })}
      </div>

      <div className="exercise__foot">
        {revealed && !answeredRight && (
          <button type="button" className="btn btn--primary btn--large btn--block" onClick={advance}>
            Próxima
          </button>
        )}
      </div>
    </div>
  )
}
