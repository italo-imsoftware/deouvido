import { useState, type FormEvent } from 'react'
import { BackIcon, SongsIcon } from '../app/icons.tsx'
import { routeHref, songKeyHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { EmptyState } from '../components/EmptyState.tsx'
import { Toggle } from '../components/ExerciseParts.tsx'
import { FieldDiagrams } from '../components/FieldDiagrams.tsx'
import { KeyPicker } from '../components/KeyPicker.tsx'
import { PlayerFrame, PlayerNotices } from '../components/PlayerFrame.tsx'
import { TextField } from '../components/TextField.tsx'
import { removeSong, updateSong, useSettings, useSongs, useStorageStatus } from '../data/store.ts'
import type { Song } from '../data/types.ts'
import { parseVideoId, youtubeMusicUrl } from '../songs/link.ts'
import {
  EXCERPT_SECONDS,
  SONG_STATE_LABELS,
  canTrainKey,
  currentPlayable,
  excerptWindow,
  songState,
  withoutTimes,
} from '../songs/song.ts'
import { useSongPlayer } from '../songs/usePlayer.ts'
import { usePlayerWindow } from '../songs/usePlayerWindow.ts'
import { PLAYER_STATE } from '../songs/youtube.ts'
import { keyNamePt, sameKey, type Key, type Mode } from '../theory/index.ts'
import { formatClock } from '../training/daily.ts'
import { rekeySections, type PartWindow } from '../training/songSequence.ts'
import { PartsSection } from './song/PartsSection.tsx'

const LINK_FIELD_ID = 'song-link'

function BackLink() {
  return (
    <a className="link-btn back-link" href={routeHref('musicas')}>
      <BackIcon size={20} />
      Músicas
    </a>
  )
}

/** Leva até o campo do link, para trocar a gravação por outra versão. */
function focusLinkField(): void {
  const field = document.getElementById(LINK_FIELD_ID)
  field?.scrollIntoView({ block: 'center' })
  field?.focus()
}

interface SectionProps {
  song: Song
}

/**
 * O player e o que depende dele: o trecho que "Qual é o tom?" toca e as partes
 * da música.
 */
function RecordingSection({ song }: SectionProps) {
  const player = useSongPlayer(song)
  const { controls } = player
  const excerpt = excerptWindow(song)
  /** Pedaço que está sendo ouvido por um botão do app; `null` quando a música toca livre. */
  const [span, setSpan] = useState<PartWindow | null>(null)
  const [openPart, setOpenPart] = useState<string | null>(null)
  const playerWindow = usePlayerWindow(player, {
    start: span?.start ?? 0,
    end: span?.end,
    active: span !== null,
    // Ouvido o pedaço, a música volta a ser livre: dar play no vídeo segue adiante.
    onEnd: () => setSpan(null),
  })

  // A tela não apaga enquanto a música toca (SPEC 8.2).
  useWakeLock(player.state === PLAYER_STATE.PLAYING)

  const listen = (next: PartWindow) => {
    setSpan(next)
    controls.seekTo(next.start)
    controls.play()
  }

  const startHere = () => {
    setSpan(null)
    updateSong(song.id, { excerpt: { start: Math.floor(controls.currentTime()) } })
  }

  const ready = player.status === 'ready'

  return (
    <div className="stack">
      {/* Com uma parte aberta para editar, o player acompanha a rolagem: as marcas são feitas ouvindo. */}
      <div className={`song-player${openPart !== null ? ' song-player--docked' : ''}`}>
        <PlayerFrame player={player} />
        <PlayerNotices
          player={player}
          videoId={song.videoId}
          whenBlocked={
            <button type="button" className="btn" onClick={focusLinkField}>
              Trocar o link
            </button>
          }
        />
      </div>
      <PartsSection
        song={song}
        player={player}
        playerWindow={playerWindow}
        openPart={openPart}
        onOpenPart={setOpenPart}
        onListen={listen}
      />
      <div className="card">
        <h2 className="card__title">Trecho de “Qual é o tom?”</h2>
        <p className="card__text">
          O treino toca {EXCERPT_SECONDS} segundos desta gravação a partir de{' '}
          <strong>{formatClock(excerpt.start * 1000)}</strong>. Para mudar o começo, leve o vídeo até um ponto em que a
          música já esteja andando e toque em “Começar daqui”.
        </p>
        <div className="btn-row">
          <button type="button" className="btn" disabled={!ready} onClick={() => listen(excerpt)}>
            Ouvir o trecho
          </button>
          <button type="button" className="btn" disabled={!ready} onClick={startHere}>
            Começar daqui
          </button>
        </div>
        {excerpt.start > 0 && (
          <button type="button" className="link-btn" onClick={() => updateSong(song.id, { excerpt: undefined })}>
            Voltar o trecho para o começo da música
          </button>
        )}
      </div>
    </div>
  )
}

/** O tom da gravação: escondido até o usuário pedir, para o treino ser às cegas. */
function KeySection({ song }: SectionProps) {
  const { tuning } = useSettings()
  const now = useNow()
  const [shown, setShown] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tonic, setTonic] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  /** Ao trocar o tom de uma música com partes: os acordes ficam os mesmos, ou mudam junto? */
  const [sameChords, setSameChords] = useState(true)

  const hasChords = song.sections.some((section) => section.chords.length > 0)
  const nextKey: Key | null = tonic !== null && mode !== null ? { tonic, mode } : null
  const asksChords = hasChords && song.key !== undefined && nextKey !== null && !sameKey(song.key, nextKey)

  const startEditing = () => {
    // Com o tom escondido, o editor abre em branco: trocar o tom não revela o que estava guardado.
    setTonic(shown ? (song.key?.tonic ?? null) : null)
    setMode(shown ? (song.key?.mode ?? null) : null)
    setEditing(true)
  }

  const save = () => {
    if (!nextKey) return
    // Tom novo é gabarito novo: volta a precisar de conferência.
    if (!song.key || !sameKey(song.key, nextKey)) {
      updateSong(song.id, {
        key: nextKey,
        verified: false,
        ...(hasChords ? {} : { source: 'informado por mim' }),
        ...(asksChords && sameChords ? { sections: rekeySections(song.sections, song.key!, nextKey) } : {}),
      })
    }
    setEditing(false)
  }

  const remove = () => {
    updateSong(song.id, { key: undefined, verified: false })
    setEditing(false)
    setShown(false)
  }

  return (
    <section className="card" aria-labelledby="song-key-title">
      <h2 className="card__title" id="song-key-title">
        Tom da gravação
      </h2>

      {editing ? (
        <>
          <p className="card__text">
            Escolha a nota de casa e se o tom é maior ou menor. Vale o tom desta gravação, que pode ser diferente do da
            cifra.
          </p>
          <KeyPicker tonic={tonic} mode={mode} onTonic={setTonic} onMode={setMode} name="song-key-mode" />
          {asksChords && (
            <div className="stack">
              <span className="field-label">E os acordes das partes?</span>
              <div className="segmented" role="radiogroup" aria-label="Acordes das partes ao trocar o tom">
                <label className="segmented__option">
                  <input type="radio" name="song-key-chords" checked={sameChords} onChange={() => setSameChords(true)} />
                  <span>São os mesmos</span>
                </label>
                <label className="segmented__option">
                  <input type="radio" name="song-key-chords" checked={!sameChords} onChange={() => setSameChords(false)} />
                  <span>Mudam junto</span>
                </label>
              </div>
              <span className="muted small">
                {sameChords
                  ? 'Os acordes guardados estão certos; a nota de casa é que era outra.'
                  : 'A gravação está mais alta ou mais baixa que a cifra: todos os acordes acompanham o tom novo.'}
              </span>
            </div>
          )}
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" disabled={nextKey === null} onClick={save}>
              Salvar o tom
            </button>
          </div>
          {song.key && (
            <button type="button" className="link-btn" onClick={remove}>
              Tirar o tom desta música
            </button>
          )}
        </>
      ) : song.key ? (
        <>
          {shown ? (
            <>
              <p className="key-banner__name">{keyNamePt(song.key)}</p>
              <FieldDiagrams keyValue={song.key} tuning={tuning} />
            </>
          ) : (
            <p className="card__text">O tom está guardado e fica escondido, para o treino ser às cegas.</p>
          )}
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setShown(!shown)}>
              {shown ? 'Esconder o tom' : 'Mostrar o tom'}
            </button>
            <button type="button" className="btn" onClick={startEditing}>
              Trocar o tom
            </button>
          </div>
          <Toggle
            label="Conferi tocando junto"
            hint={
              hasChords
                ? 'Marque depois de tocar com a gravação e ver que o tom e os acordes batem.'
                : 'Marque depois de tocar com a gravação e ver que o tom bate.'
            }
            checked={song.verified}
            onChange={(verified) => updateSong(song.id, { verified })}
          />
          {song.source && <p className="muted small">Origem do gabarito: {song.source}.</p>}
          {canTrainKey(song, now) ? (
            <a className="btn btn--primary btn--block" href={songKeyHref(song.id)}>
              Treinar o tom com esta música
            </a>
          ) : (
            <p className="notice">
              Esta gravação não toca dentro do app. Troque o link por outra versão para treinar com ela.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="card__text">
            Ainda sem tom. Com ele, a música entra em “Qual é o tom?”. Se você já sabe o tom desta gravação, informe aqui.
          </p>
          <button type="button" className="btn btn--primary" onClick={startEditing}>
            Informar o tom
          </button>
        </>
      )}
    </section>
  )
}

interface DetailsSectionProps extends SectionProps {
  songs: readonly Song[]
}

/** Título, artista e link. Trocar o link é como se resolve uma gravação que o player não toca. */
function DetailsSection({ song, songs }: DetailsSectionProps) {
  const [title, setTitle] = useState(song.title)
  const [artist, setArtist] = useState(song.artist ?? '')
  const [link, setLink] = useState(youtubeMusicUrl(song.videoId))
  const [message, setMessage] = useState<string | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const videoId = parseVideoId(link)
    if (!videoId) {
      setMessage('Não reconheci este link. Cole o endereço da música no YouTube Music ou no YouTube.')
      return
    }
    if (title.trim() === '') {
      setMessage('O título não pode ficar em branco.')
      return
    }
    const same = songs.find((item) => item.id !== song.id && item.videoId === videoId)
    if (same) {
      setMessage(`Esta gravação já está na biblioteca como “${same.title}”.`)
      return
    }
    const newRecording = videoId !== song.videoId
    updateSong(song.id, {
      title: title.trim(),
      artist: artist.trim() || undefined,
      // O gabarito e o trecho são da gravação: com outro vídeo, voltam a precisar de conferência.
      ...(newRecording
        ? {
            videoId,
            playable: 'unknown' as const,
            playableAt: undefined,
            excerpt: undefined,
            sections: withoutTimes(song.sections),
            verified: false,
          }
        : {}),
    })
    setLink(youtubeMusicUrl(videoId))
    setMessage(
      newRecording
        ? 'Salvo. A gravação mudou: confira de novo o tom, os acordes e onde cada parte começa.'
        : 'Salvo.',
    )
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="song-details-title">
      <h2 className="card__title" id="song-details-title">
        Dados da música
      </h2>
      <TextField label="Título" value={title} onChange={(event) => setTitle(event.target.value)} />
      <TextField label="Artista (opcional)" value={artist} onChange={(event) => setArtist(event.target.value)} />
      <TextField
        id={LINK_FIELD_ID}
        label="Link da gravação"
        hint="Para usar outra versão da música, cole aqui o link dela e salve."
        link
        value={link}
        onChange={(event) => setLink(event.target.value)}
      />
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--block">
        Salvar
      </button>
      <a className="link-btn" href={youtubeMusicUrl(song.videoId)} target="_blank" rel="noopener">
        Abrir esta gravação no YouTube Music
      </a>
    </form>
  )
}

function DeleteSection({ song }: SectionProps) {
  const [confirming, setConfirming] = useState(false)

  const remove = () => {
    removeSong(song.id)
    window.location.hash = routeHref('musicas')
  }

  return (
    <section className="card" aria-label="Apagar música">
      {confirming ? (
        <>
          <span className="setting__label">Apagar “{song.title}” da biblioteca?</span>
          <span className="muted small">
            O gabarito dela se perde. As respostas que você já deu com ela continuam no painel de evolução.
          </span>
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setConfirming(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--danger" onClick={remove}>
              Apagar
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn btn--block" onClick={() => setConfirming(true)}>
          Apagar música
        </button>
      )}
    </section>
  )
}

interface SongScreenProps {
  songId: string
}

/** Página de uma música da biblioteca: tocar, informar e conferir o gabarito, trocar o link, apagar. */
export function SongScreen({ songId }: SongScreenProps) {
  const songs = useSongs()
  const storage = useStorageStatus()
  const now = useNow()
  const song = songs.find((item) => item.id === songId)

  if (!song) {
    const waiting = storage === 'loading' || storage === 'blocked'
    return (
      <div className="screen">
        <BackLink />
        <EmptyState icon={<SongsIcon size={28} />} title={waiting ? 'Abrindo a música…' : 'Música não encontrada'}>
          {waiting
            ? 'Lendo a biblioteca gravada neste aparelho.'
            : 'Ela pode ter sido apagada. Volte para a biblioteca e escolha outra.'}
        </EmptyState>
      </div>
    )
  }

  const state = songState(song)

  return (
    <div className="screen">
      <BackLink />
      <header className="screen__head">
        <h1 className="screen__title">{song.title}</h1>
        {song.artist && <p className="screen__lede">{song.artist}</p>}
        <div className="tags">
          <span className="tag">{SONG_STATE_LABELS[state]}</span>
          {state !== 'none' && <span className="tag tag--outline">{song.verified ? 'Conferida' : 'Não conferida'}</span>}
          {currentPlayable(song, now) === 'blocked' && <span className="tag tag--outline">Indisponível no player</span>}
        </div>
      </header>

      <div className="song-layout">
        {/* Outra gravação é outro player: a chave troca com o vídeo. */}
        <RecordingSection key={song.videoId} song={song} />
        <div className="stack">
          <KeySection key={`key:${song.id}`} song={song} />
          <DetailsSection key={`details:${song.id}`} song={song} songs={songs} />
          <DeleteSection key={`delete:${song.id}`} song={song} />
        </div>
      </div>
    </div>
  )
}
