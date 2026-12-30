/**
 * Treinos com música real (SPEC, M-C e M-D): quais músicas entram na sessão e
 * em que ordem.
 */

import type { Attempt, Section, Song } from '../data/types.ts'
import { canTrainKey } from '../songs/song.ts'
import { DAILY_PLAN } from './daily.ts'
import { weightedPick, type Rng } from './random.ts'
import { drawSection, trainableSections } from './songSequence.ts'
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

export type SongStep = { kind: 'song'; song: Song } | { kind: 'section'; song: Song; section: Section }

/**
 * Terceira parte do Treino do dia (SPEC, seção 7): "Qual é o tom?" e, na mesma
 * música, "Tirar o trecho". Música sem partes com acordes entra só com o tom.
 */
export function dailySongSteps(songs: readonly Song[], attempts: readonly Attempt[], rng: Rng = Math.random): SongStep[] {
  return drawSongs(songs, attempts, songs.length, rng).flatMap((song): SongStep[] => {
    const section = drawSection(song, attempts, rng)
    return section ? [{ kind: 'song', song }, { kind: 'section', song, section }] : [{ kind: 'song', song }]
  })
}

/** Título e texto da terceira parte do Treino do dia, conforme o que há na biblioteca. */
export function dailySongPlan(songs: readonly Song[], online: boolean, now: Date = new Date()): { title: string; text: string } {
  const ready = online ? keySongs(songs, now) : []
  if (ready.length === 0) return DAILY_PLAN[DAILY_PLAN.length - 1]
  if (ready.some((song) => trainableSections(song).length > 0)) {
    return { title: 'Música real', text: 'Numa música sua, você acha o tom e depois tira os acordes de uma parte.' }
  }
  return {
    title: 'Qual é o tom?',
    text: 'O app toca trechos das suas músicas e você acha a casa: a nota e se é maior ou menor.',
  }
}
