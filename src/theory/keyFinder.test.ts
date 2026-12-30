import { describe, expect, it } from 'vitest'
import { keyName, parseKeyName, transpose, ALL_KEYS } from './key.ts'
import { degreeToChord } from './field.ts'
import { rankKeys, suggestChordKey } from './keyFinder.ts'

const best = (text: string) => keyName(rankKeys(text.split(' '))[0].key)
const key = (name: string) => parseKeyName(name)!

describe('tom de uma lista de acordes', () => {
  it('acha o tom de sequências comuns', () => {
    expect(best('C Am Dm G7')).toBe('C')
    expect(best('G D7 G')).toBe('G')
    expect(best('Dm G7 C')).toBe('C')
    expect(best('D B7 Em A7 D')).toBe('D')
    expect(best('C7M A7 Dm7 G7')).toBe('C')
    expect(best('Em A7 D Bm')).toBe('D')
    expect(best('F D7 Gm C7 F')).toBe('F')
  })

  it('separa o tom menor do relativo maior', () => {
    expect(best('Am Dm E7 Am')).toBe('Am')
    expect(best('Am G F E7')).toBe('Am')
    expect(best('F#m7(b5) B7 Em')).toBe('Em')
    expect(best('Dm Gm A7 Dm')).toBe('Dm')
    expect(best('C G Am F')).toBe('C')
  })

  it('a resposta acompanha a transposição, nos doze tons', () => {
    const sequences = [
      { home: 'C', degrees: ['I', 'VI7', 'IIm', 'V7', 'I'] },
      { home: 'C', degrees: ['I', 'VIm', 'IV', 'V7'] },
      { home: 'Am', degrees: ['Im', 'IVm', 'V7', 'Im'] },
    ]
    for (const { home, degrees } of sequences) {
      for (let step = 0; step < 12; step++) {
        const expected = transpose(key(home), step)
        const chords = degrees.map((degree) => degreeToChord(expected, degree))
        expect(keyName(rankKeys(chords)[0].key), chords.join(' ')).toBe(keyName(expected))
      }
    }
  })

  it('devolve os 24 tons em ordem', () => {
    const ranked = rankKeys(['C', 'G7'])
    expect(ranked).toHaveLength(ALL_KEYS.length)
    expect(ranked.every((item, index) => index === 0 || ranked[index - 1].score >= item.score)).toBe(true)
  })
})

describe('tom sugerido para a cifra colada', () => {
  it('sem tom conhecido, vale o que melhor explica os acordes', () => {
    expect(keyName(suggestChordKey(['C', 'Am', 'Dm', 'G7'])!)).toBe('C')
    expect(suggestChordKey([])).toBeNull()
  })

  it('uma parte que gira no relativo continua no tom da gravação', () => {
    // Sozinha, a parte é de Lá menor; na música em Dó maior, segue em Dó.
    expect(best('Am Dm E7 Am')).toBe('Am')
    expect(keyName(suggestChordKey(['Am', 'Dm', 'E7', 'Am'], key('C'))!)).toBe('C')
    expect(keyName(suggestChordKey(['C', 'G7', 'C'], key('Am'))!)).toBe('Am')
  })

  it('o tom da gravação vale quando explica os acordes quase tão bem quanto o melhor', () => {
    // Começa e termina no IV: sozinha, a parte parece Fá.
    expect(best('F G7 C F')).toBe('F')
    expect(keyName(suggestChordKey(['F', 'G7', 'C', 'F'], key('C'))!)).toBe('C')
  })

  it('cifra uma quinta acima da gravação não é confundida com o tom dela', () => {
    expect(keyName(suggestChordKey(['G', 'Em', 'Am', 'D7'], key('C'))!)).toBe('G')
  })

  it('cifra em outro tom: sugere o tom da cifra, no mesmo modo da gravação', () => {
    expect(keyName(suggestChordKey(['G', 'Em', 'Am', 'D7'], key('A'))!)).toBe('G')
    expect(keyName(suggestChordKey(['Em', 'Am', 'B7', 'Em'], key('Fm'))!)).toBe('Em')
  })
})
