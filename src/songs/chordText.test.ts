import { describe, expect, it } from 'vitest'
import { parseKeyName } from '../theory/index.ts'
import { chordsToDegrees, parseChordText, partName } from './chordText.ts'

const chordsOf = (text: string) => parseChordText(text).blocks.flatMap((block) => block.chords)
const key = (name: string) => parseKeyName(name)!

describe('cifra colada → acordes (SPEC, M-D)', () => {
  it('lê o exemplo da spec', () => {
    expect(parseChordText('C Am Dm G7')).toEqual({ blocks: [{ name: null, chords: ['C', 'Am', 'Dm', 'G7'] }], ignoredLines: 0 })
  })

  it('aceita barras, vírgulas, traços e várias linhas', () => {
    expect(chordsOf('| C  | Am | Dm  G7 |')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C, Am, Dm, G7')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C - Am - Dm - G7')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C-Am-Dm-G7')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C – Am – Dm – G7')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C Am\n\nDm G7')).toEqual(['C', 'Am', 'Dm', 'G7'])
  })

  it('lê a grafia brasileira dos acordes', () => {
    const line = 'C7M Am7 Dm7(9) G7(13) F#m7(b5) B7(#5) Cº A/C# C4/7 Bb7M D7/9 E7+'
    expect(chordsOf(line)).toEqual(line.split(' '))
  })

  it('descarta as linhas de letra e conta quantas foram', () => {
    const text = ['C              Am', 'o vento bate na janela', 'Dm             G7', 'e a chuva cai no quintal'].join('\n')
    expect(parseChordText(text)).toEqual({ blocks: [{ name: null, chords: ['C', 'Am', 'Dm', 'G7'] }], ignoredLines: 2 })
  })

  it('palavras que também são nome de acorde não enganam a leitura', () => {
    expect(parseChordText('Em cada rua').blocks).toEqual([])
    expect(parseChordText('A casa e o rio').blocks).toEqual([])
    expect(parseChordText('e em a casa').blocks).toEqual([])
    expect(parseChordText('E a tarde cai').blocks).toEqual([])
    expect(parseChordText('Do Coro Bis').blocks).toEqual([])
  })

  it('no teclado do celular, tudo em minúsculas também vale', () => {
    expect(chordsOf('c am dm g7')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('Bb gm eb f7')).toEqual(['Bb', 'Gm', 'Eb', 'F7'])
  })

  it('ignora marcas de repetição, parênteses soltos e tablatura', () => {
    expect(chordsOf('( C  Am )  2x')).toEqual(['C', 'Am'])
    expect(chordsOf('(C Am Dm G7) (3x) bis')).toEqual(['C', 'Am', 'Dm', 'G7'])
    expect(chordsOf('C % % Am N.C. *')).toEqual(['C', 'Am'])
    expect(chordsOf('(Am7(b5) D7)')).toEqual(['Am7(b5)', 'D7'])
    const tab = ['D|---0--2--3---|', 'B|--1----------|', 'G D7'].join('\n')
    expect(parseChordText(tab)).toEqual({ blocks: [{ name: null, chords: ['G', 'D7'] }], ignoredLines: 2 })
  })

  it('uma palavra perdida no meio dos acordes não derruba a linha', () => {
    expect(chordsOf('C G Am F repete')).toEqual(['C', 'G', 'Am', 'F'])
  })

  it('lê acordes entre colchetes no meio da letra', () => {
    expect(parseChordText('[C]vento na ja[Am]nela\n[Dm]chuva no quin[G7]tal')).toEqual({
      blocks: [{ name: null, chords: ['C', 'Am', 'Dm', 'G7'] }],
      ignoredLines: 0,
    })
  })

  it('separa as partes quando a cifra traz títulos', () => {
    const text = [
      '[Intro] G D7 G',
      '',
      '[Primeira Parte]',
      'G       Em',
      'uma linha de letra',
      'Am      D7',
      '',
      'Refrão:',
      'C  D7  G  E7',
      'Final: Am D7 G',
    ].join('\n')
    expect(parseChordText(text)).toEqual({
      blocks: [
        { name: 'Introdução', chords: ['G', 'D7', 'G'] },
        { name: 'Primeira parte', chords: ['G', 'Em', 'Am', 'D7'] },
        { name: 'Refrão', chords: ['C', 'D7', 'G', 'E7'] },
        { name: 'Final', chords: ['Am', 'D7', 'G'] },
      ],
      ignoredLines: 1,
    })
  })

  it('título desconhecido separa a parte, mas não vira nome: letra nunca é guardada', () => {
    const parsed = parseChordText('[um verso qualquer]\nC G\nEla me disse: vem\n[outra frase]\nAm F')
    expect(parsed.blocks).toEqual([
      { name: null, chords: ['C', 'G'] },
      { name: null, chords: ['Am', 'F'] },
    ])
    expect(JSON.stringify(parsed)).not.toMatch(/verso|disse|frase/)
  })

  it('texto sem acorde nenhum devolve lista vazia', () => {
    for (const text of ['', '   \n  ', 'só letra aqui\ne aqui também', '[Refrão]']) expect(parseChordText(text).blocks, text).toEqual([])
  })

  it('reconhece os nomes de parte com ou sem acento e maiúscula', () => {
    expect(partName('INTRODUÇÃO')).toBe('Introdução')
    expect(partName('refrao final')).toBe('Refrão')
    expect(partName('Segunda Parte')).toBe('Segunda parte')
    expect(partName('parte b')).toBe('Parte B')
    expect(partName('Pré-Refrão')).toBe('Pré-refrão')
    expect(partName('estrofe 2')).toBe('Verso 2')
    expect(partName('Tab - Intro')).toBeNull()
    expect(partName('meu bem')).toBeNull()
  })
})

describe('acordes da cifra → graus', () => {
  it('converte no tom da cifra', () => {
    expect(chordsToDegrees(['C', 'Am', 'Dm', 'G7'], key('C'))).toEqual(['I', 'VIm', 'IIm', 'V7'])
    expect(chordsToDegrees(['D', 'B7', 'Em', 'A7'], key('D'))).toEqual(['I', 'VI7', 'IIm', 'V7'])
    expect(chordsToDegrees(['Am', 'G', 'F', 'E7'], key('Am'))).toEqual(['Im', 'bVII', 'bVI', 'V7'])
  })

  it('a mesma cifra em outro tom dá os mesmos graus', () => {
    expect(chordsToDegrees(['G', 'Em', 'Am', 'D7'], key('G'))).toEqual(chordsToDegrees(['Bb', 'Gm', 'Cm', 'F7'], key('Bb')))
  })

  it('extensões e baixo não contam, e o acorde repetido em seguida vira um só', () => {
    expect(chordsToDegrees(['C', 'C7M', 'C/E', 'Am7', 'Am6', 'G', 'G7'], key('C'))).toEqual(['I', 'VIm', 'V7'])
    // I e I7 são itens diferentes; o acorde que volta depois de outro conta de novo.
    expect(chordsToDegrees(['C', 'C7', 'F', 'C'], key('C'))).toEqual(['I', 'I7', 'IV', 'I'])
  })
})
