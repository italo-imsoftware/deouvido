import { describe, expect, it } from 'vitest'
import {
  chordToDegree,
  degreeFunction,
  degreeToChord,
  harmonicField,
  isSecondaryDominant,
  keyName,
  parseKeyName,
  secondaryDominantLabel,
  transposeChord,
  type Key,
} from './index.ts'

function key(name: string): Key {
  const parsed = parseKeyName(name)
  if (!parsed) throw new Error(`Tom inválido no teste: ${name}`)
  return parsed
}

// ---------------------------------------------------------------------------
// Fixtures da SPEC, seção 5.3
// ---------------------------------------------------------------------------

const MAJOR_DEGREES = ['I', 'IIm', 'IIIm', 'IV', 'V7', 'VIm', 'VIIm7(b5)']

const MAJOR_FIELDS: Record<string, string[]> = {
  C: ['C', 'Dm', 'Em', 'F', 'G7', 'Am', 'Bm7(b5)'],
  D: ['D', 'Em', 'F#m', 'G', 'A7', 'Bm', 'C#m7(b5)'],
  E: ['E', 'F#m', 'G#m', 'A', 'B7', 'C#m', 'D#m7(b5)'],
  F: ['F', 'Gm', 'Am', 'Bb', 'C7', 'Dm', 'Em7(b5)'],
  G: ['G', 'Am', 'Bm', 'C', 'D7', 'Em', 'F#m7(b5)'],
  A: ['A', 'Bm', 'C#m', 'D', 'E7', 'F#m', 'G#m7(b5)'],
  Bb: ['Bb', 'Cm', 'Dm', 'Eb', 'F7', 'Gm', 'Am7(b5)'],
  Eb: ['Eb', 'Fm', 'Gm', 'Ab', 'Bb7', 'Cm', 'Dm7(b5)'],
}

const MINOR_DEGREES = ['Im', 'IIm7(b5)', 'bIII', 'IVm', 'V7', 'bVI', 'bVII']

const MINOR_FIELDS: Record<string, string[]> = {
  Am: ['Am', 'Bm7(b5)', 'C', 'Dm', 'E7', 'F', 'G'],
  Dm: ['Dm', 'Em7(b5)', 'F', 'Gm', 'A7', 'Bb', 'C'],
  Em: ['Em', 'F#m7(b5)', 'G', 'Am', 'B7', 'C', 'D'],
  Bm: ['Bm', 'C#m7(b5)', 'D', 'Em', 'F#7', 'G', 'A'],
}

/** Colunas: VI7 → IIm · VII7 → IIIm · I7 → IV · II7 → V7 · III7 → VIm */
const SECONDARY_DEGREES: Array<[dominant: string, target: string, analytic: string]> = [
  ['VI7', 'IIm', 'V7/II'],
  ['VII7', 'IIIm', 'V7/III'],
  ['I7', 'IV', 'V7/IV'],
  ['II7', 'V7', 'V7/V'],
  ['III7', 'VIm', 'V7/VI'],
]

const SECONDARY_DOMINANTS: Record<string, Array<[dominant: string, target: string]>> = {
  C: [['A7', 'Dm'], ['B7', 'Em'], ['C7', 'F'], ['D7', 'G7'], ['E7', 'Am']],
  D: [['B7', 'Em'], ['C#7', 'F#m'], ['D7', 'G'], ['E7', 'A7'], ['F#7', 'Bm']],
  G: [['E7', 'Am'], ['F#7', 'Bm'], ['G7', 'C'], ['A7', 'D7'], ['B7', 'Em']],
  A: [['F#7', 'Bm'], ['G#7', 'C#m'], ['A7', 'D'], ['B7', 'E7'], ['C#7', 'F#m']],
}

describe('campo maior (SPEC 5.3)', () => {
  for (const [tom, chords] of Object.entries(MAJOR_FIELDS)) {
    it(`campo harmônico de ${tom}`, () => {
      const field = harmonicField(key(tom))
      expect(field.map((chord) => chord.degree)).toEqual(MAJOR_DEGREES)
      expect(field.map((chord) => chord.name)).toEqual(chords)
    })

    it(`${tom}: grau → acorde e acorde → grau`, () => {
      MAJOR_DEGREES.forEach((degree, i) => {
        expect(degreeToChord(key(tom), degree)).toBe(chords[i])
        expect(chordToDegree(key(tom), chords[i])).toBe(degree)
      })
    })
  }
})

describe('campo menor (SPEC 5.3)', () => {
  for (const [tom, chords] of Object.entries(MINOR_FIELDS)) {
    it(`campo harmônico de ${tom}`, () => {
      const field = harmonicField(key(tom))
      expect(field.map((chord) => chord.degree)).toEqual(MINOR_DEGREES)
      expect(field.map((chord) => chord.name)).toEqual(chords)
    })

    it(`${tom}: grau → acorde e acorde → grau`, () => {
      MINOR_DEGREES.forEach((degree, i) => {
        expect(degreeToChord(key(tom), degree)).toBe(chords[i])
        expect(chordToDegree(key(tom), chords[i])).toBe(degree)
      })
    })
  }
})

describe('dominantes secundários (SPEC 5.3)', () => {
  for (const [tom, pairs] of Object.entries(SECONDARY_DOMINANTS)) {
    it(`dominantes secundários de ${tom}`, () => {
      SECONDARY_DEGREES.forEach(([dominant, target, analytic], i) => {
        const [dominantChord, targetChord] = pairs[i]
        expect(degreeToChord(key(tom), dominant)).toBe(dominantChord)
        expect(degreeToChord(key(tom), target)).toBe(targetChord)
        // O dado guarda o grau puro; o rótulo analítico é derivado.
        expect(chordToDegree(key(tom), dominantChord)).toBe(dominant)
        expect(chordToDegree(key(tom), targetChord)).toBe(target)
        expect(secondaryDominantLabel(dominant, target)).toBe(analytic)
      })
    })
  }

  it('só deriva o rótulo quando o acorde seguinte está uma quinta abaixo', () => {
    expect(secondaryDominantLabel('VI7', 'IV')).toBeNull()
    expect(secondaryDominantLabel('VI7', 'V7')).toBeNull()
    expect(secondaryDominantLabel('VI7')).toBeNull()
    expect(secondaryDominantLabel('VI7', null)).toBeNull()
  })

  it('o V7 do tom não é dominante secundário', () => {
    expect(isSecondaryDominant('V7')).toBe(false)
    expect(secondaryDominantLabel('V7', 'I')).toBeNull()
    for (const degree of ['I7', 'II7', 'III7', 'VI7', 'VII7']) {
      expect(isSecondaryDominant(degree)).toBe(true)
    }
    expect(isSecondaryDominant('VIm')).toBe(false)
  })

  it('funciona em tom menor: A7 → Dm em Lá menor é V7/IV', () => {
    expect(chordToDegree(key('Am'), 'A7')).toBe('I7')
    expect(secondaryDominantLabel('I7', 'IVm')).toBe('V7/IV')
    expect(secondaryDominantLabel('bVII7', 'bIII')).toBe('V7/bIII')
  })
})

// ---------------------------------------------------------------------------
// Regras da SPEC, seção 5.1
// ---------------------------------------------------------------------------

describe('regras (SPEC 5.1)', () => {
  it('graus sempre relativos à escala maior da tônica, inclusive em tom menor', () => {
    const am = key('Am')
    expect(chordToDegree(am, 'Am')).toBe('Im')
    expect(chordToDegree(am, 'C')).toBe('bIII')
    expect(chordToDegree(am, 'F')).toBe('bVI')
    expect(chordToDegree(am, 'G')).toBe('bVII')
  })

  it('grafia conforme a armadura: Si bemol maior usa Bb e Eb, não A# e D#', () => {
    const names = harmonicField(key('Bb')).map((chord) => chord.name)
    expect(names).toContain('Bb')
    expect(names).toContain('Eb')
    expect(names.join(' ')).not.toMatch(/#/)
  })

  it('funções do campo maior: T = I, VIm, IIIm · SD = IV, IIm · D = V7, VIIm7(b5)', () => {
    const byFunction = { T: [] as string[], SD: [] as string[], D: [] as string[] }
    for (const chord of harmonicField(key('C'))) byFunction[chord.function].push(chord.degree)
    expect(byFunction.T.sort()).toEqual(['I', 'IIIm', 'VIm'])
    expect(byFunction.SD.sort()).toEqual(['IIm', 'IV'])
    expect(byFunction.D.sort()).toEqual(['V7', 'VIIm7(b5)'])
  })

  it('degreeFunction: campo, dominantes secundários e acordes sem função definida', () => {
    expect(degreeFunction('major', 'I')).toBe('T')
    expect(degreeFunction('major', 'IIm')).toBe('SD')
    expect(degreeFunction('major', 'V')).toBe('D')
    expect(degreeFunction('major', 'VI7')).toBe('D')
    expect(degreeFunction('major', 'IVm')).toBe('SD')
    expect(degreeFunction('major', 'bVII')).toBe('SD')
    expect(degreeFunction('major', '#IVº')).toBe('D')
    expect(degreeFunction('major', 'bIII')).toBeNull()
    expect(degreeFunction('minor', 'Im')).toBe('T')
    expect(degreeFunction('minor', 'IVm')).toBe('SD')
    expect(degreeFunction('minor', 'V7')).toBe('D')
    expect(degreeFunction('major', 'xyz')).toBeNull()
  })

  it('extensões (7M, 6, 9, sus) são ignoradas na conversão para grau', () => {
    const c = key('C')
    expect(chordToDegree(c, 'C7M')).toBe('I')
    expect(chordToDegree(c, 'C6')).toBe('I')
    expect(chordToDegree(c, 'C9')).toBe('I')
    expect(chordToDegree(c, 'F6')).toBe('IV')
    expect(chordToDegree(c, 'Dm7')).toBe('IIm')
    expect(chordToDegree(c, 'Am7(9)')).toBe('VIm')
    expect(chordToDegree(c, 'G7(9)')).toBe('V7')
    expect(chordToDegree(c, 'G7(13)')).toBe('V7')
    expect(chordToDegree(c, 'Gsus4')).toBe('V7')
  })

  it('baixo invertido é ignorado', () => {
    const c = key('C')
    expect(chordToDegree(c, 'C/E')).toBe('I')
    expect(chordToDegree(c, 'G/B')).toBe('V7')
    expect(chordToDegree(c, 'Am7/G')).toBe('VIm')
    expect(chordToDegree(key('D'), 'D/F#')).toBe('I')
  })

  it('no grau V, tríade maior e V7 são o mesmo item; no grau I, I e I7 são diferentes', () => {
    const c = key('C')
    expect(chordToDegree(c, 'G')).toBe('V7')
    expect(chordToDegree(c, 'G7')).toBe('V7')
    expect(chordToDegree(c, 'C')).toBe('I')
    expect(chordToDegree(c, 'C7')).toBe('I7')
    // Vale também em tom menor: E e E7 em Lá menor.
    expect(chordToDegree(key('Am'), 'E')).toBe('V7')
    expect(chordToDegree(key('Am'), 'E7')).toBe('V7')
    // O Vm é outro item.
    expect(chordToDegree(key('Am'), 'Em')).toBe('Vm')
  })

  it('degreeToChord escreve o que foi pedido: "V" é a tríade, "V7" tem sétima', () => {
    expect(degreeToChord(key('C'), 'V')).toBe('G')
    expect(degreeToChord(key('C'), 'V7')).toBe('G7')
  })
})

describe('acordes do nível 4 e fora do campo', () => {
  it('empréstimos e diminuto de passagem em Dó', () => {
    const c = key('C')
    expect(degreeToChord(c, 'IVm')).toBe('Fm')
    expect(degreeToChord(c, 'bVII')).toBe('Bb')
    expect(degreeToChord(c, '#IVº')).toBe('F#º')
    expect(degreeToChord(c, 'VII7')).toBe('B7')
    expect(chordToDegree(c, 'Fm')).toBe('IVm')
    expect(chordToDegree(c, 'Bb')).toBe('bVII')
    expect(chordToDegree(c, 'F#º')).toBe('#IVº')
    expect(chordToDegree(c, 'F#dim')).toBe('#IVº')
  })

  it('#IVº com a grafia de cada tom', () => {
    expect(degreeToChord(key('F'), '#IVº')).toBe('Bº')
    expect(degreeToChord(key('G'), '#IVº')).toBe('C#º')
    expect(degreeToChord(key('Bb'), '#IVº')).toBe('Eº')
    expect(degreeToChord(key('A'), '#IVº')).toBe('D#º')
  })

  it('notas fora da escala: diminutos sobem, os demais descem', () => {
    const c = key('C')
    expect(chordToDegree(c, 'C#º')).toBe('#Iº')
    expect(chordToDegree(c, 'G#º')).toBe('#Vº')
    expect(chordToDegree(c, 'Db7')).toBe('bII7')
    expect(chordToDegree(c, 'Eb')).toBe('bIII')
    expect(chordToDegree(c, 'Ab')).toBe('bVI')
    expect(chordToDegree(c, 'F#m7(b5)')).toBe('#IVm7(b5)')
  })

  it('cifra com grafia trocada dá o mesmo grau', () => {
    expect(chordToDegree(key('Bb'), 'D#')).toBe('IV')
    expect(chordToDegree(key('F'), 'A#')).toBe('IV')
    expect(chordToDegree(key('C'), 'A#')).toBe('bVII')
    expect(chordToDegree(key('C'), 'Gbº')).toBe('#IVº')
  })

  it('acidente dobrado vira a nota equivalente mais simples', () => {
    // bVI de Ré bemol seria Si dobrado bemol.
    expect(degreeToChord(key('Db'), 'bVI')).toBe('A')
    // #V de Fá sustenido seria Dó dobrado sustenido.
    expect(degreeToChord(key('F#'), '#Vº')).toBe('Dº')
  })

  it('entrada inválida lança erro', () => {
    expect(() => degreeToChord(key('C'), 'VIII')).toThrow(/Grau inválido/)
    expect(() => degreeToChord(key('C'), '')).toThrow(/Grau inválido/)
    expect(() => chordToDegree(key('C'), 'H7')).toThrow(/Acorde inválido/)
    expect(() => chordToDegree(key('C'), 'Coro')).toThrow(/Acorde inválido/)
  })
})

describe('todos os tons', () => {
  const tonics = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
  const minorTonics = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm']

  it('ida e volta grau → acorde → grau em todos os 24 tons', () => {
    for (const name of [...tonics, ...minorTonics]) {
      const k = key(name)
      expect(keyName(k)).toBe(name)
      for (const chord of harmonicField(k)) {
        expect(chordToDegree(k, chord.name)).toBe(chord.degree)
        expect(degreeToChord(k, chord.degree)).toBe(chord.name)
      }
    }
  })

  it('cada campo usa as sete letras, uma por grau', () => {
    for (const name of [...tonics, ...minorTonics]) {
      const letters = harmonicField(key(name)).map((chord) => chord.name[0])
      expect(new Set(letters).size, name).toBe(7)
    }
  })

  it('o campo menor compartilha acordes com o relativo maior', () => {
    // Lá menor e Dó maior. Ficam de fora o E7 (da menor harmônica) e o par G / G7.
    const am = harmonicField(key('Am')).map((chord) => chord.name)
    const c = harmonicField(key('C')).map((chord) => chord.name)
    expect(am.filter((name) => c.includes(name)).sort()).toEqual(['Am', 'Bm7(b5)', 'C', 'Dm', 'F'])
  })
})

describe('transposeChord', () => {
  it('transpõe com a grafia do tom de destino', () => {
    expect(transposeChord('Am', key('C'), key('D'))).toBe('Bm')
    expect(transposeChord('F', key('C'), key('F'))).toBe('Bb')
    expect(transposeChord('A7', key('C'), key('A'))).toBe('F#7')
    expect(transposeChord('E7', key('Am'), key('Dm'))).toBe('A7')
  })
})
