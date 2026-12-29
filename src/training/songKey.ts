/**
 * "Qual é o tom?" com música real (SPEC, M-C): quais músicas entram na sessão
 * e em que ordem.
 */

import type { Attempt, Song } from '../data/types.ts'
import { canTrainKey } from '../songs/song.ts'
import { weightedPick, type Rng } from './random.ts'
import { weightTable } from './weights.ts'

/** Músicas de uma sessão avulsa. */
export const SONG_ROUNDS = 5

/** As músicas que servem para o treino: com o tom da gravação e sem bloqueio conhecido no player. */
export function keySongs(songs: readonly Song[], now: Date = new Date()): Song[] {
  return songs.filter((song) => canTrainKey(song, now))
}

/**
 * Sorteia até `count` músicas, sem repetir, para uma sessão. A música em que o
 * tom foi mais errado nas últimas respostas tende a vir antes; a que nunca foi
 * tocada entra com o peso de item novo (SPEC 10.2).
 */
export function drawSongs(
  songs: readonly Song[],
  attempts: readonly Attempt[],
  count: number,
  rng: Rng = Math.random,
): Song[] {
  const weight = weightTable(
    attempts.filter((attempt) => attempt.module === 'key' && attempt.source === 'song'),
    (attempt) => attempt.songId ?? null,
  )
  const remaining = [...songs]
  const drawn: Song[] = []
  while (drawn.length < count && remaining.length > 0) {
    const song = weightedPick(
      rng,
      remaining.map((item) => [item, weight(item.id)] as const),
    )
    remaining.splice(remaining.indexOf(song), 1)
    drawn.push(song)
  }
  return drawn
}
