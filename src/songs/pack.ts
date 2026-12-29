/**
 * Pacotes de músicas em JSON (SPEC, seções 8.3 e 9): o formato em que a
 * biblioteca entra e sai do app. Um pacote traz, por música, o vídeo, o título,
 * o artista e o gabarito (tom, nomes de seção e graus). Nada além disso é lido:
 * um campo de letra num arquivo de fora é descartado na leitura.
 */

import type { ChordEvent, Playable, Section, Song } from '../data/types.ts'
import { formatDegree, parseDegreeLabel, type Key } from '../theory/index.ts'
import { parseVideoId } from './link.ts'

export const PACK_FILE_PREFIX = 'de-ouvido-musicas'

export interface SongPack {
  /** Nome do pacote: "pacote-01". */
  pack: string
  songs: Song[]
}

/** Limites de tamanho dos textos. O de nome de seção é curto de propósito: é um rótulo, não um verso. */
const MAX_TITLE = 200
const MAX_NAME = 80
const MAX_SECTION_NAME = 40
const MAX_ID = 100

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed.slice(0, max) : undefined
}

function readSeconds(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function readDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const time = Date.parse(value)
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

function readKey(value: unknown): Key | undefined {
  if (!isRecord(value)) return undefined
  const { tonic, mode } = value
  const valid =
    typeof tonic === 'number' && Number.isInteger(tonic) && tonic >= 0 && tonic <= 11 && (mode === 'major' || mode === 'minor')
  return valid ? { tonic, mode } : undefined
}

function readChord(value: unknown): ChordEvent | null {
  if (!isRecord(value) || typeof value.degree !== 'string') return null
  const degree = parseDegreeLabel(value.degree)
  if (!degree) return null
  const t = readSeconds(value.t)
  return { degree: formatDegree(degree), ...(t !== undefined ? { t } : {}) }
}

/** Uma seção só entra inteira: com um grau ilegível no meio, a sequência ficaria errada. */
function readSection(value: unknown, index: number): Section | null {
  if (!isRecord(value) || !Array.isArray(value.chords)) return null
  const chords = value.chords.map(readChord)
  if (chords.some((chord) => chord === null)) return null
  const key = readKey(value.key)
  const start = readSeconds(value.start)
  const end = readSeconds(value.end)
  return {
    id: readText(value.id, MAX_ID) ?? `s${index + 1}`,
    name: readText(value.name, MAX_SECTION_NAME) ?? `Parte ${index + 1}`,
    ...(key ? { key } : {}),
    ...(start !== undefined ? { start } : {}),
    ...(end !== undefined ? { end } : {}),
    chords: chords as ChordEvent[],
  }
}

function readSections(value: unknown): { sections: Section[]; dropped: number } {
  if (!Array.isArray(value)) return { sections: [], dropped: 0 }
  const sections: Section[] = []
  const ids = new Set<string>()
  let dropped = 0
  value.forEach((item, index) => {
    const section = readSection(item, index)
    if (!section) {
      dropped += 1
      return
    }
    // Identificador repetido dentro da música ganha um sufixo.
    let id = section.id
    for (let copy = 2; ids.has(id); copy++) id = `${section.id}-${copy}`
    ids.add(id)
    sections.push({ ...section, id })
  })
  return { sections, dropped }
}

const PLAYABLE: readonly unknown[] = ['ok', 'blocked', 'unknown']

export interface ReadSong {
  song: Song
  /** Seções do arquivo que não puderam ser lidas e ficaram de fora. */
  droppedSections: number
}

/**
 * Lê uma música que veio de fora (pacote ou backup). O objeto é montado campo
 * a campo, só com o que o modelo tem. Devolve `null` quando falta o mínimo:
 * um vídeo reconhecível e um título.
 */
export function readSongDetailed(value: unknown): ReadSong | null {
  if (!isRecord(value)) return null
  const videoId = typeof value.videoId === 'string' ? parseVideoId(value.videoId) : null
  const title = readText(value.title, MAX_TITLE)
  if (!videoId || !title) return null

  const artist = readText(value.artist, MAX_TITLE)
  const key = readKey(value.key)
  const source = readText(value.source, MAX_NAME)
  const playableAt = readDate(value.playableAt)
  const addedAt = readDate(value.addedAt)
  const { sections, dropped } = readSections(value.sections)

  let excerpt: Song['excerpt']
  if (isRecord(value.excerpt)) {
    const start = readSeconds(value.excerpt.start)
    const end = readSeconds(value.excerpt.end)
    if (start !== undefined) excerpt = { start, ...(end !== undefined && end > start ? { end } : {}) }
  }

  const song: Song = {
    id: readText(value.id, MAX_ID) ?? `yt-${videoId}`,
    title,
    ...(artist ? { artist } : {}),
    videoId,
    ...(key ? { key } : {}),
    ...(excerpt ? { excerpt } : {}),
    sections,
    verified: value.verified === true,
    ...(source ? { source } : {}),
    playable: PLAYABLE.includes(value.playable) ? (value.playable as Playable) : 'unknown',
    ...(playableAt ? { playableAt } : {}),
    ...(addedAt ? { addedAt } : {}),
  }
  return { song, droppedSections: dropped }
}

export function readSong(value: unknown): Song | null {
  return readSongDetailed(value)?.song ?? null
}

/**
 * Lê uma lista de músicas de um arquivo. As ilegíveis e as repetidas (mesmo
 * identificador) são puladas e contadas.
 */
export function readSongList(values: readonly unknown[]): { songs: Song[]; skipped: number; droppedSections: number } {
  const songs: Song[] = []
  const ids = new Set<string>()
  let skipped = 0
  let droppedSections = 0
  for (const value of values) {
    const read = readSongDetailed(value)
    if (!read || ids.has(read.song.id)) {
      skipped += 1
      continue
    }
    ids.add(read.song.id)
    songs.push(read.song)
    droppedSections += read.droppedSections
  }
  return { songs, skipped, droppedSections }
}

export type ParsedPack =
  | {
      ok: true
      name: string
      songs: Song[]
      /** Músicas do arquivo que não puderam ser lidas, ou que vieram repetidas. */
      skipped: number
      /** Seções com grau ilegível, deixadas de fora. */
      droppedSections: number
    }
  | { ok: false; error: string }

/** Lê o texto de um arquivo de pacote. */
export function parsePack(text: string): ParsedPack {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' }
  }
  if (isRecord(data) && data.format === 'de-ouvido-backup') {
    return { ok: false, error: 'Este arquivo é um backup do app inteiro. Ele entra por Ajustes → Backup → Importar.' }
  }
  // Aceita o pacote ({ pack, songs }) e também a lista de músicas solta.
  const list = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.songs) ? data.songs : null
  if (!list) return { ok: false, error: 'Este arquivo não é um pacote de músicas do De Ouvido.' }

  const name = (isRecord(data) ? readText(data.pack, MAX_NAME) : undefined) ?? 'pacote'
  return { ok: true, name, ...readSongList(list) }
}

/**
 * Monta um pacote com as músicas dadas. Sai só o que serve em outro aparelho:
 * o que este aparelho observou no player e a data de inclusão ficam de fora.
 */
export function createPack(songs: readonly Song[], name: string): SongPack {
  return {
    pack: name,
    songs: songs.map((song) => ({
      id: song.id,
      title: song.title,
      ...(song.artist ? { artist: song.artist } : {}),
      videoId: song.videoId,
      ...(song.key ? { key: song.key } : {}),
      ...(song.excerpt ? { excerpt: song.excerpt } : {}),
      verified: song.verified,
      ...(song.source ? { source: song.source } : {}),
      playable: 'unknown',
      sections: song.sections,
    })),
  }
}

/** "de-ouvido-musicas-2026-12-29.json", com a data local. */
export function packFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${PACK_FILE_PREFIX}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}
