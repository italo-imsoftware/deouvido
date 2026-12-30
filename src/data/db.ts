/** Banco local (IndexedDB) e as operações sobre ele. */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { CAVAQUINHO_TIMBRES, DEFAULT_TIMBRE, type TimbreId } from '../audio/pluck.ts'
import { DEFAULT_PREFERRED_KEYS, STANDARD_TUNING, type Key, type Level } from '../theory/index.ts'
import type { Attempt, ModuleId, Settings, Song } from './types.ts'

interface DeOuvidoSchema extends DBSchema {
  attempts: {
    key: string
    value: Attempt
    indexes: { at: string; sessionId: string }
  }
  settings: {
    key: string
    value: Partial<Settings>
  }
  songs: {
    key: string
    value: Song
  }
}

const DB_NAME = 'de-ouvido'
/**
 * Versão do banco. 1: tentativas e ajustes (M1). 2: músicas (M3).
 * Uma versão nova só acrescenta: o que já está gravado nunca é mexido.
 */
export const DB_VERSION = 2
const SETTINGS_KEY = 'main'

/**
 * - `blocked`: outra aba do app, de uma versão anterior, está com o banco
 *   aberto; a abertura fica esperando até ela ser fechada.
 * - `stale`: outra aba abriu uma versão mais nova do app e precisou atualizar
 *   o banco; esta aba fechou a conexão e não grava mais nada.
 */
export type DatabaseEvent = 'blocked' | 'stale'

let dbPromise: Promise<IDBPDatabase<DeOuvidoSchema>> | null = null
let stale = false
let eventListener: (event: DatabaseEvent) => void = () => {}

/** Um ouvinte só: o estado em memória (store.ts), que avisa as telas. */
export function onDatabaseEvent(listener: (event: DatabaseEvent) => void): void {
  eventListener = listener
}

function database(): Promise<IDBPDatabase<DeOuvidoSchema>> {
  if (stale) return Promise.reject(new Error('O banco foi atualizado por outra aba.'))
  dbPromise ??= openDB<DeOuvidoSchema>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
        attempts.createIndex('at', 'at')
        attempts.createIndex('sessionId', 'sessionId')
        db.createObjectStore('settings')
      }
      if (oldVersion < 2) {
        db.createObjectStore('songs', { keyPath: 'id' })
      }
    },
    blocked() {
      eventListener('blocked')
    },
    blocking(_currentVersion, _blockedVersion, event) {
      // Sem fechar na hora, a aba com a versão nova do app ficaria esperando para sempre.
      stale = true
      dbPromise = null
      ;(event.target as IDBDatabase | null)?.close()
      eventListener('stale')
    },
    terminated() {
      dbPromise = null
    },
  })
  return dbPromise
}

/** Fecha a conexão. Usado nos testes, para reabrir o banco como numa nova visita. */
export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return
  const pending = dbPromise
  dbPromise = null
  const db = await pending
  db.close()
}

/** Só para os testes: volta a aceitar conexões depois de um `stale`. */
export function resetDatabaseState(): void {
  stale = false
}

// ---------------------------------------------------------------------------
// Tentativas: só inclusão
// ---------------------------------------------------------------------------

export async function insertAttempts(attempts: readonly Attempt[]): Promise<void> {
  if (attempts.length === 0) return
  const db = await database()
  const tx = db.transaction('attempts', 'readwrite')
  await Promise.all([...attempts.map((attempt) => tx.store.add(attempt)), tx.done])
}

/** Todas as tentativas, da mais antiga para a mais nova. */
export async function readAttempts(): Promise<Attempt[]> {
  const db = await database()
  return db.getAllFromIndex('attempts', 'at')
}

/**
 * Apaga tudo: as tentativas, as músicas e os ajustes. É a única operação que
 * remove tentativas, e só roda por pedido explícito do usuário (Ajustes →
 * Limpar tudo).
 */
export async function eraseEverything(): Promise<void> {
  const db = await database()
  const tx = db.transaction(['attempts', 'settings', 'songs'], 'readwrite')
  await Promise.all([
    tx.objectStore('attempts').clear(),
    tx.objectStore('settings').clear(),
    tx.objectStore('songs').clear(),
    tx.done,
  ])
}

// ---------------------------------------------------------------------------
// Músicas
// ---------------------------------------------------------------------------

export async function readSongs(): Promise<Song[]> {
  const db = await database()
  return db.getAll('songs')
}

/** Grava as músicas dadas; a que já existe com o mesmo identificador é substituída. */
export async function writeSongs(songs: readonly Song[]): Promise<void> {
  if (songs.length === 0) return
  const db = await database()
  const tx = db.transaction('songs', 'readwrite')
  await Promise.all([...songs.map((song) => tx.store.put(song)), tx.done])
}

export async function deleteSong(id: string): Promise<void> {
  const db = await database()
  await db.delete('songs', id)
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

export const DEFAULT_SETTINGS: Settings = {
  level: { flash: 1, degrees: 1, key: 1, sequence: 1, next: 1 },
  preferredKeys: [...DEFAULT_PREFERRED_KEYS],
  tuning: [...STANDARD_TUNING],
  showAs: 'degrees',
  bassVolume: 0.8,
  tapLatencyMs: -150,
  timbre: DEFAULT_TIMBRE,
  advanceAccuracy: 0.8,
  hideCount: false,
}

const MODULE_IDS: readonly ModuleId[] = ['flash', 'degrees', 'key', 'sequence', 'next']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLevel(value: unknown): value is Level {
  return value === 1 || value === 2 || value === 3 || value === 4
}

function isKey(value: unknown): value is Key {
  return (
    isRecord(value) &&
    typeof value.tonic === 'number' &&
    Number.isInteger(value.tonic) &&
    value.tonic >= 0 &&
    value.tonic <= 11 &&
    (value.mode === 'major' || value.mode === 'minor')
  )
}

function numberBetween(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback
}

/**
 * Junta o que está gravado, ou o que veio de um backup, com os valores de
 * fábrica, campo a campo. Campo ausente ou inválido fica com o valor de
 * fábrica: um arquivo editado à mão não pode deixar o app sem abrir.
 */
export function mergeSettings(stored: unknown): Settings {
  const source = isRecord(stored) ? stored : {}

  const level = { ...DEFAULT_SETTINGS.level }
  const storedLevel = isRecord(source.level) ? source.level : {}
  for (const module of MODULE_IDS) {
    const value = storedLevel[module]
    if (isLevel(value)) level[module] = value
  }

  const keys = Array.isArray(source.preferredKeys)
    ? source.preferredKeys.filter(isKey).map((key): Key => ({ tonic: key.tonic, mode: key.mode }))
    : []
  // Quatro cordas, cada uma como nota MIDI.
  const tuning =
    Array.isArray(source.tuning) &&
    source.tuning.length === DEFAULT_SETTINGS.tuning.length &&
    source.tuning.every((note) => typeof note === 'number' && Number.isInteger(note) && note >= 0 && note <= 127)
      ? (source.tuning as number[])
      : DEFAULT_SETTINGS.tuning

  return {
    level,
    preferredKeys: keys.length > 0 ? keys : [...DEFAULT_SETTINGS.preferredKeys],
    tuning: [...tuning],
    showAs: source.showAs === 'names' || source.showAs === 'degrees' ? source.showAs : DEFAULT_SETTINGS.showAs,
    bassVolume: numberBetween(source.bassVolume, 0, 1, DEFAULT_SETTINGS.bassVolume),
    tapLatencyMs: numberBetween(source.tapLatencyMs, -2000, 2000, DEFAULT_SETTINGS.tapLatencyMs),
    timbre:
      typeof source.timbre === 'string' && Object.hasOwn(CAVAQUINHO_TIMBRES, source.timbre)
        ? (source.timbre as TimbreId)
        : DEFAULT_SETTINGS.timbre,
    // Maior que zero: com 0 a regra de avanço perderia o sentido.
    advanceAccuracy: numberBetween(source.advanceAccuracy, 0.01, 1, DEFAULT_SETTINGS.advanceAccuracy),
    hideCount: typeof source.hideCount === 'boolean' ? source.hideCount : DEFAULT_SETTINGS.hideCount,
  }
}

export async function readSettings(): Promise<Settings> {
  const db = await database()
  return mergeSettings(await db.get('settings', SETTINGS_KEY))
}

export async function writeSettings(settings: Settings): Promise<void> {
  const db = await database()
  await db.put('settings', settings, SETTINGS_KEY)
}
