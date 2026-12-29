import { useEffect, useState, type FormEvent } from 'react'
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
  crossedEnd,
  currentPlayable,
  excerptWindow,
  songState,
} from '../songs/song.ts'
import { useSongPlayer } from '../songs/usePlayer.ts'
import { PLAYER_STATE } from '../songs/youtube.ts'
import { keyNamePt, sameKey, type Mode } from '../theory/index.ts'
import { formatClock } from '../training/daily.ts'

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

/** O player e o trecho que "Qual é o tom?" toca. */
function PlayerSection({ song }: SectionProps) {
  const player = useSongPlayer(song)
  const { controls } = player
  const playing = player.state === PLAYER_STATE.PLAYING
  const { start, end } = excerptWindow(song)
  const [previewing, setPreviewing] = useState(false)

  // A tela não apaga enquanto a música toca (SPEC 8.2).
  useWakeLock(playing)

  // "Ouvir o trecho" para no fim dele, como no treino. Quem decide é o tempo do player.
  useEffect(() => {
    if (!previewing || !playing) return
    let previous = controls.currentTime()
    const interval = window.setInterval(() => {
      const time = controls.currentTime()
      if (crossedEnd(previous, time, end)) {
        controls.pause()
        setPreviewing(false)
      }
      previous = time
    }, 250)
    return () => window.clearInterval(interval)
  }, [previewing, playing, end, controls])

  const listen = () => {
    setPreviewing(true)
    controls.seekTo(start)
    controls.play()
  }

  const startHere = () => {
    setPreviewing(false)
    updateSong(song.id, { excerpt: { start: Math.floor(controls.currentTime()) } })
  }

  const ready = player.status === 'ready'

  return (
    <section className="stack" aria-label="Player">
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
      <div className="card">
        <h2 className="card__title">Trecho do treino</h2>
        <p className="card__text">
          “Qual é o tom?” toca {EXCERPT_SECONDS} segundos desta gravação a partir de{' '}
          <strong>{formatClock(start * 1000)}</strong>. Para mudar o começo, leve o vídeo até um ponto em que a música já
          esteja andando e toque em “Começar daqui”.
        </p>
        <div className="btn-row">
          <button type="button" className="btn" disabled={!ready} onClick={listen}>
            Ouvir o trecho
          </button>
          <button type="button" className="btn" disabled={!ready} onClick={startHere}>
            Começar daqui
          </button>
        </div>
        {start > 0 && (
          <button type="button" className="link-btn" onClick={() => updateSong(song.id, { excerpt: undefined })}>
            Voltar o trecho para o começo da música
          </button>
        )}
      </div>
    </section>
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

  const startEditing = () => {
    // Com o tom escondido, o editor abre em branco: trocar o tom não revela o que estava guardado.
    setTonic(shown ? (song.key?.tonic ?? null) : null)
    setMode(shown ? (song.key?.mode ?? null) : null)
    setEditing(true)
  }

  const save = () => {
    if (tonic === null || mode === null) return
    const key = { tonic, mode }
    // Tom novo é gabarito novo: volta a precisar de conferência.
    if (!song.key || !sameKey(song.key, key)) updateSong(song.id, { key, verified: false, source: 'informado por mim' })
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
          <div className="btn-row">
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--primary" disabled={tonic === null || mode === null} onClick={save}>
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
            hint="Marque depois de tocar com a gravação e ver que o tom bate."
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
        ? { videoId, playable: 'unknown' as const, playableAt: undefined, excerpt: undefined, verified: false }
        : {}),
    })
    setLink(youtubeMusicUrl(videoId))
    setMessage(
      newRecording
        ? 'Salvo. A gravação mudou: o trecho voltou para o começo e o tom precisa ser conferido de novo.'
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
        <PlayerSection key={song.videoId} song={song} />
        <div className="stack">
          <KeySection key={`key:${song.id}`} song={song} />
          <DetailsSection key={`details:${song.id}`} song={song} songs={songs} />
          <DeleteSection key={`delete:${song.id}`} song={song} />
        </div>
      </div>
    </div>
  )
}
