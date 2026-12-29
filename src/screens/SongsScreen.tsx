import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { MAX_IMPORT_BYTES, downloadJson, plural } from '../app/files.ts'
import { SongsIcon } from '../app/icons.tsx'
import { songHref } from '../app/routes.ts'
import { useNow } from '../app/useNow.ts'
import { EmptyState } from '../components/EmptyState.tsx'
import { TextField } from '../components/TextField.tsx'
import { addSong, importSongs, useSongs, useStorageStatus } from '../data/store.ts'
import type { Song } from '../data/types.ts'
import { fetchPackIndex, fetchPackText, type AppPack } from '../songs/appPacks.ts'
import { parseVideoId } from '../songs/link.ts'
import { createPack, packFileName, parsePack, type ParsedPack } from '../songs/pack.ts'
import { SONG_STATE_LABELS, canTrainKey, createSong, currentPlayable, songState, sortSongs } from '../songs/song.ts'

interface AddSongFormProps {
  songs: readonly Song[]
  onCancel: () => void
}

/** Adicionar música (SPEC 8.3): colar o link, informar título e artista. */
function AddSongForm({ songs, onCancel }: AddSongFormProps) {
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [error, setError] = useState<{ text: string; song?: Song } | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const videoId = parseVideoId(link)
    if (!videoId) {
      setError({
        text: 'Não reconheci este link. Cole o endereço da música, como music.youtube.com/watch?v=…, youtube.com/watch?v=… ou youtu.be/…',
      })
      return
    }
    if (title.trim() === '') {
      setError({ text: 'Dê um título para a música aparecer na lista.' })
      return
    }
    const same = songs.find((song) => song.videoId === videoId)
    if (same) {
      setError({ text: 'Esta gravação já está na biblioteca:', song: same })
      return
    }
    const song = createSong({ title, artist, videoId })
    addSong(song)
    window.location.hash = songHref(song.id)
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="add-song-title">
      <h2 className="card__title" id="add-song-title">
        Adicionar música
      </h2>
      <TextField
        label="Link do YouTube Music ou do YouTube"
        hint="No YouTube Music: Compartilhar → Copiar link. Depois, cole aqui."
        link
        enterKeyHint="next"
        placeholder="https://music.youtube.com/watch?v=…"
        value={link}
        onChange={(event) => setLink(event.target.value)}
      />
      <TextField label="Título" enterKeyHint="next" value={title} onChange={(event) => setTitle(event.target.value)} />
      <TextField
        label="Artista (opcional)"
        enterKeyHint="done"
        value={artist}
        onChange={(event) => setArtist(event.target.value)}
      />
      {error && (
        <p className="notice" role="alert">
          {error.text}{' '}
          {error.song && (
            <a href={songHref(error.song.id)}>
              <strong>{error.song.title}</strong>
            </a>
          )}
        </p>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn--primary">
          Adicionar
        </button>
      </div>
    </form>
  )
}

/** Frase de resultado de uma importação de pacote. */
function importSummary(parsed: Extract<ParsedPack, { ok: true }>, added: number, kept: number): string {
  if (parsed.songs.length === 0) {
    return parsed.skipped > 0 ? 'Não consegui ler nenhuma música deste arquivo.' : 'Este pacote não traz nenhuma música.'
  }
  const parts = [`Pacote importado: ${plural(added, 'música nova', 'músicas novas')}`]
  if (kept > 0) parts.push(`${plural(kept, 'já estava na biblioteca e ficou como estava', 'já estavam na biblioteca e ficaram como estavam')}`)
  let text = `${parts.join('; ')}.`
  if (parsed.skipped > 0) text += ` ${plural(parsed.skipped, 'música ilegível ou repetida foi ignorada', 'músicas ilegíveis ou repetidas foram ignoradas')}.`
  if (parsed.droppedSections > 0) {
    text += ` ${plural(parsed.droppedSections, 'seção com grau ilegível ficou de fora', 'seções com grau ilegível ficaram de fora')}.`
  }
  return text
}

/** Músicas (SPEC, seções 8.3 e 11): biblioteca, adicionar, importar e exportar pacote, estado de cada música. */
export function SongsScreen() {
  const songs = useSongs()
  const storage = useStorageStatus()
  const now = useNow()
  const sorted = useMemo(() => sortSongs(songs), [songs])
  const ready = useMemo(() => songs.filter((song) => canTrainKey(song, now)).length, [songs, now])

  const [adding, setAdding] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [appPacks, setAppPacks] = useState<AppPack[]>([])
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelled = false
    void fetchPackIndex().then((packs) => {
      if (!cancelled) setAppPacks(packs)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const importText = async (text: string) => {
    const parsed = parsePack(text)
    if (!parsed.ok) {
      setStatus(parsed.error)
      return
    }
    try {
      const { added, kept } = await importSongs(parsed.songs, 'keep')
      setStatus(importSummary(parsed, added, kept))
    } catch {
      setStatus('Não deu para importar: o navegador não deixou gravar no aparelho.')
    }
  }

  const importFile = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) {
      setStatus('Este arquivo é grande demais para ser um pacote de músicas.')
      return
    }
    try {
      await importText(await file.text())
    } catch {
      setStatus('Não deu para ler o arquivo.')
    }
  }

  const importAppPack = async (pack: AppPack) => {
    try {
      await importText(await fetchPackText(pack))
    } catch {
      setStatus('Não deu para baixar este pacote. Confira a internet e tente de novo.')
    }
  }

  const exportPack = () => {
    const name = packFileName()
    downloadJson(name, createPack(sorted, 'minhas-musicas'))
    setStatus(`Pacote com ${plural(sorted.length, 'música', 'músicas')}. Procure ${name} nos downloads.`)
  }

  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Músicas</h1>
        <p className="screen__lede">Sua biblioteca para treinar com gravações reais, tocadas pelo player do YouTube.</p>
      </header>

      {storage === 'unavailable' && (
        <p className="notice">Este navegador não deixou gravar no aparelho. As músicas não ficam salvas.</p>
      )}

      {adding ? (
        <AddSongForm songs={songs} onCancel={() => setAdding(false)} />
      ) : (
        <button type="button" className="btn btn--primary btn--large btn--block" onClick={() => setAdding(true)}>
          Adicionar música
        </button>
      )}

      {sorted.length === 0 ? (
        <EmptyState icon={<SongsIcon size={28} />} title="Nenhuma música ainda">
          Cole o link de uma música do YouTube Music e ela entra aqui, pronta para tocar dentro do app.
        </EmptyState>
      ) : (
        <section className="stack" aria-labelledby="library-title">
          <div>
            <h2 className="card__title" id="library-title">
              Biblioteca
            </h2>
            <p className="muted small">
              {plural(sorted.length, 'música', 'músicas')}.{' '}
              {ready === 0
                ? 'Nenhuma tem o tom cadastrado ainda: abra uma música para informar.'
                : `${plural(ready, 'pronta', 'prontas')} para “Qual é o tom?”.`}
            </p>
          </div>
          <ul className="song-list">
            {sorted.map((song) => {
              const state = songState(song)
              return (
                <li key={song.id}>
                  <a className="song-row" href={songHref(song.id)}>
                    <span className="song-row__text">
                      <span className="song-row__title">{song.title}</span>
                      {song.artist && <span className="muted small">{song.artist}</span>}
                    </span>
                    <span className="tags">
                      <span className="tag">{SONG_STATE_LABELS[state]}</span>
                      {state !== 'none' && !song.verified && <span className="tag tag--outline">Não conferida</span>}
                      {currentPlayable(song, now) === 'blocked' && <span className="tag tag--outline">Indisponível no player</span>}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="card" aria-labelledby="packs-title">
        <h2 className="card__title" id="packs-title">
          Pacotes
        </h2>
        <p className="card__text">
          Um pacote é um arquivo com várias músicas e o gabarito delas. Importar um pacote sem abrir o arquivo deixa o
          treino às cegas: o tom fica guardado e escondido. Exportar gera um pacote com as músicas daqui.
        </p>
        {appPacks.length > 0 && (
          <ul className="mistakes">
            {appPacks.map((pack) => (
              <li key={pack.file} className="pack">
                <span>
                  <strong>{pack.title}</strong>
                  {pack.songs !== undefined && <span className="muted small"> · {plural(pack.songs, 'música', 'músicas')}</span>}
                  {pack.description && <span className="muted small pack__text">{pack.description}</span>}
                </span>
                <button type="button" className="btn" onClick={() => void importAppPack(pack)}>
                  Adicionar
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="btn-row">
          <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
            Importar
          </button>
          <button type="button" className="btn" disabled={sorted.length === 0} onClick={exportPack}>
            Exportar
          </button>
        </div>
        {/* Sem filtro de tipo, como no backup: em alguns celulares um .json não é reconhecido como JSON. */}
        <input
          ref={fileInput}
          type="file"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void importFile(file)
          }}
        />
        {status && (
          <p className="notice" role="status">
            {status}
          </p>
        )}
        <p className="muted small">
          O pacote exportado traz o tom das suas músicas. Para o backup do app inteiro, com as respostas e os ajustes,
          use Ajustes → Backup.
        </p>
      </section>

      <p className="muted small">
        As músicas tocam pelo player do YouTube, aqui dentro, e podem vir com anúncios. Ao tocar, valem os{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">
          Termos de Serviço do YouTube
        </a>{' '}
        e a{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">
          Política de Privacidade do Google
        </a>
        . O app guarda só o link, o título e o artista que você informou e o gabarito, neste aparelho. Ele não baixa, não
        grava e não analisa o áudio, e nunca guarda letra.
      </p>
    </div>
  )
}
