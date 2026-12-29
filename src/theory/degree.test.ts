import { describe, expect, it } from 'vitest'
import {
  canonicalDegreeLabel,
  canonicalDegree,
  degreeFromSemitones,
  degreeSemitones,
  formatDegree,
  normalizeDegreeLabel,
  parseDegreeLabel,
  sameDegree,
} from './index.ts'

describe('parseDegreeLabel', () => {
  it('exemplo da SPEC: "bVII"', () => {
    expect(parseDegreeLabel('bVII')).toEqual({ step: 6, accidental: -1, family: 'maj' })
  })

  it('lê os rótulos usados no modelo de dados', () => {
    expect(parseDegreeLabel('I')).toEqual({ step: 0, accidental: 0, family: 'maj' })
    expect(parseDegreeLabel('IIm')).toEqual({ step: 1, accidental: 0, family: 'min' })
    expect(parseDegreeLabel('IIIm')).toEqual({ step: 2, accidental: 0, family: 'min' })
    expect(parseDegreeLabel('IV')).toEqual({ step: 3, accidental: 0, family: 'maj' })
    expect(parseDegreeLabel('IVm')).toEqual({ step: 3, accidental: 0, family: 'min' })
    expect(parseDegreeLabel('V7')).toEqual({ step: 4, accidental: 0, family: 'dom' })
    expect(parseDegreeLabel('VI7')).toEqual({ step: 5, accidental: 0, family: 'dom' })
    expect(parseDegreeLabel('VIm')).toEqual({ step: 5, accidental: 0, family: 'min' })
    expect(parseDegreeLabel('VII7')).toEqual({ step: 6, accidental: 0, family: 'dom' })
    expect(parseDegreeLabel('VIIm7(b5)')).toEqual({ step: 6, accidental: 0, family: 'hdim' })
    expect(parseDegreeLabel('IIm7(b5)')).toEqual({ step: 1, accidental: 0, family: 'hdim' })
    expect(parseDegreeLabel('bIII')).toEqual({ step: 2, accidental: -1, family: 'maj' })
    expect(parseDegreeLabel('bVI')).toEqual({ step: 5, accidental: -1, family: 'maj' })
    expect(parseDegreeLabel('#IVº')).toEqual({ step: 3, accidental: 1, family: 'dim' })
    expect(parseDegreeLabel('Im')).toEqual({ step: 0, accidental: 0, family: 'min' })
  })

  it('extensões não mudam a família', () => {
    expect(parseDegreeLabel('I7M')!.family).toBe('maj')
    expect(parseDegreeLabel('IIm7')!.family).toBe('min')
    expect(parseDegreeLabel('V7(9)')!.family).toBe('dom')
  })

  it('devolve null para o que não é grau', () => {
    for (const text of ['', 'VIII', 'X', 'ii', 'C7', 'V7/II', 'bb']) {
      expect(parseDegreeLabel(text), text).toBeNull()
    }
  })
})

describe('formatDegree', () => {
  it('ida e volta dos rótulos canônicos', () => {
    const labels = [
      'I', 'IIm', 'IIIm', 'IV', 'V7', 'VIm', 'VIIm7(b5)',
      'I7', 'II7', 'III7', 'VI7', 'VII7', 'IVm', 'bVII', '#IVº',
      'Im', 'IIm7(b5)', 'bIII', 'bVI',
    ]
    for (const label of labels) {
      expect(formatDegree(parseDegreeLabel(label)!), label).toBe(label)
      expect(normalizeDegreeLabel(label), label).toBe(label)
    }
  })

  it('escreve o que recebe, sem canonizar', () => {
    expect(formatDegree({ step: 4, accidental: 0, family: 'maj' })).toBe('V')
    expect(formatDegree({ step: 4, accidental: -1, family: 'dom' })).toBe('bV7')
  })
})

describe('forma canônica', () => {
  it('semitons acima da tônica', () => {
    const semitones = ['I', 'bII', 'II', 'bIII', 'III', 'IV', '#IV', 'V', 'bVI', 'VI', 'bVII', 'VII'].map((label) =>
      degreeSemitones(parseDegreeLabel(label)!),
    )
    expect(semitones).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('"V" e "V7" são o mesmo item; "I" e "I7" não', () => {
    expect(normalizeDegreeLabel('V')).toBe('V7')
    expect(sameDegree('V', 'V7')).toBe(true)
    expect(sameDegree('I', 'I7')).toBe(false)
    expect(sameDegree('IV', 'IVm')).toBe(false)
    expect(sameDegree('VIm', 'VI7')).toBe(false)
  })

  it('rótulo canônico sem lançar erro: `null` para o que não é grau', () => {
    expect(canonicalDegreeLabel('V')).toBe('V7')
    expect(canonicalDegreeLabel('bV7')).toBe('#IV7')
    expect(canonicalDegreeLabel('IIm')).toBe('IIm')
    for (const text of ['C:major', 'SD', 'I–IV–V7–I', '', 'Am']) expect(canonicalDegreeLabel(text), text).toBeNull()
    expect(() => normalizeDegreeLabel('C:major')).toThrow()
  })

  it('grafias equivalentes viram o nome padrão', () => {
    expect(normalizeDegreeLabel('bV7')).toBe('#IV7')
    expect(normalizeDegreeLabel('#V')).toBe('bVI')
    expect(normalizeDegreeLabel('bIIIº')).toBe('#IIº')
    expect(normalizeDegreeLabel('IIm7')).toBe('IIm')
    expect(normalizeDegreeLabel('I7M')).toBe('I')
    expect(sameDegree('#Vº', 'bVIº')).toBe(true)
  })

  it('degreeFromSemitones cobre as doze notas', () => {
    const labels = Array.from({ length: 12 }, (_, semitones) => formatDegree(degreeFromSemitones(semitones, 'min')))
    expect(labels).toEqual(['Im', 'bIIm', 'IIm', 'bIIIm', 'IIIm', 'IVm', '#IVm', 'Vm', 'bVIm', 'VIm', 'bVIIm', 'VIIm'])
    const diminished = Array.from({ length: 12 }, (_, semitones) => formatDegree(degreeFromSemitones(semitones, 'dim')))
    expect(diminished).toEqual(['Iº', '#Iº', 'IIº', '#IIº', 'IIIº', 'IVº', '#IVº', 'Vº', '#Vº', 'VIº', '#VIº', 'VIIº'])
  })

  it('canonicalDegree é idempotente', () => {
    for (const label of ['V', 'bV7', '#V', 'bIIIº', 'VIm', '#IVº']) {
      const once = canonicalDegree(parseDegreeLabel(label)!)
      expect(canonicalDegree(once)).toEqual(once)
    }
  })

  it('rótulo inválido lança erro ou não casa', () => {
    expect(() => normalizeDegreeLabel('H')).toThrow(/Grau inválido/)
    expect(sameDegree('H', 'I')).toBe(false)
  })
})
