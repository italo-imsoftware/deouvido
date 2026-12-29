/** Banco local (IndexedDB) e as operações sobre ele. */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { CAVAQUINHO_TIMBRES, DEFAULT_TIMBRE, type TimbreId } from '../audio/pluck.ts'
import { DEFAULT_PREFERRED_KEYS, STANDARD_TUNING, type Key, type Level } from '../theory/index.ts'
import type { Attempt, ModuleId, Settings } from './types.ts'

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

/**
 * Apaga tudo: as tentativas e os ajustes. É a única operação que remove
 * tentativas, e só roda por pedido explícito do usuário (Ajustes → Limpar tudo).
 */
export async function eraseEverything(): Promise<void> {
  const db = await database()
  const tx = db.transaction(['attempts', 'settings'], 'readwrite')
  await Promise.all([tx.objectStore('attempts').clear(), tx.objectStore('settings').clear(), tx.done])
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
