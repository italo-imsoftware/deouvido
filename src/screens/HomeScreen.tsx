import { useMemo } from 'react'
import { routeHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { useOnline } from '../app/useOnline.ts'
import { HarmonicFieldCard } from '../components/HarmonicFieldCard.tsx'
import { StatTile } from '../components/StatTile.tsx'
import { useAttempts, useSongs } from '../data/store.ts'
import { practicedToday, streak, weekComparison } from '../stats/stats.ts'
import { DAILY_MINUTES, DAILY_PLAN, isDailyCompletion } from '../training/daily.ts'
import { dailySongPlan } from '../training/songKey.ts'

function days(count: number): string {
  return count === 1 ? '1 dia' : `${count} dias seguidos`
}

export function HomeScreen() {
  const attempts = useAttempts()
  const songs = useSongs()
  const online = useOnline()
  const now = useNow()
  const summary = useMemo(
    () => ({
      dailyDone: practicedToday(attempts, now, isDailyCompletion),
      practiced: practicedToday(attempts, now),
      streak: streak(attempts, now),
      week: weekComparison(attempts, now).current,
    }),
    [attempts, now],
  )
  const { week } = summary

  return (
    <div className="screen">
      <header className="screen__head">
        <div className="brand">
          <img className="brand__mark" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="44" height="44" />
          <h1 className="brand__name">De Ouvido</h1>
        </div>
        <p className="screen__lede">Ache o tom. Conduza o resto pelo campo harmônico.</p>
      </header>

      <div className="grid">
        <section className="card today" aria-labelledby="today-title">
          <div className="card__head">
            <h2 className="card__title" id="today-title">
              Treino do dia
            </h2>
            <span className="tag">{summary.dailyDone ? 'Feito hoje' : `${DAILY_MINUTES} min`}</span>
          </div>
          <ol className="today__plan">
            {DAILY_PLAN.map((step) => (
              <li key={step.module} className="today__step">
                <span className="today__minutes">{step.minutes} min</span>
                {step.module === 'key' ? dailySongPlan(songs, online, now).title : step.title}
              </li>
            ))}
          </ol>
          <a className="btn btn--primary btn--large btn--block" href={routeHref('treinar', 'dia')}>
            {summary.dailyDone ? 'Fazer de novo' : 'Começar'}
          </a>
          <p className="muted small">
            {summary.streak === 0 ? (
              'Treine hoje para começar uma sequência de dias.'
            ) : (
              <>
                Sequência: <strong>{days(summary.streak)}</strong>.
                {!summary.practiced && ' Treine hoje para ela não parar.'}
              </>
            )}
          </p>
        </section>

        <section className="card" aria-labelledby="home-week-title">
          <div className="card__head">
            <h2 className="card__title" id="home-week-title">
              Esta semana
            </h2>
            <a className="link-btn" href={routeHref('evolucao')}>
              Ver evolução
            </a>
          </div>
          {week.total === 0 ? (
            <p className="card__text">Nenhum treino nesta semana ainda.</p>
          ) : (
            <div className="stats">
              <StatTile label={week.days === 1 ? 'dia de treino' : 'dias de treino'} value={String(week.days)} />
              <StatTile label="minutos" value={String(Math.round(week.minutes))} />
              <StatTile label="de acerto" value={`${Math.round(week.accuracy * 100)}%`} />
            </div>
          )}

          <div className="shortcuts">
            <span className="field-label">Atalhos</span>
            <div className="btn-row">
              <a className="btn" href={routeHref('treinar', 'relampago')}>
                Relâmpago
              </a>
              <a className="btn" href={routeHref('treinar', 'tom')}>
                Qual é o tom?
              </a>
              <a className="btn" href={routeHref('treinar', 'graus')}>
                Treino de graus
              </a>
              <a className="btn" href={routeHref('treinar', 'trecho')}>
                Tirar o trecho
              </a>
            </div>
          </div>
        </section>

        <HarmonicFieldCard />
      </div>
    </div>
  )
}
