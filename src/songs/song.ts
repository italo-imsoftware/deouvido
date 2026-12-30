/** Regras da biblioteca de músicas (SPEC, seção 8.3): estado, trecho e disponibilidade no player. */

import type { Playable, Section, Song } from '../data/types.ts'
import { songLevel, type Level } from '../theory/index.ts'

/** Duração padrão do trecho de "Qual é o tom?", em segundos (SPEC, M-C). */
export const EXCERPT_SECONDS = 40

/** Por quanto tempo vale o que o player disse sobre uma gravação. */
export const PLAYABLE_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** Sem gabarito → com tom → com sequência → com tempos. */
export type SongState = 'none' | 'key' | 'sequence' | 'times'

export const SONG_STATE_LABELS: Record<SongState, string> = {
  none: 'Sem gabarito',
  key: 'Com tom',
  sequence: 'Com sequência',
  times: 'Com tempos',
}

export function songState(song: Pick<Song, 'key' | 'sections'>): SongState {
  const chords = song.sections.flatMap((section) => section.chords)
  if (chords.length > 0) return chords.every((chord) => chord.t !== undefined) ? 'times' : 'sequence'
  return song.key ? 'key' : 'none'
}

/** "Título — Artista", ou só o título. */
export function songLabel(song: Pick<Song, 'title' | 'artist'>): string {
  return song.artist ? `${song.title} — ${song.artist}` : song.title
}

const COLLATOR = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

/** Ordem da biblioteca: por título e, no empate, por artista. */
export function sortSongs(songs: readonly Song[]): Song[] {
  return [...songs].sort(
    (a, b) => COLLATOR.compare(a.title, b.title) || COLLATOR.compare(a.artist ?? '', b.artist ?? ''),
  )
}

/** As partes sem os tempos: eles são de um vídeo, e não valem em outro. */
export function withoutTimes(sections: readonly Section[]): Section[] {
  return sections.map(({ start: _start, end: _end, chords, ...section }) => ({
    ...section,
    chords: chords.map(({ degree }) => ({ degree })),
  }))
}

export interface NewSongFields {
  title: string
  artist?: string
  videoId: string
}

/** Uma música recém-colada: ainda sem gabarito e sem ter passado pelo player. */
export function createSong(fields: NewSongFields, now: Date = new Date(), id: string = crypto.randomUUID()): Song {
  const artist = fields.artist?.trim()
  return {
    id,
    title: fields.title.trim(),
    ...(artist ? { artist } : {}),
    videoId: fields.videoId,
    sections: [],
    verified: false,
    playable: 'unknown',
    addedAt: now.toISOString(),
  }
}

/** Trecho que "Qual é o tom?" toca: 40 segundos a partir de `excerpt.start`, salvo outro fim. */
export function excerptWindow(song: Pick<Song, 'excerpt'>): { start: number; end: number } {
  const start = Math.max(0, song.excerpt?.start ?? 0)
  const end = song.excerpt?.end
  return { start, end: end !== undefined && end > start ? end : start + EXCERPT_SECONDS }
}

/**
 * A música acabou de passar do fim do trecho? Compara duas leituras seguidas
 * do tempo do player. Um salto grande é o usuário arrastando a barra do
 * vídeo, e não conta: o app não briga com ele.
 */
export function crossedEnd(previous: number, current: number, end: number): boolean {
  return previous < end && current >= end && current - previous < 2
}

/**
 * O que se sabe hoje sobre a gravação no player. Uma observação com mais de
 * 30 dias volta a `unknown`: vale tentar de novo.
 */
export function currentPlayable(song: Pick<Song, 'playable' | 'playableAt'>, now: Date = new Date()): Playable {
  if (song.playable === 'unknown') return 'unknown'
  const at = song.playableAt ? Date.parse(song.playableAt) : Number.NaN
  if (Number.isNaN(at) || now.getTime() - at > PLAYABLE_TTL_MS) return 'unknown'
  return song.playable
}

/** Serve para "Qual é o tom?": tem o tom da gravação e não está barrada no player. */
export function canTrainKey(song: Song, now: Date = new Date()): boolean {
  return song.key !== undefined && currentPlayable(song, now) !== 'blocked'
}

/**
 * Nível registrado nas respostas com a música: o do vocabulário dela, quando
 * a sequência é conhecida; sem sequência, o nível atual do treino.
 */
export function songAttemptLevel(song: Pick<Song, 'sections'>, fallback: Level): Level {
  const chords = song.sections.flatMap((section) => section.chords)
  if (chords.length === 0) return fallback
  try {
    return songLevel(chords)
  } catch {
    // Um grau ilegível no gabarito não pode impedir o treino do tom.
    return fallback
  }
}
