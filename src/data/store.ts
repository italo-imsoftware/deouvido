/**
 * Estado em memória das tentativas e dos ajustes, espelhado no IndexedDB.
 * As telas leem daqui; cada resposta é gravada na hora, para não se perder se
 * o app for fechado no meio de uma sessão.
 */

import { useSyncExternalStore } from 'react'
import { DEFAULT_SETTINGS, insertAttempts, readAttempts, readSettings, writeSettings } from './db.ts'
import type { Attempt, Settings } from './types.ts'

/** `unavailable`: o navegador não deixou usar o armazenamento; nada é gravado. */
export type StorageStatus = 'loading' | 'ready' | 'unavailable'

let attempts: readonly Attempt[] = []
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

/** Lê o que está gravado. Chamado uma vez, na abertura do app. */
export async function loadStoredData(): Promise<void> {
  try {
    const [storedAttempts, storedSettings] = await Promise.all([readAttempts(), readSettings()])
    // Preserva o que tiver sido respondido enquanto a leitura não terminava.
    const known = new Set(storedAttempts.map((attempt) => attempt.id))
    attempts = [...storedAttempts, ...attempts.filter((attempt) => !known.has(attempt.id))]
    settings = storedSettings
    status = 'ready'
  } catch {
    status = 'unavailable'
  }
  notify()
}

/** Pede ao navegador para não apagar os dados sob pressão de espaço (SPEC 10.5). */
function requestPersistence(): void {
  if (askedForPersistence) return
  askedForPersistence = true
  void navigator.storage?.persist?.().catch(() => false)
}

/** Preenche identificador e horário de uma tentativa nova. */
export function newAttempt(fields: Omit<Attempt, 'id' | 'at'>): Attempt {
  return { ...fields, id: crypto.randomUUID(), at: new Date().toISOString() }
}

/** Inclui tentativas no registro. Nunca altera nem remove as anteriores. */
export function recordAttempts(items: readonly Attempt[]): void {
  if (items.length === 0) return
  attempts = [...attempts, ...items]
  notify()
  requestPersistence()
  insertAttempts(items).catch(() => {
    status = 'unavailable'
    notify()
  })
}

export function updateSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch }
  notify()
  writeSettings(settings).catch(() => {
    status = 'unavailable'
    notify()
  })
}

export function useAttempts(): readonly Attempt[] {
  return useSyncExternalStore(subscribe, () => attempts)
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => settings)
}

export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribe, () => status)
}
