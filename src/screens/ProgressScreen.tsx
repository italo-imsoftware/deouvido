import { formatWhen, sessionName } from '../app/format.ts'
import { ProgressIcon } from '../app/icons.tsx'
import { EmptyState } from '../components/EmptyState.tsx'
import { summarizeSessions } from '../data/sessions.ts'
import { useAttempts, useStorageStatus } from '../data/store.ts'

const SESSIONS_SHOWN = 30

/**
 * No M1 a tela mostra só o registro: quantas tentativas há gravadas e as
 * sessões mais recentes. O painel de evolução é do M2.
 */
export function ProgressScreen() {
  const attempts = useAttempts()
  const storage = useStorageStatus()
  const sessions = summarizeSessions(attempts)
  const right = attempts.filter((attempt) => attempt.correct).length
  const days = new Set(attempts.map((attempt) => new Date(attempt.at).toDateString())).size

  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Evolução</h1>
        <p className="screen__lede">O que você acerta, o que confunde e quanto tempo leva.</p>
      </header>

      {storage === 'unavailable' && (
        <p className="notice">Este navegador não deixou gravar no aparelho. As tentativas não ficam salvas.</p>
      )}

      {attempts.length === 0 ? (
        <EmptyState icon={<ProgressIcon size={28} />} title="Sem tentativas registradas">
          Faça um treino e as respostas passam a aparecer aqui. O painel de evolução chega no marco M2.
        </EmptyState>
      ) : (
        <>
          <div className="stats">
            <div className="stat">
              <span className="stat__value">{attempts.length}</span>
              <span className="stat__label">{attempts.length === 1 ? 'tentativa gravada' : 'tentativas gravadas'}</span>
            </div>
            <div className="stat">
              <span className="stat__value">{Math.round((100 * right) / attempts.length)}%</span>
              <span className="stat__label">de acerto</span>
            </div>
            <div className="stat">
              <span className="stat__value">{days}</span>
              <span className="stat__label">{days === 1 ? 'dia praticado' : 'dias praticados'}</span>
            </div>
          </div>

          <section className="card" aria-labelledby="sessions-title">
            <h2 className="card__title" id="sessions-title">
              Sessões recentes
            </h2>
            <ul className="mistakes">
              {sessions.slice(0, SESSIONS_SHOWN).map((session) => (
                <li key={session.sessionId}>
                  <span>
                    <strong>{sessionName(session.module, session.kind)}</strong> · nível {session.level}
                  </span>
                  <span className="muted small">
                    {formatWhen(session.endedAt)} · {session.correct} de {session.total}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <p className="muted small">O painel com gráficos, pares mais confundidos e comparação semanal chega no marco M2.</p>
        </>
      )}
    </div>
  )
}
