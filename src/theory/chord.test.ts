import { describe, expect, it } from 'vitest'
import { familyFromSuffix, parseChordName, type ChordFamily } from './index.ts'

describe('parseChordName', () => {
  it('exemplo da SPEC: "F#m7(b5)/A" → fundamental + família', () => {
    const chord = parseChordName('F#m7(b5)/A')
    expect(chord).not.toBeNull()
    expect(chord!.root).toBe(6)
    expect(chord!.family).toBe('hdim')
    expect(chord!.bass).toBe(9)
    expect(chord!.suffix).toBe('m7(b5)')
  })

  it('cifra brasileira básica: C, Cm, C7, C7M, Cm7(b5), Cº', () => {
    const cases: Array<[string, ChordFamily]> = [
      ['C', 'maj'],
      ['Cm', 'min'],
      ['C7', 'dom'],
      ['C7M', 'maj'],
      ['Cm7(b5)', 'hdim'],
      ['Cº', 'dim'],
    ]
    for (const [name, family] of cases) {
      const chord = parseChordName(name)
      expect(chord, name).not.toBeNull()
      expect(chord!.root, name).toBe(0)
      expect(chord!.family, name).toBe(family)
      expect(chord!.bass, name).toBeNull()
    }
  })

  it('fundamentais com sustenido e bemol', () => {
    expect(parseChordName('F#')!.root).toBe(6)
    expect(parseChordName('Gb')!.root).toBe(6)
    expect(parseChordName('Bb7')!.root).toBe(10)
    expect(parseChordName('Bbm')!.root).toBe(10)
    expect(parseChordName('C#m')!.root).toBe(1)
    expect(parseChordName('E♭')!.root).toBe(3)
    expect(parseChordName('F♯m')!.root).toBe(6)
  })

  it('famílias: extensões não mudam a família', () => {
    const cases: Array<[string, ChordFamily]> = [
      // maior
      ['C6', 'maj'],
      ['C9', 'maj'],
      ['C6/9', 'maj'],
      ['Cadd9', 'maj'],
      ['Csus4', 'maj'],
      ['C4', 'maj'],
      ['C7+', 'maj'],
      ['Cmaj7', 'maj'],
      ['CM7', 'maj'],
      ['C7M(9)', 'maj'],
      ['C7M(#11)', 'maj'],
      ['C5+', 'maj'],
      // menor
      ['Cm7', 'min'],
      ['Cm6', 'min'],
      ['Cm9', 'min'],
      ['Cm7M', 'min'],
      ['Cm7(9)', 'min'],
      ['Cm7(11)', 'min'],
      ['Cmin7', 'min'],
      // dominante
      ['C7(9)', 'dom'],
      ['C7/9', 'dom'],
      ['C7(b9)', 'dom'],
      ['C7(13)', 'dom'],
      ['C7(#5)', 'dom'],
      ['C7sus4', 'dom'],
      ['C7/4', 'dom'],
      ['C13', 'dom'],
      // diminuto
      ['C°', 'dim'],
      ['Cdim', 'dim'],
      ['Cdim7', 'dim'],
      ['Cº7', 'dim'],
      // meio-diminuto
      ['Cm7b5', 'hdim'],
      ['Cm7(5-)', 'hdim'],
      ['Cm5-/7', 'hdim'],
      ['Cø', 'hdim'],
    ]
    for (const [name, family] of cases) {
      const chord = parseChordName(name)
      expect(chord, name).not.toBeNull()
      expect(chord!.family, name).toBe(family)
    }
  })

  it('barra seguida de nota é baixo; seguida de número é extensão', () => {
    expect(parseChordName('C/E')).toMatchObject({ root: 0, family: 'maj', bass: 4 })
    expect(parseChordName('D/F#')).toMatchObject({ root: 2, family: 'maj', bass: 6 })
    expect(parseChordName('Am7/G')).toMatchObject({ root: 9, family: 'min', bass: 7 })
    expect(parseChordName('C7/Bb')).toMatchObject({ root: 0, family: 'dom', bass: 10 })
    expect(parseChordName('C7/9')).toMatchObject({ root: 0, family: 'dom', bass: null })
    expect(parseChordName('C6/9')).toMatchObject({ root: 0, family: 'maj', bass: null })
  })

  it('aceita espaços em volta', () => {
    expect(parseChordName('  G7 ')).toMatchObject({ root: 7, family: 'dom' })
  })

  it('devolve null para o que não é acorde', () => {
    for (const text of ['', 'H', 'Refrão', 'Coro', 'Bis', 'Intro', '2x', 'c', 'IIm', 'Do']) {
      expect(parseChordName(text), text).toBeNull()
    }
  })
})

describe('familyFromSuffix', () => {
  it('lê o sufixo sem a fundamental', () => {
    expect(familyFromSuffix('')).toBe('maj')
    expect(familyFromSuffix('m')).toBe('min')
    expect(familyFromSuffix('7')).toBe('dom')
    expect(familyFromSuffix('º')).toBe('dim')
    expect(familyFromSuffix('m7(b5)')).toBe('hdim')
  })
})
