import { useMemo, useState } from 'react'
import { formatWhen } from '../app/format.ts'
import { plural } from '../app/files.ts'
import { SongsIcon } from '../app/icons.tsx'
import { newPartHref, partHref, routeHref, songHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { useOnline } from '../app/useOnline.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { EmptyState } from '../components/EmptyState.tsx'
import { ExerciseHeader, LevelAdvice, LevelPicker, Toggle } from '../components/ExerciseParts.tsx'
import { summarizeSessions, type SessionSummary } from '../data/sessions.ts'
import { updateSettings, useAttempts, useSettings, useSongs, useStorageStatus } from '../data/store.ts'
import { currentPlayable, sortSongs } from '../songs/song.ts'
import type { Level } from '../theory/index.ts'
import { sectionKey, trainableSections } from '../training/songSequence.ts'
import { SectionRound } from './sequence/SectionRound.tsx'

const LIST = { href: routeHref('treinar', 'trecho'), label: 'Fechar e voltar às partes' }

interface SinglePartProps {
  songId: string
  sectionId: string
}

/** Uma parte, aberta pela lista ou pela página da música. */
function SinglePart({ songId, sectionId }: SinglePartProps) {
  const settings = useSettings()
  const storage = useStorageStatus()
  const song = useSongs().find((item) => item.id === songId)
  const section = song?.sections.find((item) => item.id === sectionId)
  const key = song && section ? sectionKey(song, section) : undefined
  const [sessionId] = useState(() => crypto.randomUUID())

  useWakeLock(true)

  if (!song || !section || !key || section.chords.length === 0) {
    const waiting = !song && (storage === 'loading' || storage === 'blocked')
    return (
      <div className="exercise">
        <ExerciseHeader title="Tirar o trecho" close={LIST} />
        <EmptyState icon={<SongsIcon size={28} />} title={waiting ? 'Abrindo a música…' : 'Esta parte não está pronta'}>
          {waiting
            ? 'Lendo a biblioteca gravada neste aparelho.'
            : !song || !section
              ? 'Ela pode ter sido apagada. Escolha outra na lista.'
              : 'Falta o tom da gravação ou os acordes da parte. Complete na página da música.'}
        </EmptyState>
      </div>
    )
  }

  return (
    <SectionRound
      song={song}
      section={section}
      keyValue={key}
      settings={settings}
      sessionId={sessionId}
      title="Tirar o trecho"
      close={LIST}
      nextLabel="Outra parte"
      onNext={() => {
        window.location.hash = LIST.href
      }}
      aside={
        <a className="btn btn--block" href={songHref(song.id)}>
          Ir para a página da música
        </a>
      }
    />
  )
}

/** Última vez em cada parte: "3 de 4 · hoje, 21:40". */
function lastByPart(sessions: readonly SessionSummary[], partOf: ReadonlyMap<string, string>): Map<string, SessionSummary> {
  const last = new Map<string, SessionSummary>()
  for (const session of sessions) {
    const part = partOf.get(session.sessionId)
    // As sessões vêm da mais recente para a mais antiga: a primeira que aparece é a última feita.
    if (part && !last.has(part)) last.set(part, session)
  }
  return last
}

/** Abertura: nível, opção avançada e a escolha da parte. */
function PartList() {
  const settings = useSettings()
  const songs = useSongs()
  const attempts = useAttempts()
  const online = useOnline()
  const now = useNow()
  const level = settings.level.sequence

  const { ready, missing } = useMemo(() => {
    const playable = sortSongs(songs).filter((song) => currentPlayable(song, now) !== 'blocked')
    return {
      ready: playable.flatMap((song) => {
        const sections = trainableSections(song)
        return sections.length > 0 ? [{ song, sections }] : []
      }),
      missing: playable.filter((song) => trainableSections(song).length === 0),
    }
  }, [songs, now])

  const last = useMemo(() => {
    const own = attempts.filter((attempt) => attempt.module === 'sequence' && attempt.songId && attempt.sectionId)
    const partOf = new Map(own.map((attempt) => [attempt.sessionId, `${attempt.songId}|${attempt.sectionId}`]))
    return lastByPart(summarizeSessions(own), partOf)
  }, [attempts])

  const setLevel = (next: Level) => updateSettings({ level: { ...settings.level, sequence: next } })

  return (
    <div className="exercise">
      <ExerciseHeader title="Tirar o trecho" />
      <p className="exercise__lede">
        Ouça uma parte de uma música sua quantas vezes quiser e marque os acordes, um a um. Se a parte ainda não tem os
        acordes no app, tire de ouvido primeiro e confira depois com a cifra.
      </p>

      {!online && (
        <p className="notice">O aparelho parece estar sem internet. As músicas reais precisam dela para tocar.</p>
      )}

      {ready.length > 0 && (
        <section className="stack" aria-labelledby="parts-title">
          <h2 className="card__title" id="parts-title">
            Escolha uma parte
          </h2>
          {ready.map(({ song, sections }) => (
            <div key={song.id} className="card part-card">
              <div>
                <span className="song-row__title">{song.title}</span>
                {song.artist && <span className="muted small"> · {song.artist}</span>}
              </div>
              <ul className="part-list">
                {sections.map((section) => {
                  const done = last.get(`${song.id}|${section.id}`)
                  return (
                    <li key={section.id}>
                      <a className="part-row" href={partHref(song.id, section.id)}>
                        <span className="part-row__name">{section.name}</span>
                        <span className="muted small">
                          {settings.hideCount ? '' : plural(section.chords.length, 'acorde', 'acordes')}
                          {done && `${settings.hideCount ? '' : ' · '}última vez: ${done.correct} de ${done.total}, ${formatWhen(done.endedAt, now)}`}
                        </span>
                      </a>
                    </li>
                  )
                })}
              </ul>
              <a className="link-btn" href={newPartHref(song.id)}>
                Tirar outra parte desta música
              </a>
            </div>
          ))}
        </section>
      )}

      {missing.length > 0 && (
        <section className="stack" aria-labelledby="missing-title">
          <div>
            <h2 className="card__title" id="missing-title">
              Tirar primeiro, conferir depois
            </h2>
            <p className="muted small">Músicas da biblioteca que ainda não têm os acordes no app.</p>
          </div>
          <ul className="song-list">
            {missing.map((song) => (
              <li key={song.id}>
                <a className="song-row" href={newPartHref(song.id)}>
                  <span className="song-row__text">
                    <span className="song-row__title">{song.title}</span>
                    {song.artist && <span className="muted small">{song.artist}</span>}
                  </span>
                  <span className="tag">Tirar de ouvido</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ready.length === 0 && missing.length === 0 && (
        <EmptyState icon={<SongsIcon size={28} />} title="Nenhuma música para tirar">
          Adicione uma música em <a href={routeHref('musicas')}>Músicas</a>, colando o link do YouTube Music. Depois ela
          aparece aqui.
        </EmptyState>
      )}

      <div className="card">
        <span className="field-label">Nível</span>
        <LevelPicker name="sequence-level" value={level} onChange={setLevel} />
        <p className="muted small">
          O nível escolhe quantos acordes aparecem para marcar. Se a parte tiver acordes de um nível acima, eles entram
          também.
        </p>
        <LevelAdvice module="sequence" level={level} onAdvance={setLevel} />
        <Toggle
          label="Esconder o número de acordes"
          hint="Mais difícil: você descobre também quantas trocas a parte tem."
          checked={settings.hideCount}
          onChange={(hideCount) => updateSettings({ hideCount })}
        />
      </div>
    </div>
  )
}

interface SequenceScreenProps {
  songId: string | null
  sectionId: string | null
}

/** M-D, Tirar o trecho (SPEC, seção 7). */
export function SequenceScreen({ songId, sectionId }: SequenceScreenProps) {
  if (songId !== null && sectionId !== null) {
    return <SinglePart key={`${songId}|${sectionId}`} songId={songId} sectionId={sectionId} />
  }
  return <PartList />
}
