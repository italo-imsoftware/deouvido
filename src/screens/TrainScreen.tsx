import { formatWhen } from '../app/format.ts'
import { routeHref, type ExerciseId } from '../app/routes.ts'
import { lastSessionOf, summarizeSessions } from '../data/sessions.ts'
import { useAttempts, useSettings } from '../data/store.ts'
import type { ModuleId } from '../data/types.ts'
import { DEFAULT_ADVANCE_RULE, levelProgress } from '../stats/advance.ts'

interface ModuleInfo {
  code: string
  title: string
  text: string
  pillars: string[]
  /** Marco em que o módulo chega, enquanto não está disponível. */
  milestone?: string
  /** Disponível: rota do exercício e módulo nas tentativas. */
  exercise?: ExerciseId
  module?: ModuleId
}

/** Os cinco módulos de treino (SPEC, seção 7). */
const MODULES: ModuleInfo[] = [
  {
    code: 'M-A',
    title: 'Campo harmônico relâmpago',
    text: 'Rodadas de 60 segundos, sem áudio. Achado o tom, a mão já sabe os acordes.',
    pillars: ['Pensar em graus'],
    exercise: 'relampago',
    module: 'flash',
  },
  {
    code: 'M-B',
    title: 'Treino de graus',
    text: 'O app toca quatro acordes com baixo e você marca o grau de cada um.',
    pillars: ['Pensar em graus', 'Ouvir o baixo', 'Sentir a função', 'Clichês'],
    exercise: 'graus',
    module: 'degrees',
  },
  {
    code: 'M-C',
    title: 'Qual é o tom?',
    text: 'Ouça um trecho de uma música sua, ou uma cadência do app, procure a casa no instrumento e responda: a nota e se é maior ou menor.',
    pillars: ['Achar a casa'],
    exercise: 'tom',
    module: 'key',
  },
  {
    code: 'M-D',
    title: 'Tirar o trecho',
    text: 'Ouça uma parte de uma música sua e marque os acordes, um a um. Música sem cifra no app: tire primeiro e confira depois.',
    pillars: ['Pensar em graus', 'Ouvir o baixo', 'Sentir a função', 'Clichês'],
    exercise: 'trecho',
    module: 'sequence',
  },
  {
    code: 'M-E',
    title: 'Próximo acorde',
    text: 'A música pausa antes de cada troca e pergunta: qual vem agora?',
    pillars: ['Sentir a função', 'Clichês'],
    milestone: 'M5',
  },
]

export function TrainScreen() {
  const settings = useSettings()
  const attempts = useAttempts()
  const sessions = summarizeSessions(attempts)
  const rule = { ...DEFAULT_ADVANCE_RULE, minAccuracy: settings.advanceAccuracy }

  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Treinar</h1>
        <p className="screen__lede">Exercícios curtos, para fazer com o cavaquinho na mão.</p>
      </header>

      <div className="grid">
        {MODULES.map((module) => {
          const body = (
            <>
              <div className="card__head">
                <span className="module__code">{module.code}</span>
                {module.milestone ? (
                  <span className="tag tag--outline">Chega no {module.milestone}</span>
                ) : (
                  <span className="tag">Nível {settings.level[module.module!]}</span>
                )}
              </div>
              <h2 className="card__title">{module.title}</h2>
              <p className="card__text">{module.text}</p>
              <div className="tags">
                {module.pillars.map((pillar) => (
                  <span key={pillar} className="tag">
                    {pillar}
                  </span>
                ))}
              </div>
            </>
          )

          if (!module.exercise || !module.module) {
            return (
              <article key={module.code} className="card module module--soon">
                {body}
              </article>
            )
          }

          const last = lastSessionOf(sessions, module.module)
          const level = settings.level[module.module]
          const ready = levelProgress(attempts, module.module, level, rule).ready
          return (
            <a key={module.code} className="card module module--open" href={routeHref('treinar', module.exercise)}>
              {body}
              <p className="module__last">
                {last
                  ? `Última sessão: ${formatWhen(last.endedAt)} · ${last.correct} de ${last.total}`
                  : 'Nenhuma sessão ainda'}
              </p>
              {ready && (
                <p className="module__last">
                  <strong>Pronto para o nível {level + 1}.</strong> A troca fica na abertura do treino.
                </p>
              )}
              <span className="btn btn--primary btn--block">Abrir</span>
            </a>
          )
        })}
      </div>
    </div>
  )
}
