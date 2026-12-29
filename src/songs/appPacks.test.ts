import { describe, expect, it } from 'vitest'
import { readPackIndex } from './appPacks.ts'
import { parsePack } from './pack.ts'

describe('índice de pacotes do app', () => {
  it('lê as entradas com arquivo e título', () => {
    const packs = readPackIndex({
      packs: [
        { file: 'pacote-01.json', title: ' Sambas de roda ', description: 'Para começar', songs: 8 },
        { file: 'pacote-02.json', title: 'Choros' },
      ],
    })
    expect(packs).toEqual([
      { file: 'pacote-01.json', title: 'Sambas de roda', description: 'Para começar', songs: 8 },
      { file: 'pacote-02.json', title: 'Choros' },
    ])
  })

  it('ignora entrada sem título, sem arquivo ou com arquivo fora da pasta', () => {
    const packs = readPackIndex({
      packs: [
        { file: '../segredo.json', title: 'Fora da pasta' },
        { file: 'pasta/pacote.json', title: 'Em subpasta' },
        { file: 'https://exemplo.com/pacote.json', title: 'De outro site' },
        { file: 'pacote.txt', title: 'Não é JSON' },
        { file: 'sem-titulo.json', title: '  ' },
        { title: 'Sem arquivo' },
        null,
        'pacote-01.json',
      ],
    })
    expect(packs).toEqual([])
  })

  it('índice ausente ou estranho vira lista vazia', () => {
    for (const data of [undefined, null, [], 'x', { packs: 'nenhum' }, {}]) expect(readPackIndex(data)).toEqual([])
  })
})

describe('pacotes versionados em public/songs/', () => {
  // O texto de cada arquivo da pasta, lido pelo Vite na hora do teste.
  const texts = import.meta.glob<string>('../../public/songs/*.json', { eager: true, query: '?raw', import: 'default' })
  const files = new Map(Object.entries(texts).map(([path, text]) => [path.split('/').pop()!, text]))
  const index = readPackIndex(JSON.parse(files.get('index.json') ?? '{}'))

  it('a pasta tem o índice', () => {
    expect(files.has('index.json')).toBe(true)
  })

  it('todo pacote do índice existe, é legível e não tem música pulada', () => {
    for (const pack of index) {
      const parsed = parsePack(files.get(pack.file) ?? '')
      expect(parsed, pack.file).toMatchObject({ ok: true, skipped: 0, droppedSections: 0 })
      if (parsed.ok && pack.songs !== undefined) expect(parsed.songs, pack.file).toHaveLength(pack.songs)
    }
  })

  it('todo arquivo de pacote da pasta está no índice', () => {
    const packs = [...files.keys()].filter((name) => name !== 'index.json')
    expect(packs.sort()).toEqual(index.map((pack) => pack.file).sort())
  })

  it('gabarito que vem de cifra entra sem conferência (SPEC 8.4)', () => {
    for (const pack of index) {
      const parsed = parsePack(files.get(pack.file) ?? '')
      if (!parsed.ok) continue
      for (const song of parsed.songs) expect(song.verified, `${pack.file}: ${song.title}`).toBe(false)
    }
  })
})
