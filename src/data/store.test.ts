import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseBackup } from './backup.ts'
import { DEFAULT_SETTINGS, closeDatabase, readAttempts, readSettings } from './db.ts'
import { eraseAllData, exportBackup, importBackup, loadStoredData, newAttempt, recordAttempts, updateSettings } from './store.ts'
import type { Attempt } from './types.ts'

function fields(overrides: Partial<Attempt> = {}): Omit<Attempt, 'id' | 'at'> {
  return {
    sessionId: 's1',
    module: 'degrees',
    source: 'synth',
    key: { tonic: 2, mode: 'major' },
    level: 2,
    expected: 'IV',
    answered: 'IIm',
    correct: false,
    errorKind: 'same-function',
    responseMs: 30_000,
    replays: 1,
    hints: 0,
    kind: 'degree',
    ...overrides,
  }
}

/** Espera as gravações pendentes: lê o banco, que atende os pedidos em ordem. */
async function settled(): Promise<Attempt[]> {
  return readAttempts()
}

describe('exportar, limpar e importar restaura tudo (aceite do M2), pelo caminho que as telas usam', () => {
  it('tentativas e ajustes voltam iguais, no app e no banco', async () => {
    await loadStoredData()
    const first = newAttempt(fields())
    const second = newAttempt(fields({ module: 'key', kind: undefined, expected: 'D:major', answered: 'B:minor', errorKind: 'relative' }))
    const third = newAttempt(fields({ module: 'flash', kind: 'prepares', expected: 'VI7', answered: 'VI7', correct: true, errorKind: undefined }))
    recordAttempts([first, second])
    recordAttempts([third])
    updateSettings({ bassVolume: 0.35, timbre: 'dry', advanceAccuracy: 0.9, level: { ...DEFAULT_SETTINGS.level, degrees: 3 } })
    const before = await settled()
    expect(before).toHaveLength(3)

    // Exportar: o texto que vai para o arquivo.
    const exported = exportBackup()
    const file = JSON.stringify(exported)
    expect(exported.attempts).toHaveLength(3)
    expect(exported.settings.bassVolume).toBe(0.35)

    // Limpar tudo.
    await eraseAllData()
    expect(exportBackup().attempts).toEqual([])
    expect(exportBackup().settings).toEqual(DEFAULT_SETTINGS)
    expect(await readAttempts()).toEqual([])
    expect(await readSettings()).toEqual(DEFAULT_SETTINGS)

    // Importar o arquivo.
    const parsed = parseBackup(file)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.skipped).toBe(0)
    expect(await importBackup(parsed.backup)).toEqual({ added: 3, alreadyThere: 0 })

    // No app…
    expect(exportBackup().attempts).toEqual(exported.attempts)
    expect(exportBackup().settings).toEqual(exported.settings)
    // …e no banco, depois de fechar e reabrir, como numa nova visita.
    await closeDatabase()
    expect(await readAttempts()).toEqual(before)
    expect(await readSettings()).toEqual(exported.settings)
  })

  it('importar de novo não duplica; tentativa repetida dentro do arquivo entra uma vez', async () => {
    const current = exportBackup()
    expect(await importBackup(current)).toEqual({ added: 0, alreadyThere: 3 })

    const extra = newAttempt(fields({ sessionId: 's2' }))
    const withRepeats = { ...current, attempts: [...current.attempts, extra, extra] }
    expect(await importBackup(withRepeats)).toEqual({ added: 1, alreadyThere: 4 })
    expect(exportBackup().attempts).toHaveLength(4)
    expect(await readAttempts()).toHaveLength(4)
  })

  it('importar soma ao que já existe e deixa tudo em ordem de horário', async () => {
    const older = { ...newAttempt(fields({ sessionId: 's0' })), at: '2020-01-01T10:00:00.000Z' }
    await importBackup({ ...exportBackup(), attempts: [older] })
    const all = exportBackup().attempts
    expect(all).toHaveLength(5)
    expect(all[0]).toEqual(older)
    expect(all.map((attempt) => attempt.at)).toEqual([...all.map((attempt) => attempt.at)].sort())
  })
})
