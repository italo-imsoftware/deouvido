/**
 * Backup (SPEC, seção 10.5): tudo o que o app guarda, num arquivo JSON.
 * Hoje são as tentativas e os ajustes; as músicas entram quando existirem.
 */

import { mergeSettings } from './db.ts'
import type { Attempt, Settings } from './types.ts'

export const BACKUP_FORMAT = 'de-ouvido-backup'
export const BACKUP_VERSION = 1

export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  /** ISO 8601. */
  exportedAt: string
  attempts: Attempt[]
  settings: Settings
}

export function createBackup(attempts: readonly Attempt[], settings: Settings, now: Date = new Date()): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    attempts: [...attempts],
    settings,
  }
}

/** "de-ouvido-backup-2026-12-29.json", com a data local. */
export function backupFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${BACKUP_FORMAT}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

const MODULES: readonly string[] = ['flash', 'degrees', 'key', 'sequence', 'next']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIntegerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function countOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

/**
 * Lê uma tentativa do arquivo. Devolve `null` quando falta o mínimo para ela
 * entrar no registro e nas estatísticas: o arquivo vem de fora do app e pode
 * ter sido editado à mão.
 */
function readAttempt(value: unknown): Attempt | null {
  if (!isRecord(value)) return null
  const key = value.key
  const valid =
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.at === 'string' &&
    !Number.isNaN(Date.parse(value.at)) &&
    typeof value.sessionId === 'string' &&
    typeof value.module === 'string' &&
    MODULES.includes(value.module) &&
    isRecord(key) &&
    isIntegerBetween(key.tonic, 0, 11) &&
    (key.mode === 'major' || key.mode === 'minor') &&
    isIntegerBetween(value.level, 1, 4) &&
    typeof value.expected === 'string' &&
    (typeof value.answered === 'string' || value.answered === null) &&
    typeof value.correct === 'boolean' &&
    typeof value.responseMs === 'number' &&
    Number.isFinite(value.responseMs) &&
    value.responseMs >= 0
  if (!valid) return null
  return {
    ...(value as unknown as Attempt),
    // As estatísticas ordenam pelo texto do horário: fica sempre no mesmo formato.
    at: new Date(value.at as string).toISOString(),
    source: value.source === 'song' ? 'song' : 'synth',
    replays: countOf(value.replays),
    hints: countOf(value.hints),
  }
}

export type ParsedBackup =
  | { ok: true; backup: Backup; /** Tentativas do arquivo que não puderam ser lidas. */ skipped: number }
  | { ok: false; error: string }

/** Lê o texto de um arquivo de backup. Entradas ilegíveis são puladas e contadas. */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' }
  }
  if (!isRecord(data) || data.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'Este arquivo não é um backup do De Ouvido.' }
  }
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    return { ok: false, error: 'Este backup foi feito por uma versão mais nova do app. Atualize o app e tente de novo.' }
  }
  if (!Array.isArray(data.attempts)) {
    return { ok: false, error: 'O backup não traz a lista de tentativas.' }
  }

  const attempts = data.attempts.map(readAttempt).filter((attempt) => attempt !== null)
  return {
    ok: true,
    skipped: data.attempts.length - attempts.length,
    backup: {
      format: BACKUP_FORMAT,
      version: data.version,
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
      attempts,
      // Ajustes ausentes ou incompletos são completados com os de fábrica.
      settings: mergeSettings(data.settings),
    },
  }
}
