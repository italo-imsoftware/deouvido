import { useMemo, useState } from 'react'
import { routeHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { useOnline } from '../app/useOnline.ts'
import { ExerciseHeader } from '../components/ExerciseParts.tsx'
import { useSongs } from '../data/store.ts'
import { DAILY_MINUTES, DAILY_PLAN, dailySessionId, type DailyPart, type PartScore } from '../training/daily.ts'
import { keySongs } from '../training/songKey.ts'
import { DegreesScreen } from './DegreesScreen.tsx'
import { FlashScreen } from './FlashScreen.tsx'
import { KeyScreen } from './KeyScreen.tsx'

/** Texto da terceira parte quando ela é de música real. */
const SONG_KEY_TEXT = 'O app toca trechos das suas músicas e você acha a casa: a nota e se é maior ou menor.'

/**
 * Treino do dia: sessão guiada de 10 minutos. Entre uma parte e outra a tela
 * mostra o roteiro e espera um toque, que também serve para o som da parte
 * seguinte poder começar.
 */
export function DailyScreen() {
  const songs = useSongs()
  const now = useNow()
  const online = useOnline()
  // A última parte é de música real quando há música com tom cadastrado e rede (SPEC, seção 7).
  const realMusic = online && keySongs(songs, now).length > 0
  const [dailyId] = useState(() => crypto.randomUUID())
  const [step, setStep] = useState(0)
  const [running, setRunning] = useState(false)
  const [scores, setScores] = useState<PartScore[]>([])

  const current = step < DAILY_PLAN.length ? DAILY_PLAN[step] : null

  const part = useMemo<DailyPart | null>(() => {
    if (!current) return null
    return {
      sessionId: dailySessionId(dailyId, current.module),
      budgetMs: current.minutes * 60_000,
      label: `Parte ${step + 1} de ${DAILY_PLAN.length}`,
      // Vale uma vez por parte: um segundo aviso da mesma parte não pula a seguinte.
      onDone: (score) => {
        setScores((list) => (list.length === step ? [...list, score] : list))
        setStep((index) => (index === step ? index + 1 : index))
        setRunning(false)
      },
    }
  }, [current, dailyId, step])

  if (running && part && current) {
    if (current.module === 'flash') return <FlashScreen key={step} daily={part} />
    if (current.module === 'degrees') return <DegreesScreen key={step} daily={part} />
    return <KeyScreen key={step} daily={part} />
  }

  const right = scores.reduce((total, score) => total + score.right, 0)
  const total = scores.reduce((sum, score) => sum + score.total, 0)

  return (
    <div className="exercise">
      <ExerciseHeader title="Treino do dia" />

      <p className="exercise__lede">
        {!current
          ? total > 0
            ? `Treino do dia concluído. Acertos: ${right} de ${total}.`
            : 'Treino do dia concluído.'
          : step === 0
            ? `São ${DAILY_MINUTES} minutos em três partes. O app avisa quando cada parte termina.`
            : `Parte ${step} concluída. A seguir: ${current.title}`}
      </p>

      <ol className="steps">
        {DAILY_PLAN.map((item, index) => (
          <li key={item.module} data-state={index < step ? 'done' : index === step ? 'current' : 'todo'}>
            <span className="steps__time">{item.minutes} min</span>
            <span className="steps__title">{item.title}</span>
            <span className="muted small">
              {index < step && scores[index]
                ? `Acertos: ${scores[index].right} de ${scores[index].total}`
                : item.module === 'key' && realMusic
                  ? SONG_KEY_TEXT
                  : item.text}
            </span>
          </li>
        ))}
      </ol>

      {current ? (
        <button type="button" className="btn btn--primary btn--large btn--block" onClick={() => setRunning(true)}>
          {step === 0 ? 'Começar' : 'Continuar'}
        </button>
      ) : (
        <a className="btn btn--primary btn--large btn--block" href={routeHref('inicio')}>
          Voltar ao início
        </a>
      )}
    </div>
  )
}
