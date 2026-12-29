import { routeHref } from '../app/routes.ts'
import { HarmonicFieldCard } from '../components/HarmonicFieldCard.tsx'

/** Roteiro do Treino do dia (SPEC, seção 7). */
const TODAY_PLAN = [
  { minutes: 2, label: 'Campo harmônico' },
  { minutes: 4, label: 'Treino de graus' },
  { minutes: 4, label: 'Música real' },
]

export function HomeScreen() {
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
            <span className="tag">10 min</span>
          </div>
          <ol className="today__plan">
            {TODAY_PLAN.map((step) => (
              <li key={step.label} className="today__step">
                <span className="today__minutes">{step.minutes} min</span>
                {step.label}
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn--primary btn--large btn--block" disabled>
            Começar
          </button>
          <p className="muted small">Ainda não disponível: o treino guiado chega no marco M2.</p>

          <div className="shortcuts">
            <span className="field-label">Por enquanto, treine por aqui</span>
            <div className="btn-row">
              <a className="btn" href={routeHref('treinar', 'relampago')}>
                Relâmpago
              </a>
              <a className="btn" href={routeHref('treinar', 'graus')}>
                Treino de graus
              </a>
            </div>
          </div>
        </section>

        <HarmonicFieldCard />
      </div>
    </div>
  )
}
