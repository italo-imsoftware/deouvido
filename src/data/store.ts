/**
 * Estado em memória das tentativas, das músicas e dos ajustes, espelhado no
 * IndexedDB. As telas leem daqui; cada resposta é gravada na hora, para não se
 * perder se o app for fechado no meio de uma sessão.
 */

import { useSyncExternalStore } from 'react'
import { createBackup, type Backup } from './backup.ts'
import {
  DEFAULT_SETTINGS,
  deleteSong,
  eraseEverything,
  insertAttempts,
  onDatabaseEvent,
  readAttempts,
  readSettings,
  readSongs,
  writeSettings,
  writeSongs,
} from './db.ts'
import type { Attempt, Section, Settings, Song } from './types.ts'

/**
 * - `unavailable`: o navegador não deixou usar o armazenamento; nada é gravado.
 * - `blocked`: outra aba, com uma versão anterior do app, segura o banco; a
 *   leitura termina quando ela for fechada.
 * - `stale`: uma versão mais nova do app abriu em outra aba; esta precisa ser
 *   recarregada e não grava mais nada.
 */
export type StorageStatus = 'loading' | 'ready' | 'unavailable' | 'blocked' | 'stale'

let attempts: readonly Attempt[] = []
let songs: readonly Song[] = []
let settings: Settings = DEFAULT_SETTINGS
let status: StorageStatus = 'loading'
let askedForPersistence = false

const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

onDatabaseEvent((event) => {
  if (event === 'stale') status = 'stale'
  else if (status === 'loading') status = 'blocked'
  notify()
})

/** Uma gravação falhou. `stale` fica: ele explica melhor o que houve. */
function writeFailed(): void {
  if (status !== 'stale') status = 'unavailable'
  notify()
}

/** Lê o que está gravado. Chamado uma vez, na abertura do app. */
export async function loadStoredData(): Promise<void> {
  try {
    const [storedAttempts, storedSettings, storedSongs] = await Promise.all([readAttempts(), readSettings(), readSongs()])
    // Preserva o que tiver sido respondido enquanto a leitura não terminava.
    const known = new Set(storedAttempts.map((attempt) => attempt.id))
    attempts = [...storedAttempts, ...attempts.filter((attempt) => !known.has(attempt.id))]
    // O mesmo para as músicas: a que foi incluída ou alterada nesse meio-tempo vale mais que a gravada.
    const recent = new Set(songs.map((song) => song.id))
    songs = [...storedSongs.filter((song) => !recent.has(song.id)), ...songs]
    settings = storedSettings
    if (status !== 'stale') status = 'ready'
  } catch {
    if (status !== 'stale') status = 'unavailable'
  }
  notify()
}

/** Pede ao navegador para não apagar os dados sob pressão de espaço (SPEC 10.5). */
function requestPersistence(): void {
  if (askedForPersistence) return
  askedForPersistence = true
  void navigator.storage?.persist?.().catch(() => false)
}

// ---------------------------------------------------------------------------
// Tentativas e ajustes
// ---------------------------------------------------------------------------

/** Preenche identificador e horário de uma tentativa nova. */
export function newAttempt(fields: Omit<Attempt, 'id' | 'at'>): Attempt {
  return newAttempts([fields])[0]
}

/**
 * O mesmo, para as tentativas de uma resposta só (os acordes de uma sequência).
 * Todas levam o mesmo horário: é por ele que as estatísticas sabem que o tempo
 * da sequência conta uma vez, e não uma por acorde.
 */
export function newAttempts(list: ReadonlyArray<Omit<Attempt, 'id' | 'at'>>): Attempt[] {
  const at = new Date().toISOString()
  return list.map((fields) => ({ ...fields, id: crypto.randomUUID(), at }))
}

/** Inclui tentativas no registro. Nunca altera nem remove as anteriores. */
export function recordAttempts(items: readonly Attempt[]): void {
  if (items.length === 0) return
  attempts = [...attempts, ...items]
  notify()
  requestPersistence()
  insertAttempts(items).catch(writeFailed)
}

export function updateSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch }
  notify()
  writeSettings(settings).catch(writeFailed)
}

// ---------------------------------------------------------------------------
// Músicas
// ---------------------------------------------------------------------------

/** Inclui uma música na biblioteca; se o identificador já existe, ela toma o lugar da anterior. */
export function addSong(song: Song): void {
  songs = [...songs.filter((item) => item.id !== song.id), song]
  notify()
  requestPersistence()
  writeSongs([song]).catch(writeFailed)
}

/**
 * Guarda uma parte no gabarito da música, no lugar da que tem o mesmo
 * identificador ou no fim. Gabarito mexido volta a precisar de conferência.
 */
export function saveSection(songId: string, section: Section, patch: Partial<Pick<Song, 'key' | 'source'>> = {}): void {
  const song = songs.find((item) => item.id === songId)
  if (!song) return
  const known = song.sections.some((item) => item.id === section.id)
  const sections = known
    ? song.sections.map((item) => (item.id === section.id ? section : item))
    : [...song.sections, section]
  updateSong(songId, { ...patch, sections, verified: false })
}

/** Tira uma parte do gabarito. As tentativas feitas com ela continuam no registro. */
export function removeSection(songId: string, sectionId: string): void {
  const song = songs.find((item) => item.id === songId)
  if (!song) return
  updateSong(songId, { sections: song.sections.filter((item) => item.id !== sectionId) })
}

/** Altera campos de uma música. Um campo passado como `undefined` é removido. */
export function updateSong(id: string, patch: Partial<Omit<Song, 'id'>>): void {
  const current = songs.find((song) => song.id === id)
  if (!current) return
  const next = Object.fromEntries(Object.entries({ ...current, ...patch }).filter(([, value]) => value !== undefined)) as unknown as Song
  songs = songs.map((song) => (song.id === id ? next : song))
  notify()
  writeSongs([next]).catch(writeFailed)
}

/** Tira a música da biblioteca. As tentativas feitas com ela continuam no registro. */
export function removeSong(id: string): void {
  if (!songs.some((song) => song.id === id)) return
  songs = songs.filter((song) => song.id !== id)
  notify()
  deleteSong(id).catch(writeFailed)
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Guarda o que o player acabou de mostrar sobre a gravação: tocou, ou está
 * barrada. Só grava quando muda ou quando a observação anterior tem mais de
 * um dia, para não escrever no banco a cada toque em "Tocar".
 */
export function notePlayable(id: string, playable: 'ok' | 'blocked', now: Date = new Date()): void {
  const song = songs.find((item) => item.id === id)
  if (!song) return
  const observedAt = song.playableAt ? Date.parse(song.playableAt) : Number.NaN
  if (song.playable === playable && now.getTime() - observedAt < DAY_MS) return
  updateSong(id, { playable, playableAt: now.toISOString() })
}

export interface SongImport {
  /** Músicas que não estavam na biblioteca. */
  added: number
  /** Músicas que já estavam e passaram a ser as do arquivo. */
  replaced: number
  /** Músicas que já estavam e ficaram como eram. */
  kept: number
}

/**
 * Traz músicas de um arquivo. Para a que já está na biblioteca (mesmo
 * identificador), `keep` deixa a daqui como está, com o que o usuário já
 * conferiu ou corrigiu; `replace` fica com a do arquivo.
 *
 * `keep` é a entrada de um pacote: a música nova recebe a data de inclusão.
 * `replace` é a volta de um backup: as músicas entram exatamente como saíram.
 */
export async function importSongs(
  incoming: readonly Song[],
  conflict: 'keep' | 'replace',
  now: Date = new Date(),
): Promise<SongImport> {
  const existing = new Set(songs.map((song) => song.id))
  const seen = new Set<string>()
  const fresh: Song[] = []
  const repeated: Song[] = []
  for (const song of incoming) {
    // Repetida dentro do próprio arquivo entra uma vez só.
    if (seen.has(song.id)) continue
    seen.add(song.id)
    if (existing.has(song.id)) repeated.push(song)
    else fresh.push(conflict === 'replace' || song.addedAt ? song : { ...song, addedAt: now.toISOString() })
  }

  const written = conflict === 'replace' ? [...fresh, ...repeated] : fresh
  await writeSongs(written)
  const replacement = new Map(written.map((song) => [song.id, song]))
  songs = [...songs.map((song) => replacement.get(song.id) ?? song), ...fresh]
  notify()
  return {
    added: fresh.length,
    replaced: conflict === 'replace' ? repeated.length : 0,
    kept: conflict === 'keep' ? repeated.length : 0,
  }
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

/** Tudo o que está gravado, pronto para virar arquivo. */
export function exportBackup(): Backup {
  return createBackup({ attempts, songs, settings })
}

export interface BackupImport {
  /** Tentativas que não estavam no app. */
  added: number
  /** Tentativas do arquivo que já estavam aqui. */
  alreadyThere: number
  songsAdded: number
  songsReplaced: number
}

/**
 * Traz um backup para dentro do app. As tentativas se somam às que já existem
 * (as repetidas, pelo identificador, são ignoradas); as músicas do arquivo
 * entram, e a que já existe aqui passa a ser a do arquivo; os ajustes passam a
 * ser os do arquivo.
 */
export async function importBackup(backup: Backup): Promise<BackupImport> {
  // Repetidas, no arquivo ou em relação ao que já está no app, entram uma vez só.
  const known = new Set(attempts.map((attempt) => attempt.id))
  const fresh: Attempt[] = []
  for (const attempt of backup.attempts) {
    if (known.has(attempt.id)) continue
    known.add(attempt.id)
    fresh.push(attempt)
  }
  await insertAttempts(fresh)
  attempts = [...attempts, ...fresh].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  const imported = await importSongs(backup.songs, 'replace')
  await writeSettings(backup.settings)
  settings = backup.settings
  notify()
  return {
    added: fresh.length,
    alreadyThere: backup.attempts.length - fresh.length,
    songsAdded: imported.added,
    songsReplaced: imported.replaced,
  }
}

/** Apaga todas as tentativas e músicas e volta os ajustes de fábrica. Não tem volta. */
export async function eraseAllData(): Promise<void> {
  await eraseEverything()
  attempts = []
  songs = []
  settings = DEFAULT_SETTINGS
  notify()
}

// ---------------------------------------------------------------------------
// Leitura pelas telas
// ---------------------------------------------------------------------------

export function useAttempts(): readonly Attempt[] {
  return useSyncExternalStore(subscribe, () => attempts)
}

export function useSongs(): readonly Song[] {
  return useSyncExternalStore(subscribe, () => songs)
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => settings)
}

export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, () => status)
}
