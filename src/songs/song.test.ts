import { describe, expect, it } from 'vitest'
import type { Song } from '../data/types.ts'
import {
  EXCERPT_SECONDS,
  canTrainKey,
  createSong,
  crossedEnd,
  currentPlayable,
  excerptWindow,
  songAttemptLevel,
  songLabel,
  songState,
  sortSongs,
  withoutTimes,
} from './song.ts'

const NOW = new Date('2026-12-29T12:00:00.000Z')

function song(fields: Partial<Song> = {}): Song {
  return { id: 's1', title: 'Exemplo', videoId: 'M7lc1UVf-VE', sections: [], verified: false, playable: 'unknown', ...fields }
}

describe('estado da música (SPEC 8.3)', () => {
  it('sem gabarito → com tom → com sequência → com tempos', () => {
    expect(songState(song())).toBe('none')
    expect(songState(song({ key: { tonic: 2, mode: 'major' } }))).toBe('key')
    const chords = [{ degree: 'I' }, { degree: 'V7' }]
    expect(songState(song({ key: { tonic: 2, mode: 'major' }, sections: [{ id: 'a', name: 'Parte A', chords }] }))).toBe('sequence')
    const timed = [
      { degree: 'I', t: 12 },
      { degree: 'V7', t: 15.5 },
    ]
    expect(songState(song({ key: { tonic: 2, mode: 'major' }, sections: [{ id: 'a', name: 'Parte A', chords: timed }] }))).toBe('times')
  })

  it('um acorde sem tempo deixa a música em "com sequência"; seção vazia não conta', () => {
    const mixed = [{ degree: 'I', t: 0 }, { degree: 'IV' }]
    expect(songState(song({ sections: [{ id: 'a', name: 'A', chords: mixed }] }))).toBe('sequence')
    expect(songState(song({ key: { tonic: 0, mode: 'minor' }, sections: [{ id: 'a', name: 'A', chords: [] }] }))).toBe('key')
  })
})

describe('música nova', () => {
  it('entra sem gabarito, sem ter passado pelo player e com a data de inclusão', () => {
    const created = createSong({ title: '  Exemplo  ', artist: ' Fulano ', videoId: 'M7lc1UVf-VE' }, NOW, 'id-1')
    expect(created).toEqual({
      id: 'id-1',
      title: 'Exemplo',
      artist: 'Fulano',
      videoId: 'M7lc1UVf-VE',
      sections: [],
      verified: false,
      playable: 'unknown',
      addedAt: NOW.toISOString(),
    })
  })

  it('artista em branco fica de fora', () => {
    expect('artist' in createSong({ title: 'Exemplo', artist: '   ', videoId: 'M7lc1UVf-VE' }, NOW, 'id-2')).toBe(false)
  })

  it('o rótulo junta título e artista', () => {
    expect(songLabel({ title: 'Exemplo', artist: 'Fulano' })).toBe('Exemplo — Fulano')
    expect(songLabel({ title: 'Exemplo' })).toBe('Exemplo')
  })

  it('a biblioteca fica em ordem alfabética, sem ligar para acento ou maiúscula', () => {
    const list = [song({ id: '1', title: 'Samba' }), song({ id: '2', title: 'água' }), song({ id: '3', title: 'Batucada' }), song({ id: '4', title: 'Água', artist: 'B' })]
    expect(sortSongs(list).map((item) => item.id)).toEqual(['2', '4', '3', '1'])
    // Não mexe na lista original.
    expect(list.map((item) => item.id)).toEqual(['1', '2', '3', '4'])
  })
})

describe('trecho de "Qual é o tom?" (SPEC, M-C)', () => {
  it('por padrão são 40 segundos a partir de excerpt.start', () => {
    expect(EXCERPT_SECONDS).toBe(40)
    expect(excerptWindow(song())).toEqual({ start: 0, end: 40 })
    expect(excerptWindow(song({ excerpt: { start: 45 } }))).toEqual({ start: 45, end: 85 })
  })

  it('respeita o fim informado, se vier depois do começo', () => {
    expect(excerptWindow(song({ excerpt: { start: 45, end: 60 } }))).toEqual({ start: 45, end: 60 })
    expect(excerptWindow(song({ excerpt: { start: 45, end: 30 } }))).toEqual({ start: 45, end: 85 })
    expect(excerptWindow(song({ excerpt: { start: -5 } }))).toEqual({ start: 0, end: 40 })
  })

  it('a música passa do fim do trecho quando duas leituras seguidas do player cruzam o fim', () => {
    expect(crossedEnd(39.8, 40.05, 40)).toBe(true)
    expect(crossedEnd(39.2, 39.6, 40)).toBe(false)
    expect(crossedEnd(40.1, 40.4, 40)).toBe(false)
  })

  it('um salto grande é o usuário mexendo na barra do vídeo e não conta', () => {
    expect(crossedEnd(12, 95, 40)).toBe(false)
    expect(crossedEnd(39, 41.5, 40)).toBe(false)
  })
})

describe('troca de gravação', () => {
  it('as partes ficam com os acordes e perdem os tempos do vídeo antigo', () => {
    const sections = [
      { id: 'a', name: 'Parte A', key: { tonic: 4, mode: 'minor' as const }, start: 10, end: 30, chords: [{ degree: 'Im', t: 10 }, { degree: 'V7' }] },
      { id: 'b', name: 'Refrão', chords: [{ degree: 'I' }] },
    ]
    expect(withoutTimes(sections)).toEqual([
      { id: 'a', name: 'Parte A', key: { tonic: 4, mode: 'minor' }, chords: [{ degree: 'Im' }, { degree: 'V7' }] },
      { id: 'b', name: 'Refrão', chords: [{ degree: 'I' }] },
    ])
  })
})

describe('disponibilidade no player', () => {
  const day = 24 * 60 * 60 * 1000
  const ago = (days: number) => new Date(NOW.getTime() - days * day).toISOString()

  it('o que o player mostrou vale por 30 dias', () => {
    expect(currentPlayable(song({ playable: 'blocked', playableAt: ago(1) }), NOW)).toBe('blocked')
    expect(currentPlayable(song({ playable: 'blocked', playableAt: ago(29) }), NOW)).toBe('blocked')
    expect(currentPlayable(song({ playable: 'blocked', playableAt: ago(31) }), NOW)).toBe('unknown')
    expect(currentPlayable(song({ playable: 'ok', playableAt: ago(2) }), NOW)).toBe('ok')
    expect(currentPlayable(song({ playable: 'ok', playableAt: ago(45) }), NOW)).toBe('unknown')
  })

  it('sem data, ou com data ilegível, não se sabe', () => {
    expect(currentPlayable(song({ playable: 'blocked' }), NOW)).toBe('unknown')
    expect(currentPlayable(song({ playable: 'ok', playableAt: 'ontem' }), NOW)).toBe('unknown')
    expect(currentPlayable(song(), NOW)).toBe('unknown')
  })

  it('"Qual é o tom?" usa a música que tem tom e não está barrada', () => {
    const key = { tonic: 7, mode: 'major' } as const
    expect(canTrainKey(song(), NOW)).toBe(false)
    expect(canTrainKey(song({ key }), NOW)).toBe(true)
    expect(canTrainKey(song({ key, playable: 'ok', playableAt: ago(1) }), NOW)).toBe(true)
    expect(canTrainKey(song({ key, playable: 'blocked', playableAt: ago(1) }), NOW)).toBe(false)
    // Passados 30 dias, a barrada volta a ser tentada.
    expect(canTrainKey(song({ key, playable: 'blocked', playableAt: ago(40) }), NOW)).toBe(true)
  })
})

describe('nível das respostas com a música', () => {
  it('é o do vocabulário da sequência, quando ela é conhecida', () => {
    const sections = [{ id: 'a', name: 'A', chords: [{ degree: 'I' }, { degree: 'VIm' }, { degree: 'IIm' }, { degree: 'V7' }] }]
    expect(songAttemptLevel(song({ sections }), 1)).toBe(2)
    const harder = [{ id: 'a', name: 'A', chords: [{ degree: 'I' }, { degree: 'VI7' }] }]
    expect(songAttemptLevel(song({ sections: harder }), 1)).toBe(3)
  })

  it('sem sequência, ou com grau ilegível, vale o nível atual do treino', () => {
    expect(songAttemptLevel(song(), 3)).toBe(3)
    expect(songAttemptLevel(song({ sections: [{ id: 'a', name: 'A', chords: [{ degree: 'xyz' }] }] }), 2)).toBe(2)
  })
})
