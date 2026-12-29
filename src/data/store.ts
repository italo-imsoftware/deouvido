/**
 * Estado em memória das tentativas e dos ajustes, espelhado no IndexedDB.
 * As telas leem daqui; cada resposta é gravada na hora, para não se perder se
 * o app for fechado no meio de uma sessão.
 */

import { useSyncExternalStore } from 'react'
import { createBackup, type Backup } from './backup.ts'
import { DEFAULT_SETTINGS, eraseEverything, insertAttempts, readAttempts, readSettings, writeSettings } from './db.ts'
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

/** Tudo o que está gravado, pronto para virar arquivo. */
export function exportBackup(): Backup {
  return createBackup(attempts, settings)
}

/**
 * Traz um backup para dentro do app. As tentativas se somam às que já existem
 * (as repetidas, pelo identificador, são ignoradas); os ajustes passam a ser os
 * do arquivo. Devolve quantas tentativas eram novas.
 */
export async function importBackup(backup: Backup): Promise<{ added: number; alreadyThere: number }> {
  // Repetidas, no arquivo ou em relação ao que já está no app, entram uma vez só.
  const known = new Set(attempts.map((attempt) => attempt.id))
  const fresh: Attempt[] = []
  for (const attempt of backup.attempts) {
    if (known.has(attempt.id)) continue
    known.add(attempt.id)
    fresh.push(attempt)
  }
  await insertAttempts(fresh)
  await writeSettings(backup.settings)
  attempts = [...attempts, ...fresh].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
  settings = backup.settings
  notify()
  return { added: fresh.length, alreadyThere: backup.attempts.length - fresh.length }
}

/** Apaga todas as tentativas e volta os ajustes de fábrica. Não tem volta. */
export async function eraseAllData(): Promise<void> {
  await eraseEverything()
  attempts = []
  settings = DEFAULT_SETTINGS
  notify()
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
