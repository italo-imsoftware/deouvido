import { describe, expect, it } from 'vitest'
import type { Attempt, Song } from '../data/types.ts'
import { seededRng } from './random.ts'
import { SONG_ROUNDS, drawSongs, keySongs } from './songKey.ts'

const NOW = new Date('2026-12-29T12:00:00.000Z')
const KEY = { tonic: 7, mode: 'major' } as const

function song(id: string, fields: Partial<Song> = {}): Song {
  return { id, title: id, videoId: 'M7lc1UVf-VE', key: KEY, sections: [], verified: false, playable: 'unknown', ...fields }
}

let counter = 0

function answer(songId: string, correct: boolean): Attempt {
  counter += 1
  return {
    id: `k${counter}`,
    at: new Date(Date.UTC(2026, 11, 1, 12, 0, 0) + counter * 1000).toISOString(),
    sessionId: 's1',
    module: 'key',
    source: 'song',
    songId,
    key: KEY,
    level: 1,
    expected: 'G:major',
    answered: correct ? 'G:major' : 'E:minor',
    correct,
    responseMs: 30_000,
    replays: 0,
    hints: 0,
  }
}

describe('músicas de "Qual é o tom?" com música real', () => {
  it('entram as que têm tom e não estão barradas no player', () => {
    const songs = [
      song('com-tom'),
      song('sem-tom', { key: undefined }),
      song('barrada', { playable: 'blocked', playableAt: '2026-12-28T12:00:00.000Z' }),
      song('barrada-faz-tempo', { playable: 'blocked', playableAt: '2026-10-01T12:00:00.000Z' }),
      song('toca', { playable: 'ok', playableAt: '2026-12-28T12:00:00.000Z' }),
    ]
    expect(keySongs(songs, NOW).map((item) => item.id)).toEqual(['com-tom', 'barrada-faz-tempo', 'toca'])
  })

  it('uma sessão avulsa tem cinco músicas, sem repetir', () => {
    expect(SONG_ROUNDS).toBe(5)
    const songs = Array.from({ length: 8 }, (_, index) => song(`m${index}`))
    const drawn = drawSongs(songs, [], SONG_ROUNDS, seededRng(1))
    expect(drawn).toHaveLength(5)
    expect(new Set(drawn.map((item) => item.id)).size).toBe(5)
  })

  it('com menos músicas que o pedido, vêm todas, em ordem sorteada', () => {
    const songs = [song('a'), song('b'), song('c')]
    const drawn = drawSongs(songs, [], SONG_ROUNDS, seededRng(2))
    expect(drawn.map((item) => item.id).sort()).toEqual(['a', 'b', 'c'])
    expect(drawSongs([], [], SONG_ROUNDS, seededRng(3))).toEqual([])
    // Não mexe na lista que recebeu.
    expect(songs.map((item) => item.id)).toEqual(['a', 'b', 'c'])
  })

  it('a música mais errada vem primeiro mais vezes que a sempre acertada (SPEC 10.2)', () => {
    const songs = [song('errada'), song('certa')]
    const attempts = [
      ...Array.from({ length: 10 }, () => answer('errada', false)),
      ...Array.from({ length: 10 }, () => answer('certa', true)),
    ]
    const rng = seededRng(7)
    let wrongFirst = 0
    const draws = 2000
    for (let i = 0; i < draws; i++) if (drawSongs(songs, attempts, 2, rng)[0].id === 'errada') wrongFirst += 1
    // Pesos 4 e 1: a errada abre a sessão em cerca de 80% das vezes.
    expect(wrongFirst / draws).toBeGreaterThan(0.75)
    expect(wrongFirst / draws).toBeLessThan(0.85)
  })

  it('respostas sintetizadas, ou de outro treino, não pesam na escolha da música', () => {
    const songs = [song('a'), song('b')]
    const other: Attempt[] = [
      ...Array.from({ length: 20 }, () => ({ ...answer('a', false), source: 'synth' as const })),
      ...Array.from({ length: 20 }, () => ({ ...answer('a', false), module: 'sequence' as const })),
    ]
    const rng = seededRng(11)
    let first = 0
    const draws = 2000
    for (let i = 0; i < draws; i++) if (drawSongs(songs, other, 2, rng)[0].id === 'a') first += 1
    expect(first / draws).toBeGreaterThan(0.45)
    expect(first / draws).toBeLessThan(0.55)
  })
})
