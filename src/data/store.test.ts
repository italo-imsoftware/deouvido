import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parsePack } from '../songs/pack.ts'
import { parseBackup } from './backup.ts'
import { DEFAULT_SETTINGS, closeDatabase, readAttempts, readSettings, readSongs } from './db.ts'
import {
  addSong,
  eraseAllData,
  exportBackup,
  importBackup,
  importSongs,
  loadStoredData,
  newAttempt,
  newAttempts,
  notePlayable,
  recordAttempts,
  removeSection,
  removeSong,
  saveSection,
  updateSettings,
  updateSong,
} from './store.ts'
import type { Attempt, Song } from './types.ts'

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

function song(overrides: Partial<Song> = {}): Song {
  return { id: 'm1', title: 'Exemplo', videoId: 'M7lc1UVf-VE', sections: [], verified: false, playable: 'unknown', ...overrides }
}

const WITH_ANSWER = song({
  id: 'm2',
  title: 'Com gabarito',
  artist: 'Fulano',
  videoId: 'aqz-KE-bpKQ',
  key: { tonic: 9, mode: 'minor' },
  excerpt: { start: 30 },
  sections: [{ id: 'refrao', name: 'Refrão', chords: [{ degree: 'Im' }, { degree: 'IVm' }, { degree: 'V7' }, { degree: 'Im' }] }],
  verified: true,
  source: 'cifra',
  addedAt: '2026-12-28T12:00:00.000Z',
})

const byId = (a: Song, b: Song) => a.id.localeCompare(b.id)

/** Espera as gravações pendentes: lê o banco, que atende os pedidos em ordem. */
async function settled(): Promise<Attempt[]> {
  return readAttempts()
}

async function storedSongs(): Promise<Song[]> {
  return (await readSongs()).sort(byId)
}

describe('exportar, limpar e importar restaura tudo (aceite do M2), pelo caminho que as telas usam', () => {
  it('tentativas, músicas e ajustes voltam iguais, no app e no banco', async () => {
    await loadStoredData()
    const first = newAttempt(fields())
    const second = newAttempt(fields({ module: 'key', kind: undefined, expected: 'D:major', answered: 'B:minor', errorKind: 'relative' }))
    const third = newAttempt(fields({ module: 'flash', kind: 'prepares', expected: 'VI7', answered: 'VI7', correct: true, errorKind: undefined }))
    recordAttempts([first, second])
    recordAttempts([third])
    addSong(song())
    addSong(WITH_ANSWER)
    updateSettings({ bassVolume: 0.35, timbre: 'dry', advanceAccuracy: 0.9, level: { ...DEFAULT_SETTINGS.level, degrees: 3 } })
    const before = await settled()
    expect(before).toHaveLength(3)
    const songsBefore = await storedSongs()
    expect(songsBefore).toEqual([song(), WITH_ANSWER])

    // Exportar: o texto que vai para o arquivo.
    const exported = exportBackup()
    const file = JSON.stringify(exported)
    expect(exported.attempts).toHaveLength(3)
    expect(exported.songs).toHaveLength(2)
    expect(exported.settings.bassVolume).toBe(0.35)

    // Limpar tudo.
    await eraseAllData()
    expect(exportBackup().attempts).toEqual([])
    expect(exportBackup().songs).toEqual([])
    expect(exportBackup().settings).toEqual(DEFAULT_SETTINGS)
    expect(await readAttempts()).toEqual([])
    expect(await readSongs()).toEqual([])
    expect(await readSettings()).toEqual(DEFAULT_SETTINGS)

    // Importar o arquivo.
    const parsed = parseBackup(file)
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.skipped).toBe(0)
    expect(parsed.skippedSongs).toBe(0)
    expect(await importBackup(parsed.backup)).toEqual({ added: 3, alreadyThere: 0, songsAdded: 2, songsReplaced: 0 })

    // No app…
    expect(exportBackup().attempts).toEqual(exported.attempts)
    expect([...exportBackup().songs].sort(byId)).toEqual([...exported.songs].sort(byId))
    expect(exportBackup().settings).toEqual(exported.settings)
    // …e no banco, depois de fechar e reabrir, como numa nova visita.
    await closeDatabase()
    expect(await readAttempts()).toEqual(before)
    expect(await storedSongs()).toEqual(songsBefore)
    expect(await readSettings()).toEqual(exported.settings)
  })

  it('importar de novo não duplica; tentativa repetida dentro do arquivo entra uma vez', async () => {
    const current = exportBackup()
    expect(await importBackup(current)).toEqual({ added: 0, alreadyThere: 3, songsAdded: 0, songsReplaced: 2 })

    const extra = newAttempt(fields({ sessionId: 's2' }))
    const withRepeats = { ...current, attempts: [...current.attempts, extra, extra] }
    expect(await importBackup(withRepeats)).toMatchObject({ added: 1, alreadyThere: 4 })
    expect(exportBackup().attempts).toHaveLength(4)
    expect(await readAttempts()).toHaveLength(4)
    expect(exportBackup().songs).toHaveLength(2)
    expect(await readSongs()).toHaveLength(2)
  })

  it('importar soma ao que já existe e deixa tudo em ordem de horário', async () => {
    const older = { ...newAttempt(fields({ sessionId: 's0' })), at: '2020-01-01T10:00:00.000Z' }
    await importBackup({ ...exportBackup(), attempts: [older] })
    const all = exportBackup().attempts
    expect(all).toHaveLength(5)
    expect(all[0]).toEqual(older)
    expect(all.map((attempt) => attempt.at)).toEqual([...all.map((attempt) => attempt.at)].sort())
  })

  it('no backup, a música que já existe aqui passa a ser a do arquivo; as outras ficam', async () => {
    addSong(song({ id: 'm3', title: 'Só neste aparelho' }))
    const fromOtherDevice = { ...WITH_ANSWER, title: 'Com gabarito (corrigida)', key: { tonic: 4, mode: 'minor' as const } }
    const result = await importBackup({ ...exportBackup(), attempts: [], songs: [fromOtherDevice] })
    expect(result).toMatchObject({ songsAdded: 0, songsReplaced: 1 })
    expect(await storedSongs()).toEqual([song(), fromOtherDevice, song({ id: 'm3', title: 'Só neste aparelho' })])
    expect([...exportBackup().songs].sort(byId)).toEqual(await storedSongs())
  })
})

describe('biblioteca de músicas', () => {
  it('alterar grava no app e no banco; campo passado como undefined é removido', async () => {
    updateSong('m1', { key: { tonic: 7, mode: 'major' }, excerpt: { start: 12 }, verified: true })
    expect((await storedSongs())[0]).toEqual(song({ key: { tonic: 7, mode: 'major' }, excerpt: { start: 12 }, verified: true }))

    updateSong('m1', { key: undefined, excerpt: undefined, verified: false })
    const stored = (await storedSongs())[0]
    expect(stored).toEqual(song())
    expect('key' in stored).toBe(false)
    expect(exportBackup().songs.find((item) => item.id === 'm1')).toEqual(song())

    // Música que não existe: nada acontece.
    updateSong('não-existe', { title: 'x' })
    expect(await readSongs()).toHaveLength(3)
  })

  it('apagar tira a música e deixa as tentativas feitas com ela', async () => {
    recordAttempts([newAttempt(fields({ module: 'key', kind: undefined, source: 'song', songId: 'm3', expected: 'G:major', answered: 'G:major', correct: true, errorKind: undefined }))])
    const attemptsBefore = await settled()
    removeSong('m3')
    expect((await storedSongs()).map((item) => item.id)).toEqual(['m1', 'm2'])
    expect(exportBackup().songs.map((item) => item.id).sort()).toEqual(['m1', 'm2'])
    expect(await readAttempts()).toEqual(attemptsBefore)
    expect(attemptsBefore.some((attempt) => attempt.songId === 'm3')).toBe(true)
  })

  it('o que o player mostrou fica guardado com a data, sem regravar à toa', async () => {
    const monday = new Date('2026-12-28T12:00:00.000Z')
    notePlayable('m1', 'blocked', monday)
    expect((await storedSongs())[0]).toMatchObject({ playable: 'blocked', playableAt: monday.toISOString() })

    // Mesma observação poucas horas depois: a data não muda.
    notePlayable('m1', 'blocked', new Date('2026-12-28T20:00:00.000Z'))
    expect((await storedSongs())[0].playableAt).toBe(monday.toISOString())

    // Passado um dia, ou mudando o que se viu, grava de novo.
    const wednesday = new Date('2026-12-30T12:00:00.000Z')
    notePlayable('m1', 'blocked', wednesday)
    expect((await storedSongs())[0].playableAt).toBe(wednesday.toISOString())
    notePlayable('m1', 'ok', new Date('2026-12-30T12:05:00.000Z'))
    expect((await storedSongs())[0]).toMatchObject({ playable: 'ok', playableAt: '2026-12-30T12:05:00.000Z' })

    notePlayable('não-existe', 'ok')
    expect(await readSongs()).toHaveLength(2)
  })

  it('importar pacote: música nova entra; a que já está aqui fica como estava', async () => {
    updateSong('m2', { verified: true, key: { tonic: 0, mode: 'major' } })
    const mine = (await storedSongs())[1]
    const pack = parsePack(
      JSON.stringify({
        pack: 'pacote-01',
        songs: [
          { id: 'm2', title: 'Versão do pacote', videoId: 'aqz-KE-bpKQ', key: { tonic: 5, mode: 'major' }, verified: false },
          { id: 'p1', title: 'Nova do pacote', videoId: 'ScMzIvxBSi4', key: { tonic: 7, mode: 'major' }, source: 'cifra' },
          { id: 'p1', title: 'Repetida no arquivo', videoId: 'ScMzIvxBSi4' },
        ],
      }),
    )
    if (!pack.ok) throw new Error(pack.error)
    expect(pack.skipped).toBe(1)

    const now = new Date('2026-12-29T15:00:00.000Z')
    expect(await importSongs(pack.songs, 'keep', now)).toEqual({ added: 1, replaced: 0, kept: 1 })
    const stored = await storedSongs()
    expect(stored.map((item) => item.id)).toEqual(['m1', 'm2', 'p1'])
    expect(stored[1]).toEqual(mine)
    expect(stored[2]).toEqual({
      id: 'p1',
      title: 'Nova do pacote',
      videoId: 'ScMzIvxBSi4',
      key: { tonic: 7, mode: 'major' },
      sections: [],
      verified: false,
      source: 'cifra',
      playable: 'unknown',
      addedAt: now.toISOString(),
    })

    // Importar o mesmo pacote de novo não muda nada.
    expect(await importSongs(pack.songs, 'keep', now)).toEqual({ added: 0, replaced: 0, kept: 2 })
    expect(await storedSongs()).toEqual(stored)
    expect([...exportBackup().songs].sort(byId)).toEqual(stored)
  })

  it('guardar uma parte inclui ou substitui, e o gabarito volta a precisar de conferência', async () => {
    updateSong('m1', { key: { tonic: 7, mode: 'major' }, verified: true })
    const part = { id: 'p-a', name: 'Parte A', chords: [{ degree: 'I' }, { degree: 'V7' }] }
    saveSection('m1', part, { source: 'cifra' })
    expect((await storedSongs())[0]).toMatchObject({ sections: [part], verified: false, source: 'cifra', key: { tonic: 7, mode: 'major' } })

    updateSong('m1', { verified: true })
    const other = { id: 'p-b', name: 'Refrão', start: 40, end: 62, chords: [{ degree: 'IV' }] }
    saveSection('m1', other)
    const corrected = { ...part, chords: [{ degree: 'I' }, { degree: 'IIm' }, { degree: 'V7' }] }
    saveSection('m1', corrected)
    expect((await storedSongs())[0]).toMatchObject({ sections: [corrected, other], verified: false })

    removeSection('m1', 'p-a')
    expect((await storedSongs())[0].sections).toEqual([other])
    removeSection('m1', 'p-b')
    saveSection('não-existe', part)
    updateSong('m1', { key: undefined, source: undefined })
    expect((await storedSongs())[0].sections).toEqual([])
  })

  it('as tentativas de uma sequência levam o mesmo horário, cada uma com o seu identificador', () => {
    const list = newAttempts([fields(), fields({ expected: 'V7' }), fields({ expected: 'I' })])
    expect(new Set(list.map((attempt) => attempt.at)).size).toBe(1)
    expect(new Set(list.map((attempt) => attempt.id)).size).toBe(3)
  })

  it('numa nova visita, o app lê as músicas gravadas', async () => {
    const stored = await storedSongs()
    await closeDatabase()
    await loadStoredData()
    expect([...exportBackup().songs].sort(byId)).toEqual(stored)
  })
})
