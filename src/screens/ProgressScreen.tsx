import { useMemo, useState } from 'react'
import { describeDelta, formatWhen, sessionName } from '../app/format.ts'
import { ProgressIcon } from '../app/icons.tsx'
import { useNow } from '../app/useNow.ts'
import { EmptyState } from '../components/EmptyState.tsx'
import { StatTile } from '../components/StatTile.tsx'
import { MeterList } from '../components/charts/MeterList.tsx'
import { WeeklyChart } from '../components/charts/WeeklyChart.tsx'
import { summarizeSessions } from '../data/sessions.ts'
import { useAttempts, useSongs, useStorageStatus } from '../data/store.ts'
import type { Attempt } from '../data/types.ts'
import { songLabel } from '../songs/song.ts'
import {
  accuracyByDegree,
  accuracyByKey,
  accuracyByLevel,
  accuracyByModule,
  accuracyBySong,
  confusionPairs,
  helpPerAnswer,
  keyErrorCounts,
  medianResponseMs,
  practiceDays,
  streak,
  weekComparison,
  weeklyResponseMs,
  weeklyStats,
  WINDOW,
} from '../stats/stats.ts'
import { isDailySession } from '../training/daily.ts'
import { degreeFeedback } from '../training/feedback.ts'

const SESSIONS_SHOWN = 20
const WEEKS_SHOWN = 8

/** Erros típicos de "Qual é o tom?" (SPEC, M-C), com a dica de cada um. */
const KEY_ERRORS: Record<string, { name: string; tip: string }> = {
  relative: { name: 'Relativa', tip: 'Veja onde a música termina: esse acorde costuma ser o tom.' },
  parallel: { name: 'Homônima', tip: 'A nota de casa estava certa; o modo, não.' },
  dominant: { name: 'Dominante', tip: 'Se o acorde pede para continuar, ainda não é a casa.' },
  subdominant: { name: 'Subdominante', tip: 'O IV soa firme, mas a música não descansa nele.' },
  other: { name: 'Outro tom', tip: 'Cante a nota em que a música repousa e procure no braço.' },
}

/** "Qual é o tom?" é medido em separado com música real e com cadência: os tempos não se comparam. */
const KEY_SOURCES = [
  { source: 'song', label: 'Música real' },
  { source: 'synth', label: 'Som sintetizado' },
] as const

type KeySource = (typeof KEY_SOURCES)[number]['source']

function percent(value: number): string {
  return `${Math.round(value * 100)}%`
}

function wholeSeconds(value: number): string {
  return `${Math.round(value)} s`
}

/** Topo redondo para um eixo de segundos, de modo que o meio também seja um número redondo. */
function secondsAxisMax(value: number): number {
  const steps = [10, 20, 30, 60, 90, 120, 180, 240, 300, 600]
  return steps.find((step) => value <= step) ?? Math.ceil(value / 600) * 600
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`
}

/** "2 min 05 s", para tempos que passam de um minuto. */
function minutes(ms: number): string {
  const total = Math.round(ms / 1000)
  return total < 60 ? `${total} s` : `${Math.floor(total / 60)} min ${String(total % 60).padStart(2, '0')} s`
}

function decimal(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

function dashboard(attempts: readonly Attempt[], now: Date) {
  return {
    week: weekComparison(attempts, now),
    weeks: weeklyStats(attempts, WEEKS_SHOWN, now),
    streak: streak(attempts, now),
    days: practiceDays(attempts),
    degrees: accuracyByDegree(attempts),
    keys: accuracyByKey(attempts),
    modules: accuracyByModule(attempts),
    levels: accuracyByLevel(attempts),
    pairs: confusionPairs(attempts),
    flashMs: medianResponseMs(attempts, 'flash'),
    degreesMs: medianResponseMs(attempts, 'degrees'),
    help: helpPerAnswer(attempts, 'degrees'),
    sequenceMs: medianResponseMs(attempts, 'sequence'),
    sequenceHelp: helpPerAnswer(attempts, 'sequence'),
    keyTime: KEY_SOURCES.map(({ source, label }) => {
      const own = attempts.filter((attempt) => attempt.module === 'key' && attempt.source === source)
      return {
        source,
        label,
        medianMs: medianResponseMs(own, 'key'),
        weeks: weeklyResponseMs(own, 'key', WEEKS_SHOWN, now).map((week) => ({
          start: week.start,
          value: week.medianMs === null ? null : week.medianMs / 1000,
          count: week.total,
        })),
      }
    }),
    keyErrors: keyErrorCounts(attempts),
    songs: accuracyBySong(attempts),
    sessions: summarizeSessions(attempts),
  }
}

/** Painel de evolução (SPEC, seção 10.4). Tudo sai do registro de tentativas. */
export function ProgressScreen() {
  const attempts = useAttempts()
  const songs = useSongs()
  const storage = useStorageStatus()
  const now = useNow()
  const data = useMemo(() => dashboard(attempts, now), [attempts, now])
  const [keySource, setKeySource] = useState<KeySource | null>(null)

  // Tempo para achar o tom: só as origens que têm resposta; a música real vem na frente.
  const keyTimes = data.keyTime.filter((item) => item.weeks.some((week) => week.value !== null))
  const keyTime = keyTimes.find((item) => item.source === keySource) ?? keyTimes[0]

  // Músicas trabalhadas: as que ainda estão na biblioteca.
  const songRows = data.songs.flatMap((row) => {
    const song = songs.find((item) => item.id === row.songId)
    return song ? [{ ...row, name: songLabel(song) }] : []
  })
  const { current, previous } = data.week
  // Sem nada na semana passada não há com o que comparar.
  const base = previous.total > 0 ? previous : null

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
          Faça um treino e o painel passa a mostrar o seu acerto por grau, os pares que você mais troca e a sua semana.
        </EmptyState>
      ) : (
        <>
          <section className="stack" aria-labelledby="week-title">
            <div>
              <h2 className="card__title" id="week-title">
                Esta semana
              </h2>
              {base && <p className="muted small">Até agora. As setas comparam com a semana passada inteira.</p>}
            </div>
            <div className="stats stats--four">
              <StatTile
                label={current.total === 1 ? 'resposta' : 'respostas'}
                value={String(current.total)}
                delta={describeDelta(current.total, base ? base.total : null)}
              />
              <StatTile
                label="de acerto"
                value={current.total > 0 ? `${Math.round(current.accuracy * 100)}%` : '—'}
                delta={current.total > 0 && base ? describeDelta(current.accuracy * 100, base.accuracy * 100, ' pontos') : null}
              />
              <StatTile
                label="minutos de treino"
                value={String(Math.round(current.minutes))}
                delta={describeDelta(current.minutes, base ? base.minutes : null, ' min')}
              />
              <StatTile
                label={current.days === 1 ? 'dia de treino' : 'dias de treino'}
                value={String(current.days)}
                delta={describeDelta(current.days, base ? base.days : null)}
              />
            </div>
            <p className="muted small">
              Sequência atual: <strong>{data.streak === 1 ? '1 dia seguido' : `${data.streak} dias seguidos`}</strong>. No
              total, {attempts.length} {attempts.length === 1 ? 'resposta' : 'respostas'} em {data.days}{' '}
              {data.days === 1 ? 'dia' : 'dias'}.
            </p>
          </section>

          <div className="grid">
            <section className="card" aria-labelledby="weekly-title">
              <h2 className="card__title" id="weekly-title">
                Acerto por semana
              </h2>
              <WeeklyChart
                weeks={data.weeks.map((week) => ({
                  start: week.start,
                  value: week.total > 0 ? week.accuracy : null,
                  count: week.total,
                }))}
                max={1}
                format={percent}
                measure="Acerto"
                unit={['resposta', 'respostas']}
              />
            </section>

            {data.degrees.length > 0 && (
              <section className="card" aria-labelledby="degrees-title">
                <h2 className="card__title" id="degrees-title">
                  Acerto por grau
                </h2>
                <MeterList
                  caption="Acerto por grau"
                  rows={data.degrees.map((row) => ({ name: row.key, note: `${row.correct} de ${row.total}`, value: row.accuracy }))}
                />
                <p className="muted small">Conta as últimas {WINDOW} respostas de cada grau, em todos os treinos que perguntam graus.</p>
              </section>
            )}

            <section className="card" aria-labelledby="pairs-title">
              <h2 className="card__title" id="pairs-title">
                Pares mais trocados
              </h2>
              {data.pairs.length === 0 ? (
                <p className="card__text">Nenhuma troca entre graus registrada.</p>
              ) : (
                <ol className="pairs">
                  {data.pairs.map((pair) => (
                    <li key={`${pair.mode}|${pair.a}|${pair.b}`}>
                      <span className="pairs__head">
                        <span>
                          {pair.a} ↔ {pair.b}
                          {pair.mode === 'minor' && <span className="pairs__count"> em tom menor</span>}
                        </span>
                        <span className="pairs__count">{pair.count === 1 ? '1 vez' : `${pair.count} vezes`}</span>
                      </span>
                      <span className="muted small">{degreeFeedback(pair.mode, pair.a, pair.b)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="card" aria-labelledby="keys-title">
              <h2 className="card__title" id="keys-title">
                Acerto por tom
              </h2>
              <MeterList
                caption="Acerto por tom, do que você mais erra para o que mais acerta"
                rows={data.keys.map((row) => ({ name: row.key, note: `${row.correct} de ${row.total}`, value: row.accuracy }))}
              />
              <p className="muted small">Do tom que você mais erra para o que mais acerta.</p>
            </section>

            <section className="card" aria-labelledby="modules-title">
              <h2 className="card__title" id="modules-title">
                Por treino
              </h2>
              <MeterList
                caption="Acerto por treino"
                rows={data.modules.map((row) => ({
                  name: sessionName(row.module, row.kind),
                  note: `${row.correct} de ${row.total}`,
                  value: row.accuracy,
                }))}
              />
              <dl className="facts">
                {data.flashMs !== null && (
                  <div>
                    <dt>Tempo por pergunta no relâmpago</dt>
                    <dd>{seconds(data.flashMs)}</dd>
                  </div>
                )}
                {data.degreesMs !== null && (
                  <div>
                    <dt>Tempo por sequência no treino de graus</dt>
                    <dd>{seconds(data.degreesMs)}</dd>
                  </div>
                )}
                {data.help && (
                  <div>
                    <dt>Repetições por sequência</dt>
                    <dd>{decimal(data.help.replays)}</dd>
                  </div>
                )}
                {data.help && (
                  <div>
                    <dt>Dicas por sequência</dt>
                    <dd>{decimal(data.help.hints)}</dd>
                  </div>
                )}
                {data.sequenceMs !== null && (
                  <div>
                    <dt>Tempo para tirar uma parte</dt>
                    <dd>{minutes(data.sequenceMs)}</dd>
                  </div>
                )}
                {data.sequenceHelp && (
                  <div>
                    <dt>Repetições por parte</dt>
                    <dd>{decimal(data.sequenceHelp.replays)}</dd>
                  </div>
                )}
                {data.keyTime.map(
                  (item) =>
                    item.medianMs !== null && (
                      <div key={item.source}>
                        <dt>Tempo para achar o tom, com {item.label.toLowerCase()}</dt>
                        <dd>{seconds(item.medianMs)}</dd>
                      </div>
                    ),
                )}
              </dl>
              <p className="muted small">Os tempos são medianas: metade das respostas foi mais rápida que isso.</p>
            </section>

            <section className="card" aria-labelledby="levels-title">
              <h2 className="card__title" id="levels-title">
                Acerto por nível
              </h2>
              <MeterList
                caption="Acerto por nível"
                rows={data.levels.map((row) => ({
                  name: `Nível ${row.key}`,
                  note: `${row.correct} de ${row.total}`,
                  value: row.accuracy,
                }))}
              />
              <p className="muted small">Soma todos os treinos, nas últimas {WINDOW} respostas de cada nível.</p>
            </section>

            {songRows.length > 0 && (
              <section className="card" aria-labelledby="songs-title">
                <h2 className="card__title" id="songs-title">
                  Músicas trabalhadas
                </h2>
                <MeterList
                  caption="Acerto por música, da trabalhada mais recentemente para a mais antiga"
                  rows={songRows.map((row) => ({
                    id: row.songId,
                    name: row.name,
                    note: `${row.correct} de ${row.total} · ${formatWhen(row.lastAt, now)}`,
                    value: row.accuracy,
                  }))}
                />
                <p className="muted small">
                  Acerto nas últimas {WINDOW} respostas com cada música, contando o tom e cada acorde. Da trabalhada mais
                  recentemente para a mais antiga.
                </p>
              </section>
            )}

            {keyTime && (
              <section className="card" aria-labelledby="key-time-title">
                <h2 className="card__title" id="key-time-title">
                  Tempo para achar o tom
                </h2>
                {keyTimes.length > 1 && (
                  <div className="segmented" role="radiogroup" aria-label="Tempo para achar o tom com">
                    {keyTimes.map((item) => (
                      <label key={item.source} className="segmented__option">
                        <input
                          type="radio"
                          name="key-time-source"
                          checked={item.source === keyTime.source}
                          onChange={() => setKeySource(item.source)}
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                )}
                <WeeklyChart
                  key={keyTime.source}
                  weeks={keyTime.weeks}
                  max={secondsAxisMax(Math.max(...keyTime.weeks.map((week) => week.value ?? 0)))}
                  format={wholeSeconds}
                  measure="Tempo"
                  unit={['tom', 'tons']}
                  empty="Nenhum tom"
                />
                <p className="muted small">
                  {keyTimes.length === 1 && `Com ${keyTime.label.toLowerCase()}. `}
                  Mediana de cada semana, de quando o som começa até conferir. Quanto mais baixo, mais rápido você achou a
                  casa.
                </p>
              </section>
            )}

            {data.keyErrors.length > 0 && (
              <section className="card" aria-labelledby="key-errors-title">
                <h2 className="card__title" id="key-errors-title">
                  Erros ao achar o tom
                </h2>
                <ol className="pairs">
                  {data.keyErrors.map((error) => (
                    <li key={error.kind}>
                      <span className="pairs__head">
                        <span>{KEY_ERRORS[error.kind]?.name ?? KEY_ERRORS.other.name}</span>
                        <span className="pairs__count">{error.count === 1 ? '1 vez' : `${error.count} vezes`}</span>
                      </span>
                      <span className="muted small">{KEY_ERRORS[error.kind]?.tip ?? KEY_ERRORS.other.tip}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <section className="card" aria-labelledby="sessions-title">
              <h2 className="card__title" id="sessions-title">
                Sessões recentes
              </h2>
              <ul className="mistakes">
                {data.sessions.slice(0, SESSIONS_SHOWN).map((session) => (
                  <li key={session.sessionId}>
                    <span>
                      <strong>{sessionName(session.module, session.kind)}</strong>
                      {/* Com música real, o nível da cadência não diz nada sobre a sessão. */}
                      {session.withSong > 0 ? ' · música real' : ` · nível ${session.level}`}
                      {isDailySession(session.sessionId) && ' · Treino do dia'}
                    </span>
                    <span className="muted small">
                      {formatWhen(session.endedAt)} · {session.correct} de {session.total}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
