import { useEffect, useMemo, useRef, useState } from 'react'
import { plural } from '../app/files.ts'
import { SongsIcon } from '../app/icons.tsx'
import { routeHref, songHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { useOnline } from '../app/useOnline.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { EmptyState } from '../components/EmptyState.tsx'
import { ExerciseHeader, LevelAdvice, LevelPicker } from '../components/ExerciseParts.tsx'
import { updateSettings, useAttempts, useSettings, useSongs, useStorageStatus } from '../data/store.ts'
import type { Song } from '../data/types.ts'
import { EXCERPT_SECONDS } from '../songs/song.ts'
import { medianResponseMs } from '../stats/stats.ts'
import { keyNamePt, type Key, type Level } from '../theory/index.ts'
import { formatClock, siblingSessionId, type DailyPart, type PartScore } from '../training/daily.ts'
import { createKeyExercise, type KeyExercise, type KeyResult } from '../training/keyExercise.ts'
import { SONG_ROUNDS, dailySongSteps, drawSongs, keySongs, type SongStep } from '../training/songKey.ts'
import { sectionKey } from '../training/songSequence.ts'
import { samplingWeights } from '../training/weights.ts'
import { SongRound } from './key/SongRound.tsx'
import { SynthRound } from './key/SynthRound.tsx'
import { SectionRound } from './sequence/SectionRound.tsx'

const ROUNDS_PER_SESSION = 5
/** No Treino do dia, com menos tempo que isto não vale começar a tirar uma parte. */
const MIN_SECTION_MS = 45_000

type Source = 'song' | 'synth'

/** Música com o tom da gravação cadastrado. */
type KeyedSong = Song & { key: Key }

/**
 * O que uma rodada toca: um trecho de música real ou uma cadência sintetizada.
 * No Treino do dia, depois do tom de uma música pode vir uma parte dela.
 */
type Item = SongStep | { kind: 'synth'; exercise: KeyExercise }
type KeyItem = Exclude<Item, { kind: 'section' }>

interface Outcome {
  item: KeyItem
  result: KeyResult
}

function itemKey(item: Item): Key | undefined {
  return item.kind === 'synth' ? item.exercise.key : item.song.key
}

interface SingleSongProps {
  songId: string
}

/** "Qual é o tom?" com uma música só, aberto pela página dela. */
function SingleSong({ songId }: SingleSongProps) {
  const settings = useSettings()
  const storage = useStorageStatus()
  const songs = useSongs()
  const [sessionId] = useState(() => crypto.randomUUID())
  const song = songs.find((item) => item.id === songId)
  const back = { href: songHref(songId), label: 'Fechar e voltar à música' }

  useWakeLock(true)

  if (!song || !song.key) {
    const waiting = !song && (storage === 'loading' || storage === 'blocked')
    return (
      <div className="exercise">
        <ExerciseHeader title="Qual é o tom?" close={song ? back : { href: routeHref('musicas'), label: 'Fechar e voltar às músicas' }} />
        <EmptyState
          icon={<SongsIcon size={28} />}
          title={waiting ? 'Abrindo a música…' : song ? 'Esta música ainda não tem tom' : 'Música não encontrada'}
        >
          {waiting
            ? 'Lendo a biblioteca gravada neste aparelho.'
            : song
              ? 'Informe o tom da gravação na página da música para treinar com ela.'
              : 'Ela pode ter sido apagada. Escolha outra em Músicas.'}
        </EmptyState>
      </div>
    )
  }

  return (
    <SongRound
      song={{ ...song, key: song.key }}
      progress={null}
      title="Qual é o tom?"
      nextLabel="Voltar à música"
      level={settings.level.key}
      settings={settings}
      sessionId={sessionId}
      close={back}
      onNext={() => {
        window.location.hash = back.href
      }}
    />
  )
}

interface SessionProps {
  /** Presente quando a tela roda como parte do Treino do dia. */
  daily?: DailyPart
}

/** Uma sessão: abertura, rodadas e resumo. No Treino do dia, só as rodadas, até o tempo da parte acabar. */
function Session({ daily }: SessionProps) {
  const settings = useSettings()
  const storage = useStorageStatus()
  const attempts = useAttempts()
  const songs = useSongs()
  const now = useNow()
  const online = useOnline()
  const level = settings.level.key
  const available = useMemo(() => keySongs(songs, now), [songs, now])

  // O tom que foi mais errado nas últimas respostas aparece mais (SPEC 10.2).
  // O tom da rodada anterior não se repete em seguida: a resposta acabou de ser mostrada.
  const nextSynth = (previous?: Key): Item => ({
    kind: 'synth',
    exercise: createKeyExercise(level, settings.preferredKeys, Math.random, samplingWeights(attempts, 'key'), previous),
  })

  /** A próxima rodada: a fila de músicas enquanto houver; depois, cadências. */
  const takeNext = (steps: readonly SongStep[], previous?: Item): { item: Item; rest: SongStep[] } =>
    steps.length > 0
      ? { item: steps[0], rest: steps.slice(1) }
      : { item: nextSynth(previous ? itemKey(previous) : undefined), rest: [] }

  // No Treino do dia a tela já nasce na primeira rodada, sem a abertura. Com
  // músicas cadastradas e rede, a parte é de música real (SPEC, seção 7): cada
  // música entra uma vez e, se o tempo sobrar, seguem cadências.
  const [opening] = useState(() => (daily ? takeNext(online ? dailySongSteps(available, attempts) : []) : null))
  const [phase, setPhase] = useState<'intro' | 'exercise' | 'summary'>(daily ? 'exercise' : 'intro')
  /** Escolha feita na abertura; sem escolha, vale música real quando há música e rede. */
  const [choice, setChoice] = useState<Source | null>(null)
  const [sessionId, setSessionId] = useState(daily?.sessionId ?? '')
  const [item, setItem] = useState<Item | null>(opening?.item ?? null)
  const [queue, setQueue] = useState<SongStep[]>(opening?.rest ?? [])
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  /** Acertos em "Tirar o trecho", que no Treino do dia se somam aos do tom. */
  const [partScores, setPartScores] = useState<PartScore[]>([])
  const [total, setTotal] = useState(ROUNDS_PER_SESSION)
  const [round, setRound] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(daily?.budgetMs ?? 0)
  const startedAt = useRef(0)

  const source: Source = choice ?? (available.length > 0 && online ? 'song' : 'synth')

  useWakeLock(phase === 'exercise')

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

  const show = (next: { item: Item; rest: SongStep[] }) => {
    setItem(next.item)
    setQueue(next.rest)
    setRound((count) => count + 1)
  }

  const start = () => {
    const drawn = source === 'song' ? drawSongs(available, attempts, SONG_ROUNDS) : []
    if (source === 'song' && drawn.length === 0) return
    setSessionId(crypto.randomUUID())
    setOutcomes([])
    setTotal(source === 'song' ? drawn.length : ROUNDS_PER_SESSION)
    setNotice(null)
    show(takeNext(drawn.map((song) => ({ kind: 'song', song }))))
    setPhase('exercise')
  }

  /** Tempo que ainda precisa haver para a próxima etapa do Treino do dia começar. */
  const needed = queue[0]?.kind === 'section' ? MIN_SECTION_MS : 0

  /** No Treino do dia: segue para a próxima etapa ou, acabado o tempo, termina a parte. */
  const advanceDaily = (part: DailyPart, keys: readonly Outcome[], parts: readonly PartScore[]) => {
    if (part.budgetMs - (performance.now() - startedAt.current) > needed) {
      show(takeNext(queue, item ?? undefined))
      return
    }
    const right = keys.filter((outcome) => outcome.result.correct).length
    part.onDone({
      right: parts.reduce((sum, score) => sum + score.right, right),
      total: parts.reduce((sum, score) => sum + score.total, keys.length),
    })
  }

  const onPartNext = (score: PartScore) => {
    if (!daily) return
    const list = [...partScores, score]
    setPartScores(list)
    advanceDaily(daily, outcomes, list)
  }

  const onNext = (result: KeyResult) => {
    if (!item || item.kind === 'section') return
    const list = [...outcomes, { item, result }]
    setOutcomes(list)
    if (daily) {
      advanceDaily(daily, list, partScores)
    } else if (list.length >= total) {
      setPhase('summary')
    } else {
      show(takeNext(queue, item))
    }
  }

  /** A gravação não toca dentro do app: a rodada não conta e a sessão segue. */
  const skip = () => {
    if (daily || queue.length > 0) {
      if (!daily) setTotal((count) => count - 1)
      // A parte é da mesma gravação: se ela não toca, também fica para trás.
      const rest = item?.kind === 'song' && queue[0]?.kind === 'section' ? queue.slice(1) : queue
      show(takeNext(rest, item ?? undefined))
    } else if (outcomes.length > 0) {
      setTotal(outcomes.length)
      setPhase('summary')
    } else {
      setNotice('Nenhuma das músicas sorteadas tocou dentro do app. Confira os links em Músicas, ou treine com o som sintetizado.')
      setChoice('synth')
      setPhase('intro')
    }
  }

  /** O player não carregou (sem rede, por exemplo): o que falta da sessão segue com cadências. */
  const switchToSynth = () => show(takeNext([], item ?? undefined))

  if (phase === 'exercise' && item) {
    if (item.kind === 'section') {
      const key = sectionKey(item.song, item.section)
      if (!daily || !key) return null
      return (
        <SectionRound
          key={round}
          song={item.song}
          section={item.section}
          keyValue={key}
          settings={settings}
          sessionId={siblingSessionId(daily.sessionId, 'sequence')}
          title={`${daily.label} · Tirar o trecho`}
          progress={<span aria-label="Tempo restante da parte">{formatClock(remaining)}</span>}
          nextLabel={remaining <= needed ? 'Concluir esta parte' : 'Continuar'}
          onNext={onPartNext}
          onSkip={skip}
        />
      )
    }

    const last = outcomes.length + 1 >= total
    const common = {
      title: daily ? `${daily.label} · Qual é o tom?` : 'Qual é o tom?',
      progress: daily ? (
        <span aria-label="Tempo restante da parte">{formatClock(remaining)}</span>
      ) : (
        <span className="dots" role="img" aria-label={`Rodada ${outcomes.length + 1} de ${total}`}>
          {Array.from({ length: total }, (_, index) => (
            <span key={index} data-done={index <= outcomes.length} />
          ))}
        </span>
      ),
      nextLabel: daily
        ? remaining <= needed
          ? 'Concluir esta parte'
          : needed > 0
            ? 'Tirar os acordes'
            : 'Continuar'
        : last
          ? 'Ver resumo'
          : queue.length > 0
            ? 'Próxima música'
            : 'Próximo tom',
      level,
      settings,
      sessionId,
      onNext,
    }
    return item.kind === 'song' ? (
      <SongRound key={round} song={item.song as KeyedSong} {...common} onSkip={skip} onUseSynth={switchToSynth} />
    ) : (
      <SynthRound key={round} exercise={item.exercise} {...common} />
    )
  }

  if (daily) return null

  if (phase === 'summary') {
    const right = outcomes.filter((outcome) => outcome.result.correct).length
    const time = medianResponseMs(
      attempts.filter((attempt) => attempt.sessionId === sessionId),
      'key',
    )
    return (
      <div className="exercise">
        <ExerciseHeader title="Fim da sessão" />
        <div className="stats">
          <div className="stat">
            <span className="stat__value">
              {right}/{outcomes.length}
            </span>
            <span className="stat__label">tons certos</span>
          </div>
          <div className="stat">
            <span className="stat__value">{outcomes.length ? Math.round((100 * right) / outcomes.length) : 0}%</span>
            <span className="stat__label">de acerto</span>
          </div>
          {time !== null && (
            <div className="stat">
              <span className="stat__value">{Math.round(time / 1000)} s</span>
              <span className="stat__label">para achar o tom</span>
            </div>
          )}
        </div>
        <div className="card">
          <h2 className="card__title">Tons</h2>
          <ul className="mistakes">
            {outcomes.map((outcome, index) => (
              <li key={index}>
                {outcome.item.kind === 'song' ? (
                  <span>
                    <strong>{outcome.item.song.title}</strong> · {keyNamePt(outcome.result.expected)}
                  </span>
                ) : (
                  <span>
                    <strong>{keyNamePt(outcome.item.exercise.key)}</strong> · {outcome.item.exercise.degrees.join('–')}
                  </span>
                )}
                <span className="muted small">
                  {outcome.result.correct ? 'Certo' : `Você respondeu ${keyNamePt(outcome.result.answered)}`}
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

  const setLevel = (next: Level) => updateSettings({ level: { ...settings.level, key: next } })
  const songRounds = Math.min(SONG_ROUNDS, available.length)

  return (
    <div className="exercise">
      <ExerciseHeader title="Qual é o tom?" />
      <p className="exercise__lede">
        Ouça, procure no cavaquinho a nota em que a música repousa e diga se o tom é maior ou menor.
      </p>

      <div className="card">
        <span className="field-label" id="key-source-label">
          Treinar com
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="key-source-label">
          {(['song', 'synth'] as const).map((value) => (
            <label key={value} className="segmented__option">
              <input type="radio" name="key-source" checked={source === value} onChange={() => setChoice(value)} />
              <span>{value === 'song' ? 'Música real' : 'Som sintetizado'}</span>
            </label>
          ))}
        </div>

        {source === 'song' ? (
          available.length === 0 ? (
            <>
              <p className="card__text">
                Nenhuma música com o tom cadastrado ainda. Adicione uma música e informe o tom da gravação, ou importe um
                pacote.
              </p>
              <a className="btn" href={routeHref('musicas')}>
                Abrir Músicas
              </a>
            </>
          ) : (
            <>
              <p className="muted small">
                {plural(available.length, 'música com o tom cadastrado', 'músicas com o tom cadastrado')}. A sessão toca{' '}
                {songRounds === 1 ? 'um trecho' : `${songRounds} trechos`} de {EXCERPT_SECONDS} segundos, pelo player do
                YouTube. A música em que você mais errou o tom tende a vir antes.
              </p>
              {!online && (
                <p className="notice">
                  O aparelho parece estar sem internet. A música real depende dela; o som sintetizado funciona sem rede.
                </p>
              )}
            </>
          )
        ) : (
          <>
            <p className="muted small">
              O app toca uma cadência em um tom sorteado. Cada sessão tem {ROUNDS_PER_SESSION} tons. Funciona sem
              internet.
            </p>
            <span className="field-label">Nível</span>
            <LevelPicker name="key-level" value={level} onChange={setLevel} />
            <p className="muted small">
              O nível escolhe os acordes da cadência. Nos níveis 1 e 2 ela termina em casa; nos seguintes pode terminar
              em suspenso. Os tons menores entram em todos os níveis.
            </p>
            <LevelAdvice module="key" level={level} onAdvance={setLevel} />
          </>
        )}
      </div>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {storage === 'unavailable' && (
        <p className="notice">Este navegador não deixou gravar no aparelho. As respostas desta sessão não ficam salvas.</p>
      )}
      <button
        type="button"
        className="btn btn--primary btn--large btn--block"
        disabled={source === 'song' && available.length === 0}
        onClick={start}
      >
        Começar
      </button>
    </div>
  )
}

interface KeyScreenProps {
  /** Presente quando a tela roda como parte do Treino do dia. */
  daily?: DailyPart
  /** Presente quando o treino é com uma música só, aberto pela página dela. */
  songId?: string | null
}

/** M-C, Qual é o tom? (SPEC, seção 7), com música real ou com som sintetizado. */
export function KeyScreen({ daily, songId = null }: KeyScreenProps) {
  if (songId !== null) return <SingleSong key={songId} songId={songId} />
  return <Session daily={daily} />
}
