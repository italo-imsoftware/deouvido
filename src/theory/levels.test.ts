import { describe, expect, it } from 'vitest'
import { degreeFunction, degreeLevel, levelAdditions, levelVocabulary, songLevel, type Level } from './index.ts'

/** Sementes de clichês da SPEC (M-B), por nível. */
const CLICHES: Record<Level, string[]> = {
  1: ['I–IV–V7–I', 'I–V7–I–IV', 'I–IV–I–V7'],
  2: ['I–VIm–IIm–V7', 'I–IIm–V7–I', 'VIm–IIm–V7–I', 'I–VIm–IV–V7'],
  3: ['I–VI7–IIm–V7', 'I–I7–IV–V7', 'I–II7–V7–I', 'IIIm–VI7–IIm–V7'],
  4: ['I–I7–IV–IVm', 'Im–IVm–V7–Im', 'Im–bVII–bVI–V7'],
}

describe('levelVocabulary', () => {
  it('N1: I, IV, V7', () => {
    expect(levelVocabulary(1)).toEqual(['I', 'IV', 'V7'])
  })

  it('N2: N1 + VIm, IIm', () => {
    expect(levelVocabulary(2)).toEqual(['I', 'IIm', 'IV', 'V7', 'VIm'])
  })

  it('N3: N2 + IIIm e dominantes secundários I7, II7, III7, VI7', () => {
    expect(levelVocabulary(3)).toEqual(['I', 'I7', 'IIm', 'II7', 'IIIm', 'III7', 'IV', 'V7', 'VIm', 'VI7'])
  })

  it('N4: N3 + VII7, IVm, bVII, #IVº, VIIm7(b5)', () => {
    expect(levelVocabulary(4)).toEqual([
      'I', 'I7', 'IIm', 'II7', 'IIIm', 'III7', 'IV', 'IVm', '#IVº', 'V7', 'VIm', 'VI7', 'bVII', 'VIIm7(b5)', 'VII7',
    ])
  })

  it('tons menores só no N4: Im, IIm7(b5), bIII, IVm, V7, bVI, bVII', () => {
    expect(levelVocabulary(4, 'minor')).toEqual(['Im', 'IIm7(b5)', 'bIII', 'IVm', 'V7', 'bVI', 'bVII'])
    expect(levelVocabulary(1, 'minor')).toEqual([])
    expect(levelVocabulary(3, 'minor')).toEqual([])
  })

  it('cada nível contém o anterior', () => {
    for (const level of [2, 3, 4] as const) {
      const previous = levelVocabulary((level - 1) as Level)
      expect(levelVocabulary(level)).toEqual(expect.arrayContaining(previous))
    }
  })
})

describe('degreeLevel', () => {
  it('menor nível em que o grau aparece', () => {
    expect(degreeLevel('I')).toBe(1)
    expect(degreeLevel('V7')).toBe(1)
    expect(degreeLevel('V')).toBe(1)
    expect(degreeLevel('VIm')).toBe(2)
    expect(degreeLevel('IIIm')).toBe(3)
    expect(degreeLevel('VI7')).toBe(3)
    expect(degreeLevel('VII7')).toBe(4)
    expect(degreeLevel('Im')).toBe(4)
    expect(degreeLevel('bVI')).toBe(4)
  })

  it('grau fora de todo o vocabulário conta como nível 4', () => {
    expect(degreeLevel('bII7')).toBe(4)
    expect(degreeLevel('#Iº')).toBe(4)
  })
})

describe('songLevel', () => {
  for (const level of [1, 2, 3, 4] as const) {
    for (const cliche of CLICHES[level]) {
      it(`${cliche} é nível ${level}`, () => {
        expect(songLevel(cliche.split('–'))).toBe(level)
      })
    }
  }

  it('aceita os eventos de acorde do gabarito', () => {
    expect(songLevel([{ degree: 'I' }, { degree: 'VIm' }, { degree: 'IIm' }, { degree: 'V7' }])).toBe(2)
  })

  it('ignora extensões e trata V como V7', () => {
    expect(songLevel(['I7M', 'IV6', 'V'])).toBe(1)
    expect(songLevel(['I', 'IIm7', 'V7(9)'])).toBe(2)
  })

  it('música em tom menor é sempre nível 4', () => {
    expect(songLevel(['Im', 'IVm', 'V7'])).toBe(4)
  })

  it('música sem acordes é nível 1', () => {
    expect(songLevel([])).toBe(1)
  })
})

describe('funções do vocabulário', () => {
  it('todo acorde de todo nível tem função definida', () => {
    for (const level of [1, 2, 3, 4] as const) {
      for (const mode of ['major', 'minor'] as const) {
        for (const degree of levelVocabulary(level, mode)) {
          expect(degreeFunction(mode, degree), `${degree} em ${mode}`).not.toBeNull()
        }
      }
    }
  })
})

describe('levelAdditions', () => {
  it('o que entra em cada nível, em tom maior', () => {
    expect(levelAdditions(1)).toEqual(['I', 'IV', 'V7'])
    expect(levelAdditions(2).sort()).toEqual(['IIm', 'VIm'])
    expect(levelAdditions(3).sort()).toEqual(['I7', 'II7', 'III7', 'IIIm', 'VI7'])
    expect(levelAdditions(4).sort()).toEqual(['#IVº', 'IVm', 'VII7', 'VIIm7(b5)', 'bVII'])
  })

  it('em tom menor, tudo entra no nível 4', () => {
    expect(levelAdditions(3, 'minor')).toEqual([])
    expect(levelAdditions(4, 'minor')).toEqual(levelVocabulary(4, 'minor'))
  })
})
