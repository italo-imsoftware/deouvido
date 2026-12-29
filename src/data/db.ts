/** Banco local (IndexedDB) e as operações sobre ele. */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { CAVAQUINHO_TIMBRES, DEFAULT_TIMBRE } from '../audio/pluck.ts'
import { DEFAULT_PREFERRED_KEYS, STANDARD_TUNING } from '../theory/index.ts'
import type { Attempt, Settings } from './types.ts'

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
}

const DB_NAME = 'de-ouvido'
const SETTINGS_KEY = 'main'

let dbPromise: Promise<IDBPDatabase<DeOuvidoSchema>> | null = null

function database(): Promise<IDBPDatabase<DeOuvidoSchema>> {
  dbPromise ??= openDB<DeOuvidoSchema>(DB_NAME, 1, {
    upgrade(db) {
      const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
      attempts.createIndex('at', 'at')
      attempts.createIndex('sessionId', 'sessionId')
      db.createObjectStore('settings')
    },
  })
  return dbPromise
}

/** Fecha a conexão. Usado nos testes, para reabrir o banco como numa nova visita. */
export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return
  const db = await dbPromise
  db.close()
  dbPromise = null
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
}

/** Junta o que está gravado com os valores de fábrica, campo a campo. */
export function mergeSettings(stored: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    level: { ...DEFAULT_SETTINGS.level, ...stored?.level },
    preferredKeys: stored?.preferredKeys?.length ? stored.preferredKeys : DEFAULT_SETTINGS.preferredKeys,
    timbre: stored?.timbre && stored.timbre in CAVAQUINHO_TIMBRES ? stored.timbre : DEFAULT_SETTINGS.timbre,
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
