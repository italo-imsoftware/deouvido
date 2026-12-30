import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  closeDatabase,
  deleteSong,
  eraseEverything,
  insertAttempts,
  mergeSettings,
  readAttempts,
  readSettings,
  readSongs,
  writeSettings,
  writeSongs,
} from './db.ts'
import { lastSessionOf, summarizeSessions } from './sessions.ts'
import type { Attempt, Song } from './types.ts'

let counter = 0

function attempt(fields: Partial<Attempt> = {}): Attempt {
  counter += 1
  return {
    id: `a${counter}`,
    at: new Date(Date.UTC(2026, 11, 28, 12, 0, counter)).toISOString(),
    sessionId: 's1',
    module: 'flash',
    source: 'synth',
    key: { tonic: 9, mode: 'major' },
    level: 1,
    expected: 'IV',
    answered: 'IV',
    correct: true,
    responseMs: 1200,
    replays: 0,
    hints: 0,
    kind: 'degree-to-chord',
    ...fields,
  }
}

describe('registro de tentativas', () => {
  it('começa vazio', async () => {
    expect(await readAttempts()).toEqual([])
  })

  it('as tentativas continuam gravadas depois de fechar e reabrir o banco', async () => {
    const first = attempt()
    const second = attempt({ expected: 'V7', answered: 'IV', correct: false, errorKind: 'other' })
    await insertAttempts([first, second])

    await closeDatabase()

    expect(await readAttempts()).toEqual([first, second])
  })

  it('devolve em ordem de horário, não de inclusão', async () => {
    const late = attempt({ at: '2027-01-02T10:00:00.000Z' })
    const early = attempt({ at: '2025-01-01T10:00:00.000Z' })
    await insertAttempts([late])
    await insertAttempts([early])

    const all = await readAttempts()
    expect(all[0].id).toBe(early.id)
    expect(all[all.length - 1].id).toBe(late.id)
  })

  it('é só de inclusão: não regrava uma tentativa que já existe', async () => {
    const original = attempt()
    await insertAttempts([original])
    await expect(insertAttempts([{ ...original, correct: false }])).rejects.toThrow()

    const stored = (await readAttempts()).find((item) => item.id === original.id)
    expect(stored).toEqual(original)
  })

  it('aceita lista vazia', async () => {
    const before = (await readAttempts()).length
    await insertAttempts([])
    expect((await readAttempts()).length).toBe(before)
  })
})

describe('músicas', () => {
  const song = (fields: Partial<Song> = {}): Song => ({
    id: 'm1',
    title: 'Exemplo',
    videoId: 'M7lc1UVf-VE',
    sections: [],
    verified: false,
    playable: 'unknown',
    ...fields,
  })

  it('começa sem músicas', async () => {
    expect(await readSongs()).toEqual([])
  })

  it('as músicas continuam gravadas depois de fechar e reabrir o banco', async () => {
    const first = song()
    const second = song({
      id: 'm2',
      title: 'Outra',
      artist: 'Fulano',
      key: { tonic: 9, mode: 'minor' },
      excerpt: { start: 30 },
      sections: [{ id: 'a', name: 'Parte A', chords: [{ degree: 'Im' }, { degree: 'V7', t: 12.5 }] }],
      verified: true,
    })
    await writeSongs([first, second])
    await closeDatabase()
    expect((await readSongs()).sort((a, b) => a.id.localeCompare(b.id))).toEqual([first, second])
  })

  it('gravar de novo a mesma música substitui a anterior', async () => {
    await writeSongs([song({ title: 'Título corrigido', key: { tonic: 2, mode: 'major' } })])
    const stored = (await readSongs()).find((item) => item.id === 'm1')
    expect(stored).toEqual(song({ title: 'Título corrigido', key: { tonic: 2, mode: 'major' } }))
    expect(await readSongs()).toHaveLength(2)
  })

  it('apaga uma música sem mexer nas outras nem nas tentativas', async () => {
    const attemptsBefore = await readAttempts()
    await deleteSong('m1')
    expect((await readSongs()).map((item) => item.id)).toEqual(['m2'])
    await deleteSong('não-existe')
    expect(await readSongs()).toHaveLength(1)
    expect(await readAttempts()).toEqual(attemptsBefore)
  })

  it('"limpar tudo" leva as músicas junto', async () => {
    await writeSettings({ ...DEFAULT_SETTINGS, bassVolume: 0.1 })
    await eraseEverything()
    expect(await readSongs()).toEqual([])
    expect(await readAttempts()).toEqual([])
    expect(await readSettings()).toEqual(DEFAULT_SETTINGS)
  })
})

describe('ajustes', () => {
  it('sem nada gravado, valem os de fábrica', async () => {
    expect(await readSettings()).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.tuning).toEqual([62, 67, 71, 74])
    expect(DEFAULT_SETTINGS.tapLatencyMs).toBe(-150)
    expect(DEFAULT_SETTINGS.preferredKeys).toHaveLength(10)
    expect(DEFAULT_SETTINGS.timbre).toBe('bright')
    expect(DEFAULT_SETTINGS.advanceAccuracy).toBe(0.8)
    expect(DEFAULT_SETTINGS.hideCount).toBe(false)
  })

  it('grava e lê de volta depois de reabrir', async () => {
    const changed = { ...DEFAULT_SETTINGS, bassVolume: 0.4, level: { ...DEFAULT_SETTINGS.level, flash: 3 as const } }
    await writeSettings(changed)
    await closeDatabase()
    expect(await readSettings()).toEqual(changed)
  })

  it('completa com os valores de fábrica os campos que faltam', () => {
    const merged = mergeSettings({ bassVolume: 0.2, level: { flash: 2 } as never, preferredKeys: [] })
    expect(merged.bassVolume).toBe(0.2)
    expect(merged.level).toEqual({ ...DEFAULT_SETTINGS.level, flash: 2 })
    expect(merged.preferredKeys).toEqual(DEFAULT_SETTINGS.preferredKeys)
    expect(merged.tuning).toEqual(DEFAULT_SETTINGS.tuning)
  })

  it('ajustes gravados antes de existir o timbre, ou com timbre desconhecido, usam o de fábrica', () => {
    expect(mergeSettings({ bassVolume: 0.5 }).timbre).toBe('bright')
    expect(mergeSettings({ timbre: 'nylon' as never }).timbre).toBe('bright')
    expect(mergeSettings({ timbre: 'dry' }).timbre).toBe('dry')
  })

  it('afinação, exibição e volumes inválidos voltam ao de fábrica', () => {
    expect(mergeSettings({ tuning: [62, 67, 71, 76] }).tuning).toEqual([62, 67, 71, 76])
    expect(mergeSettings({ tuning: [62, 67, 71] }).tuning).toEqual(DEFAULT_SETTINGS.tuning)
    expect(mergeSettings({ tuning: [62, 67, 71, 'ré'] }).tuning).toEqual(DEFAULT_SETTINGS.tuning)
    expect(mergeSettings({ showAs: 'names' }).showAs).toBe('names')
    expect(mergeSettings({ showAs: 'cifras' }).showAs).toBe('degrees')
    expect(mergeSettings({ bassVolume: 0 }).bassVolume).toBe(0)
    expect(mergeSettings({ bassVolume: 1.5 }).bassVolume).toBe(0.8)
    expect(mergeSettings({ tapLatencyMs: 40 }).tapLatencyMs).toBe(40)
    expect(mergeSettings({ tapLatencyMs: Number.NaN }).tapLatencyMs).toBe(-150)
    expect(mergeSettings({ timbre: 'toString' }).timbre).toBe('bright')
    expect(mergeSettings({ level: { flash: 4, degrees: 0, key: 2.5 } }).level).toEqual({ ...DEFAULT_SETTINGS.level, flash: 4 })
    for (const odd of [undefined, null, 'x', 7, []]) expect(mergeSettings(odd)).toEqual(DEFAULT_SETTINGS)
  })

  it('o que devolve não compartilha listas com os valores de fábrica', () => {
    const merged = mergeSettings(undefined)
    merged.tuning.push(0)
    merged.preferredKeys.pop()
    expect(DEFAULT_SETTINGS.tuning).toEqual([62, 67, 71, 74])
    expect(DEFAULT_SETTINGS.preferredKeys).toHaveLength(10)
  })

  it('"esconder o número de acordes" só aceita sim ou não', () => {
    expect(mergeSettings({ hideCount: true }).hideCount).toBe(true)
    expect(mergeSettings({ hideCount: 'sim' as never }).hideCount).toBe(false)
    expect(mergeSettings({ bassVolume: 0.5 }).hideCount).toBe(false)
  })

  it('acerto para subir de nível fora da faixa volta ao de fábrica', () => {
    expect(mergeSettings({ advanceAccuracy: 0.9 }).advanceAccuracy).toBe(0.9)
    expect(mergeSettings({ advanceAccuracy: 0 }).advanceAccuracy).toBe(0.8)
    expect(mergeSettings({ advanceAccuracy: 80 }).advanceAccuracy).toBe(0.8)
    expect(mergeSettings({ advanceAccuracy: 'alto' as never }).advanceAccuracy).toBe(0.8)
  })
})

describe('resumo de sessões', () => {
  it('agrupa por sessão, da mais recente para a mais antiga', () => {
    const items = [
      attempt({ sessionId: 'old', at: '2026-12-01T10:00:00.000Z' }),
      attempt({ sessionId: 'old', at: '2026-12-01T10:00:05.000Z', correct: false }),
      attempt({ sessionId: 'new', at: '2026-12-02T09:00:00.000Z', module: 'degrees', kind: 'degree', level: 2 }),
    ]
    const sessions = summarizeSessions(items)

    expect(sessions.map((session) => session.sessionId)).toEqual(['new', 'old'])
    expect(sessions[1]).toMatchObject({
      module: 'flash',
      total: 2,
      correct: 1,
      startedAt: '2026-12-01T10:00:00.000Z',
      endedAt: '2026-12-01T10:00:05.000Z',
    })
    expect(sessions[0]).toMatchObject({ module: 'degrees', kind: 'degree', level: 2, total: 1, correct: 1 })
  })

  it('conta as respostas dadas com música real', () => {
    const sessions = summarizeSessions([
      attempt({ sessionId: 'real', module: 'key', source: 'song', songId: 'm1', at: '2026-12-03T10:00:00.000Z' }),
      attempt({ sessionId: 'real', module: 'key', source: 'song', songId: 'm2', at: '2026-12-03T10:01:00.000Z' }),
      attempt({ sessionId: 'real', module: 'key', at: '2026-12-03T10:02:00.000Z' }),
      attempt({ sessionId: 'sint', module: 'key', at: '2026-12-02T10:00:00.000Z' }),
    ])
    expect(sessions.map((session) => [session.sessionId, session.total, session.withSong])).toEqual([
      ['real', 3, 2],
      ['sint', 1, 0],
    ])
  })

  it('acha a última sessão de cada módulo', () => {
    const sessions = summarizeSessions([
      attempt({ sessionId: 'f1', at: '2026-12-01T10:00:00.000Z' }),
      attempt({ sessionId: 'f2', at: '2026-12-03T10:00:00.000Z' }),
      attempt({ sessionId: 'd1', at: '2026-12-02T10:00:00.000Z', module: 'degrees' }),
    ])
    expect(lastSessionOf(sessions, 'flash')?.sessionId).toBe('f2')
    expect(lastSessionOf(sessions, 'degrees')?.sessionId).toBe('d1')
    expect(lastSessionOf(sessions, 'key')).toBeUndefined()
  })

  it('sem tentativas, sem sessões', () => {
    expect(summarizeSessions([])).toEqual([])
  })
})
