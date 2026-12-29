import { describe, expect, it } from 'vitest'
import type { Song } from '../data/types.ts'
import { createPack, packFileName, parsePack, readSong } from './pack.ts'

/** O exemplo de pacote da SPEC, seção 9, com um vídeo de verdade no lugar do marcador. */
const SPEC_PACK = {
  pack: 'pacote-01',
  songs: [
    {
      id: 'exemplo',
      title: 'TÍTULO',
      artist: 'ARTISTA',
      videoId: 'M7lc1UVf-VE',
      key: { tonic: 2, mode: 'major' },
      excerpt: { start: 45 },
      verified: false,
      source: 'cifra',
      playable: 'unknown',
      sections: [
        {
          id: 'refrao',
          name: 'Refrão',
          chords: [{ degree: 'I' }, { degree: 'VIm' }, { degree: 'IIm' }, { degree: 'V7' }],
        },
      ],
    },
  ],
}

describe('leitura de pacote (SPEC 8.3 e 9)', () => {
  it('lê o exemplo da spec como ele é', () => {
    const parsed = parsePack(JSON.stringify(SPEC_PACK))
    expect(parsed).toEqual({ ok: true, name: 'pacote-01', songs: SPEC_PACK.songs, skipped: 0, droppedSections: 0 })
  })

  it('aceita a lista de músicas solta e o videoId escrito como link', () => {
    const parsed = parsePack(JSON.stringify([{ title: 'Exemplo', videoId: 'https://music.youtube.com/watch?v=M7lc1UVf-VE&si=abc' }]))
    expect(parsed).toEqual({
      ok: true,
      name: 'pacote',
      skipped: 0,
      droppedSections: 0,
      songs: [{ id: 'yt-M7lc1UVf-VE', title: 'Exemplo', videoId: 'M7lc1UVf-VE', sections: [], verified: false, playable: 'unknown' }],
    })
  })

  it('recusa o que não é pacote, com uma explicação', () => {
    expect(parsePack('{{')).toEqual({ ok: false, error: 'O arquivo não é um JSON válido.' })
    expect(parsePack('{"pack":"x"}')).toMatchObject({ ok: false, error: expect.stringContaining('não é um pacote') })
    expect(parsePack('"texto"')).toMatchObject({ ok: false })
    expect(parsePack(JSON.stringify({ format: 'de-ouvido-backup', version: 2, attempts: [], songs: [] }))).toMatchObject({
      ok: false,
      error: expect.stringContaining('Ajustes → Backup'),
    })
  })

  it('pula a música sem vídeo reconhecível ou sem título, e a repetida, e diz quantas foram', () => {
    const good = SPEC_PACK.songs[0]
    const parsed = parsePack(
      JSON.stringify({
        pack: 'teste',
        songs: [good, { ...good, id: 'sem-video', videoId: 'curto' }, { ...good, id: 'sem-titulo', title: '   ' }, null, 'música', good],
      }),
    )
    expect(parsed).toMatchObject({ ok: true, skipped: 5 })
    expect(parsed.ok && parsed.songs).toEqual([good])
  })

  it('nunca guarda letra: só entram os campos do modelo', () => {
    const withLyrics = {
      ...SPEC_PACK.songs[0],
      lyrics: 'um verso inteiro da música',
      letra: 'outro verso',
      sections: [{ ...SPEC_PACK.songs[0].sections[0], lyrics: 'verso', chords: [{ degree: 'I', lyric: 'sílaba' }, { degree: 'V7' }] }],
    }
    const read = readSong(withLyrics)
    expect(JSON.stringify(read)).not.toMatch(/verso|sílaba|lyric|letra/)
    expect(read?.sections[0].chords).toEqual([{ degree: 'I' }, { degree: 'V7' }])
  })

  it('nome de seção é rótulo curto: o excesso é cortado', () => {
    const long = 'x'.repeat(300)
    const read = readSong({ ...SPEC_PACK.songs[0], sections: [{ id: 'a', name: long, chords: [{ degree: 'I' }] }] })
    expect(read?.sections[0].name).toHaveLength(40)
  })

  it('tom, trecho e disponibilidade inválidos ficam de fora, sem perder a música', () => {
    const base = { id: 'x', title: 'Exemplo', videoId: 'M7lc1UVf-VE' }
    const clean: Song = { id: 'x', title: 'Exemplo', videoId: 'M7lc1UVf-VE', sections: [], verified: false, playable: 'unknown' }
    expect(readSong({ ...base, key: { tonic: 12, mode: 'major' } })).toEqual(clean)
    expect(readSong({ ...base, key: { tonic: 2, mode: 'dorian' } })).toEqual(clean)
    expect(readSong({ ...base, key: 'D' })).toEqual(clean)
    expect(readSong({ ...base, excerpt: { start: -3 } })).toEqual(clean)
    expect(readSong({ ...base, excerpt: 45 })).toEqual(clean)
    expect(readSong({ ...base, playable: 'talvez', verified: 'sim', source: 7, artist: '' })).toEqual(clean)
    expect(readSong({ ...base, excerpt: { start: 30, end: 20 } })).toEqual({ ...clean, excerpt: { start: 30 } })
    expect(readSong({ ...base, excerpt: { start: 30, end: 50 } })).toEqual({ ...clean, excerpt: { start: 30, end: 50 } })
  })

  it('guarda o que este aparelho observou no player quando vem com data válida', () => {
    const read = readSong({ id: 'x', title: 'Exemplo', videoId: 'M7lc1UVf-VE', playable: 'blocked', playableAt: '2026-12-29T09:00:00-03:00', addedAt: 'ontem' })
    expect(read).toMatchObject({ playable: 'blocked', playableAt: '2026-12-29T12:00:00.000Z' })
    expect(read && 'addedAt' in read).toBe(false)
  })

  it('os graus são lidos pelo motor de teoria: extensão some, grau ilegível derruba a seção', () => {
    const song = {
      id: 'x',
      title: 'Exemplo',
      videoId: 'M7lc1UVf-VE',
      sections: [
        { id: 'a', name: 'Parte A', chords: [{ degree: 'I7M' }, { degree: ' IIm7 ' }, { degree: 'V7', t: 12.5 }, { degree: 'bVII' }] },
        { id: 'b', name: 'Parte B', chords: [{ degree: 'I' }, { degree: 'H7' }] },
        { id: 'c', name: 'Parte C', chords: [{ degree: 'IV' }, 'V7'] },
        { name: 'Sem identificador', start: 10, end: 25, key: { tonic: 9, mode: 'minor' }, chords: [{ degree: 'Im' }] },
      ],
    }
    const parsed = parsePack(JSON.stringify({ pack: 'teste', songs: [song] }))
    expect(parsed).toMatchObject({ ok: true, skipped: 0, droppedSections: 2 })
    expect(parsed.ok && parsed.songs[0].sections).toEqual([
      { id: 'a', name: 'Parte A', chords: [{ degree: 'I' }, { degree: 'IIm' }, { degree: 'V7', t: 12.5 }, { degree: 'bVII' }] },
      { id: 's4', name: 'Sem identificador', key: { tonic: 9, mode: 'minor' }, start: 10, end: 25, chords: [{ degree: 'Im' }] },
    ])
  })

  it('seções com o mesmo identificador ganham sufixo', () => {
    const read = readSong({
      id: 'x',
      title: 'Exemplo',
      videoId: 'M7lc1UVf-VE',
      sections: [
        { id: 'refrao', name: 'Refrão', chords: [{ degree: 'I' }] },
        { id: 'refrao', name: 'Refrão 2', chords: [{ degree: 'IV' }] },
      ],
    })
    expect(read?.sections.map((section) => section.id)).toEqual(['refrao', 'refrao-2'])
  })
})

describe('exportação de pacote', () => {
  const song: Song = {
    id: 's1',
    title: 'Exemplo',
    artist: 'Fulano',
    videoId: 'M7lc1UVf-VE',
    key: { tonic: 9, mode: 'minor' },
    excerpt: { start: 30 },
    sections: [{ id: 'a', name: 'Parte A', chords: [{ degree: 'Im' }, { degree: 'V7' }] }],
    verified: true,
    source: 'informado por mim',
    playable: 'blocked',
    playableAt: '2026-12-29T12:00:00.000Z',
    addedAt: '2026-12-28T12:00:00.000Z',
  }

  it('leva o gabarito, sem o que só vale neste aparelho', () => {
    const pack = createPack([song], 'minhas-musicas')
    expect(pack.pack).toBe('minhas-musicas')
    expect(pack.songs).toEqual([
      {
        id: 's1',
        title: 'Exemplo',
        artist: 'Fulano',
        videoId: 'M7lc1UVf-VE',
        key: { tonic: 9, mode: 'minor' },
        excerpt: { start: 30 },
        verified: true,
        source: 'informado por mim',
        playable: 'unknown',
        sections: song.sections,
      },
    ])
  })

  it('ida e volta: o que sai de um aparelho entra igual em outro', () => {
    const pack = createPack([song, { ...song, id: 's2', title: 'Sem gabarito', key: undefined, excerpt: undefined, sections: [], verified: false, source: undefined, artist: undefined }], 'teste')
    const parsed = parsePack(JSON.stringify(pack))
    expect(parsed).toEqual({ ok: true, name: 'teste', skipped: 0, droppedSections: 0, songs: pack.songs })
  })

  it('o nome do arquivo traz a data local', () => {
    expect(packFileName(new Date(2026, 11, 29, 23, 59))).toBe('de-ouvido-musicas-2026-12-29.json')
  })
})
