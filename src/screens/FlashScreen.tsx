import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckIcon, CloseIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { ChordDiagram } from '../components/ChordDiagram.tsx'
import { ExerciseHeader, LevelAdvice, LevelPicker } from '../components/ExerciseParts.tsx'
import { newAttempt, recordAttempts, updateSettings, useAttempts, useSettings, useStorageStatus } from '../data/store.ts'
import { chordPositions, keyName, keyNamePt, type Level } from '../theory/index.ts'
import { formatClock, type DailyPart } from '../training/daily.ts'
import { degreeErrorKind } from '../training/feedback.ts'
import { generateFlashQuestion, type FlashQuestion } from '../training/flash.ts'
import { eligibleKeys } from '../training/sequences.ts'
import { samplingWeights } from '../training/weights.ts'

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

interface FlashScreenProps {
  /** Presente quando a tela roda como parte do Treino do dia. */
  daily?: DailyPart
}

/** M-A, Campo harmônico relâmpago: rodadas de 60 segundos, sem áudio. */
export function FlashScreen({ daily }: FlashScreenProps) {
  // No Treino do dia a rodada dura o tempo reservado para a parte.
  const roundMs = daily?.budgetMs ?? ROUND_MS
  const settings = useSettings()
  const storage = useStorageStatus()
  const attempts = useAttempts()
  const level = settings.level.flash

  // No Treino do dia a tela já nasce com a primeira pergunta, sem a abertura.
  const [phase, setPhase] = useState<Phase>(daily ? 'question' : 'intro')
  const [question, setQuestion] = useState<FlashQuestion | null>(() =>
    daily
      ? generateFlashQuestion(level, settings.preferredKeys, Math.random, undefined, samplingWeights(attempts, 'flash'))
      : null,
  )
  const [chosen, setChosen] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(roundMs)
  const [answers, setAnswers] = useState<Answer[]>([])

  // Dados de tempo ficam em refs: mudam a cada quadro e não devem redesenhar a tela.
  const sessionId = useRef(daily?.sessionId ?? '')
  const remainingAtQuestion = useRef(roundMs)
  const questionShownAt = useRef(0)
  const pauseTimer = useRef(0)
  const score = useRef({ right: 0, total: 0 })

  // Marca o instante em que a primeira pergunta apareceu (só importa no Treino do dia).
  useEffect(() => {
    questionShownAt.current = performance.now()
  }, [])

  /** Fim da rodada: no Treino do dia devolve o placar; fora dele, mostra o resumo. */
  const finish = useCallback(() => {
    if (daily) daily.onDone(score.current)
    else setPhase('summary')
  }, [daily])

  useWakeLock(phase === 'question' || phase === 'reveal')

  const showQuestion = useCallback(
    (previous?: FlashQuestion) => {
      // O que foi mais errado nas últimas respostas aparece mais (SPEC 10.2).
      const weights = samplingWeights(attempts, 'flash')
      setQuestion(generateFlashQuestion(level, settings.preferredKeys, Math.random, previous, weights))
      setChosen(null)
      questionShownAt.current = performance.now()
      setPhase('question')
    },
    [level, settings.preferredKeys, attempts],
  )

  const start = useCallback(() => {
    sessionId.current = crypto.randomUUID()
    remainingAtQuestion.current = roundMs
    score.current = { right: 0, total: 0 }
    setRemaining(roundMs)
    setAnswers([])
    showQuestion()
  }, [showQuestion, roundMs])

  const advance = useCallback(() => {
    window.clearTimeout(pauseTimer.current)
    if (remainingAtQuestion.current <= 0) finish()
    else showQuestion(question ?? undefined)
  }, [question, showQuestion, finish])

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
      score.current = { right: score.current.right + (correct ? 1 : 0), total: score.current.total + 1 }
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
        finish()
      }
    }, 100)
    return () => window.clearInterval(interval)
  }, [phase, finish])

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
          <LevelAdvice module="flash" level={level} onAdvance={setLevel} />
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
      <ExerciseHeader title={daily ? `${daily.label} · Relâmpago` : `Nível ${level}`}>
        <span className="score" aria-label={`${right} acertos`}>
          <CheckIcon size={18} /> {right}
        </span>
        <span className="score muted" aria-label={`${wrong} erros`}>
          <CloseIcon size={18} /> {wrong}
        </span>
        <span aria-label="Tempo restante">{formatClock(remaining)}</span>
      </ExerciseHeader>

      <div className="timer" aria-hidden="true">
        <div className="timer__fill" style={{ width: `${(100 * remaining) / roundMs}%` }} />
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
