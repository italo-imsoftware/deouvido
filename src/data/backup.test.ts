import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT, BACKUP_VERSION, backupFileName, createBackup, parseBackup } from './backup.ts'
import {
  DEFAULT_SETTINGS,
  closeDatabase,
  eraseEverything,
  insertAttempts,
  readAttempts,
  readSettings,
  readSongs,
  writeSettings,
  writeSongs,
} from './db.ts'
import type { Attempt, Settings, Song } from './types.ts'

let counter = 0

function attempt(fields: Partial<Attempt> = {}): Attempt {
  counter += 1
  return {
    id: `b${counter}`,
    at: new Date(Date.UTC(2026, 11, 29, 12, 0, counter)).toISOString(),
    sessionId: 's1',
    module: 'degrees',
    source: 'synth',
    key: { tonic: 7, mode: 'major' },
    level: 2,
    expected: 'IV',
    answered: 'IIm',
    correct: false,
    errorKind: 'same-function',
    responseMs: 41_000,
    replays: 2,
    hints: 1,
    kind: 'degree',
    ...fields,
  }
}

const SONGS: Song[] = [
  {
    id: 'com-gabarito',
    title: 'Exemplo',
    artist: 'Fulano',
    videoId: 'M7lc1UVf-VE',
    key: { tonic: 2, mode: 'major' },
    excerpt: { start: 45 },
    sections: [{ id: 'refrao', name: 'Refrão', chords: [{ degree: 'I' }, { degree: 'VIm' }, { degree: 'IIm' }, { degree: 'V7' }] }],
    verified: true,
    source: 'cifra',
    playable: 'ok',
    playableAt: '2026-12-29T12:00:00.000Z',
    addedAt: '2026-12-28T12:00:00.000Z',
  },
  { id: 'sem-gabarito', title: 'Outra', videoId: 'aqz-KE-bpKQ', sections: [], verified: false, playable: 'unknown' },
]

const SETTINGS: Settings = {
  ...DEFAULT_SETTINGS,
  level: { ...DEFAULT_SETTINGS.level, flash: 3, degrees: 2 },
  preferredKeys: [{ tonic: 7, mode: 'major' }, { tonic: 9, mode: 'minor' }],
  bassVolume: 0.55,
  timbre: 'dry',
}

describe('arquivo de backup', () => {
  it('leva tentativas, músicas e ajustes, com formato e versão', () => {
    const attempts = [attempt(), attempt({ correct: true, answered: 'IV', errorKind: undefined })]
    const backup = createBackup({ attempts, songs: SONGS, settings: SETTINGS }, new Date(2026, 11, 29, 9, 30))
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.attempts).toEqual(attempts)
    expect(backup.songs).toEqual(SONGS)
    expect(backup.settings).toEqual(SETTINGS)
    expect(Date.parse(backup.exportedAt)).not.toBeNaN()
  })

  it('o nome do arquivo traz a data local', () => {
    expect(backupFileName(new Date(2026, 11, 29, 23, 59))).toBe('de-ouvido-backup-2026-12-29.json')
    expect(backupFileName(new Date(2027, 0, 5, 8, 0))).toBe('de-ouvido-backup-2027-01-05.json')
  })

  it('ida e volta pelo texto do arquivo', () => {
    const backup = createBackup({ attempts: [attempt(), attempt()], songs: SONGS, settings: SETTINGS })
    const parsed = parseBackup(JSON.stringify(backup))
    expect(parsed).toEqual({ ok: true, skipped: 0, skippedSongs: 0, backup })
  })

  it('recusa o que não é backup do app', () => {
    expect(parseBackup('isto não é json')).toEqual({ ok: false, error: 'O arquivo não é um JSON válido.' })
    expect(parseBackup('[1, 2, 3]')).toMatchObject({ ok: false, error: 'Este arquivo não é um backup do De Ouvido.' })
    expect(parseBackup('{"pack":"pacote-01","songs":[]}')).toMatchObject({ ok: false })
    expect(parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1 }))).toMatchObject({
      ok: false,
      error: 'O backup não traz a lista de tentativas.',
    })
  })

  it('recusa backup de versão mais nova que o app', () => {
    const newer = { ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), version: BACKUP_VERSION + 1 }
    expect(parseBackup(JSON.stringify(newer))).toMatchObject({ ok: false, error: expect.stringContaining('versão mais nova') })
  })

  it('pula tentativas ilegíveis e diz quantas foram', () => {
    const good = attempt()
    const file = { ...createBackup({ attempts: [good], songs: [], settings: SETTINGS }), attempts: [good, { id: 'x' }, null, { ...good, id: '', at: 'ontem' }] }
    const parsed = parseBackup(JSON.stringify(file))
    expect(parsed).toMatchObject({ ok: true, skipped: 3 })
    expect(parsed.ok && parsed.backup.attempts).toEqual([good])
  })

  it('recusa tentativa com tom, nível ou tempo fora do que o app usa', () => {
    const good = attempt()
    const bad = [
      { ...good, id: 'k1', key: { tonic: 12, mode: 'major' } },
      { ...good, id: 'k2', key: { tonic: 2.5, mode: 'major' } },
      { ...good, id: 'k3', key: { tonic: 2, mode: 'dorian' } },
      { ...good, id: 'l1', level: 0 },
      { ...good, id: 'l2', level: 5 },
      { ...good, id: 'm1', module: 'karaoke' },
      { ...good, id: 'r1', responseMs: -1 },
      { ...good, id: 'r2', responseMs: null },
      { ...good, id: 'a1', answered: 7 },
      { ...good, id: 'c1', correct: 'sim' },
    ]
    const parsed = parseBackup(JSON.stringify({ ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), attempts: [good, ...bad] }))
    expect(parsed).toMatchObject({ ok: true, skipped: bad.length })
    expect(parsed.ok && parsed.backup.attempts).toEqual([good])
  })

  it('completa o que falta numa tentativa e deixa o horário no formato do app', () => {
    const { source: _source, replays: _replays, hints: _hints, ...partial } = attempt({ at: '2026-12-29T09:30:00-03:00' })
    const parsed = parseBackup(JSON.stringify({ ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), attempts: [partial] }))
    expect(parsed.ok && parsed.backup.attempts).toEqual([
      { ...partial, at: '2026-12-29T12:30:00.000Z', source: 'synth', replays: 0, hints: 0 },
    ])
  })

  it('ajustes inválidos no arquivo voltam ao valor de fábrica, um a um', () => {
    const settings = {
      level: { flash: 9, degrees: 3, key: 'alto' },
      preferredKeys: [{ tonic: 7, mode: 'major' }, { tonic: 40, mode: 'major' }, 'Am'],
      tuning: 'DGBD',
      showAs: 'cifras',
      bassVolume: 3,
      tapLatencyMs: 'rápido',
      timbre: 'constructor',
      advanceAccuracy: -1,
    }
    const parsed = parseBackup(JSON.stringify({ ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), settings }))
    expect(parsed.ok && parsed.backup.settings).toEqual({
      ...DEFAULT_SETTINGS,
      level: { ...DEFAULT_SETTINGS.level, degrees: 3 },
      preferredKeys: [{ tonic: 7, mode: 'major' }],
    })
    for (const odd of [null, 'ajustes', 42, []]) {
      const other = parseBackup(JSON.stringify({ ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), settings: odd }))
      expect(other.ok && other.backup.settings).toEqual(DEFAULT_SETTINGS)
    }
  })

  it('um backup da versão 1, de antes das músicas, continua entrando', () => {
    const good = attempt()
    const old = { format: BACKUP_FORMAT, version: 1, exportedAt: '2026-12-29T12:00:00.000Z', attempts: [good], settings: SETTINGS }
    const parsed = parseBackup(JSON.stringify(old))
    expect(parsed).toEqual({
      ok: true,
      skipped: 0,
      skippedSongs: 0,
      backup: { ...old, songs: [] },
    })
  })

  it('pula músicas ilegíveis ou repetidas e diz quantas foram', () => {
    const file = {
      ...createBackup({ attempts: [], songs: [], settings: SETTINGS }),
      songs: [SONGS[0], { id: 'x', title: 'Sem vídeo' }, null, SONGS[0], SONGS[1]],
    }
    const parsed = parseBackup(JSON.stringify(file))
    expect(parsed).toMatchObject({ ok: true, skipped: 0, skippedSongs: 3 })
    expect(parsed.ok && parsed.backup.songs).toEqual(SONGS)
  })

  it('lista de músicas que não é lista conta como vazia', () => {
    const parsed = parseBackup(JSON.stringify({ ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), songs: 'nenhuma' }))
    expect(parsed.ok && parsed.backup.songs).toEqual([])
  })

  it('completa ajustes que faltam com os de fábrica', () => {
    const file = { ...createBackup({ attempts: [], songs: [], settings: SETTINGS }), settings: { bassVolume: 0.3 } }
    const parsed = parseBackup(JSON.stringify(file))
    expect(parsed.ok && parsed.backup.settings).toEqual({ ...DEFAULT_SETTINGS, bassVolume: 0.3 })

    const noSettings = { format: BACKUP_FORMAT, version: 1, attempts: [] }
    const bare = parseBackup(JSON.stringify(noSettings))
    expect(bare.ok && bare.backup.settings).toEqual(DEFAULT_SETTINGS)
  })
})

describe('exportar, limpar e importar restaura tudo (aceite do M2, com as músicas do M3)', () => {
  it('no banco: o que volta é igual ao que saiu', async () => {
    const attempts = [attempt(), attempt({ module: 'flash', kind: 'prepares', expected: 'VI7', answered: 'VI7', correct: true, errorKind: undefined })]
    await insertAttempts(attempts)
    await writeSongs(SONGS)
    await writeSettings(SETTINGS)
    const byId = (a: Song, b: Song) => a.id.localeCompare(b.id)

    // Exportar
    const file = JSON.stringify(
      createBackup({ attempts: await readAttempts(), songs: await readSongs(), settings: await readSettings() }),
    )

    // Limpar
    await eraseEverything()
    expect(await readAttempts()).toEqual([])
    expect(await readSongs()).toEqual([])
    expect(await readSettings()).toEqual(DEFAULT_SETTINGS)
    await closeDatabase()
    expect(await readAttempts()).toEqual([])
    expect(await readSongs()).toEqual([])

    // Importar
    const parsed = parseBackup(file)
    if (!parsed.ok) throw new Error(parsed.error)
    await insertAttempts(parsed.backup.attempts)
    await writeSongs(parsed.backup.songs)
    await writeSettings(parsed.backup.settings)
    await closeDatabase()

    expect(await readAttempts()).toEqual(attempts)
    expect((await readSongs()).sort(byId)).toEqual([...SONGS].sort(byId))
    expect(await readSettings()).toEqual(SETTINGS)
  })
})
