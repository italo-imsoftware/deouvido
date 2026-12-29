import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import {
  DB_VERSION,
  DEFAULT_SETTINGS,
  closeDatabase,
  onDatabaseEvent,
  readAttempts,
  readSettings,
  readSongs,
  resetDatabaseState,
  writeSongs,
  type DatabaseEvent,
} from './db.ts'
import type { Attempt, Song } from './types.ts'

const DB_NAME = 'de-ouvido'

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** Abre o banco como a versão 0.3.0 do app abria: versão 1, só tentativas e ajustes. */
function openVersion1(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, 1)
  request.onupgradeneeded = () => {
    const db = request.result
    const attempts = db.createObjectStore('attempts', { keyPath: 'id' })
    attempts.createIndex('at', 'at')
    attempts.createIndex('sessionId', 'sessionId')
    db.createObjectStore('settings')
  }
  return done(request)
}

/** Espera as tarefas pendentes do banco de mentira. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

const OLD_ATTEMPTS: Attempt[] = [
  {
    id: 'antiga-1',
    at: '2026-12-28T22:00:00.000Z',
    sessionId: 's1',
    module: 'flash',
    source: 'synth',
    key: { tonic: 9, mode: 'major' },
    level: 1,
    expected: 'IV',
    answered: 'IV',
    correct: true,
    responseMs: 1500,
    replays: 0,
    hints: 0,
    kind: 'degree-to-chord',
  },
  {
    id: 'antiga-2',
    at: '2026-12-29T13:00:00.000Z',
    sessionId: 'daily:abc:key',
    module: 'key',
    source: 'synth',
    key: { tonic: 2, mode: 'major' },
    level: 1,
    expected: 'D:major',
    answered: 'B:minor',
    correct: false,
    errorKind: 'relative',
    responseMs: 21_000,
    replays: 1,
    hints: 0,
  },
]

const OLD_SETTINGS = { ...DEFAULT_SETTINGS, bassVolume: 0.35, timbre: 'dry' as const, advanceAccuracy: 0.9 }

const SONG: Song = {
  id: 'm1',
  title: 'Exemplo',
  videoId: 'M7lc1UVf-VE',
  key: { tonic: 7, mode: 'major' },
  sections: [],
  verified: false,
  playable: 'unknown',
}

describe('atualização do banco da versão 1 (M2) para a 2 (M3)', () => {
  it('quem vem da versão anterior não perde tentativas nem ajustes, e ganha a biblioteca vazia', async () => {
    const old = await openVersion1()
    const tx = old.transaction(['attempts', 'settings'], 'readwrite')
    for (const attempt of OLD_ATTEMPTS) tx.objectStore('attempts').add(attempt)
    tx.objectStore('settings').put(OLD_SETTINGS, 'main')
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    old.close()

    // O app novo abre o mesmo banco.
    expect(await readAttempts()).toEqual(OLD_ATTEMPTS)
    expect(await readSettings()).toEqual(OLD_SETTINGS)
    expect(await readSongs()).toEqual([])

    await writeSongs([SONG])
    await closeDatabase()
    expect(await readSongs()).toEqual([SONG])
    expect(await readAttempts()).toEqual(OLD_ATTEMPTS)

    // O banco ficou na versão nova, com as três gavetas.
    await closeDatabase()
    const raw = await done(indexedDB.open(DB_NAME))
    expect(raw.version).toBe(DB_VERSION)
    expect([...raw.objectStoreNames].sort()).toEqual(['attempts', 'settings', 'songs'])
    raw.close()
  })

  it('com uma aba da versão anterior aberta, a abertura espera, avisa e termina quando a aba fecha', async () => {
    await closeDatabase()
    await done(indexedDB.deleteDatabase(DB_NAME))
    const events: DatabaseEvent[] = []
    onDatabaseEvent((event) => events.push(event))

    // A aba antiga: conexão na versão 1, que não fecha sozinha.
    const oldTab = await openVersion1()

    let finished = false
    const pending = readSongs().then((songs) => {
      finished = true
      return songs
    })
    await tick()
    expect(events).toEqual(['blocked'])
    expect(finished).toBe(false)

    oldTab.close()
    expect(await pending).toEqual([])
    expect(finished).toBe(true)
    expect(events).toEqual(['blocked'])
  })

  it('quando outra aba abre uma versão mais nova, esta solta o banco e para de gravar', async () => {
    const events: DatabaseEvent[] = []
    onDatabaseEvent((event) => events.push(event))
    await writeSongs([SONG])

    // A aba nova: pede uma versão acima da desta.
    const request = indexedDB.open(DB_NAME, DB_VERSION + 1)
    request.onupgradeneeded = () => {}
    const newer = await done(request)
    expect(newer.version).toBe(DB_VERSION + 1)
    expect(events).toEqual(['stale'])

    await expect(readSongs()).rejects.toThrow()
    await expect(writeSongs([SONG])).rejects.toThrow()

    newer.close()
    resetDatabaseState()
  })
})
