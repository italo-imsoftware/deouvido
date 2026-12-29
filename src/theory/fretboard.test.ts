import { describe, expect, it } from 'vitest'
import {
  POSITION_OVERRIDES,
  STANDARD_TUNING,
  chordPositions,
  chordTones,
  formatPosition,
  generatePositions,
  isChordPosition,
  overridePosition,
  parseChordName,
  parsePosition,
  positionNotes,
  positionSpan,
  type ChordFamily,
} from './index.ts'

// ---------------------------------------------------------------------------
// Fixtures da SPEC, seção 5.4: casas da 4ª para a 1ª corda, afinação Ré–Sol–Si–Ré
// ---------------------------------------------------------------------------

const SPEC_POSITIONS: Record<string, string> = {
  G: '0000',
  C: '2012',
  D: '0234',
  A: '2222',
  E: '2102',
  F: '3213',
  Am: '2212',
  Em: '2002',
  Dm: '0233',
  Bm: '4434',
  'F#m': '4224',
  G7: '0003',
  D7: '0214',
  E7: '2100',
  A7: '2225',
  C7: '2312',
  B7: '1201',
}

/** Notas de cada posição, conferidas à mão a partir da afinação D4–G4–B4–D5. */
const SPEC_NOTES: Record<string, string[]> = {
  G: ['D', 'G', 'B', 'D'],
  C: ['E', 'G', 'C', 'E'],
  D: ['D', 'A', 'D', 'F#'],
  A: ['E', 'A', 'C#', 'E'],
  E: ['E', 'G#', 'B', 'E'],
  F: ['F', 'A', 'C', 'F'],
  Am: ['E', 'A', 'C', 'E'],
  Em: ['E', 'G', 'B', 'E'],
  Dm: ['D', 'A', 'D', 'F'],
  Bm: ['F#', 'B', 'D', 'F#'],
  'F#m': ['F#', 'A', 'C#', 'F#'],
  G7: ['D', 'G', 'B', 'F'],
  D7: ['D', 'A', 'C', 'F#'],
  E7: ['E', 'G#', 'B', 'D'],
  A7: ['E', 'A', 'C#', 'G'],
  C7: ['E', 'A#', 'C', 'E'],
  B7: ['D#', 'A', 'B', 'D#'],
}

/**
 * Digitações que o usuário usa no lugar das da SPEC (validação do M1), com as
 * notas conferidas à mão. São formas fechadas, sem corda solta.
 */
const USER_POSITIONS: Record<string, { position: string; notes: string[] }> = {
  G: { position: '5435', notes: ['G', 'B', 'D', 'G'] },
  G7: { position: '3435', notes: ['F', 'B', 'D', 'G'] },
  D: { position: '4234', notes: ['F#', 'A', 'D', 'F#'] },
  A7: { position: '5657', notes: ['G', 'C#', 'E', 'A'] },
}

/** O que o app usa: a tabela da SPEC com as trocas do usuário. */
const APP_POSITIONS: Record<string, string> = {
  ...SPEC_POSITIONS,
  ...Object.fromEntries(Object.entries(USER_POSITIONS).map(([chord, { position }]) => [chord, position])),
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FAMILIES: ChordFamily[] = ['maj', 'min', 'dom', 'dim', 'hdim']

function noteNames(position: number[]): string[] {
  return positionNotes(position).map((midi) => NOTE_NAMES[midi % 12])
}

describe('afinação', () => {
  it('padrão Ré–Sol–Si–Ré: D4, G4, B4, D5', () => {
    expect([...STANDARD_TUNING]).toEqual([62, 67, 71, 74])
    expect(noteNames([0, 0, 0, 0])).toEqual(['D', 'G', 'B', 'D'])
  })
})

describe('posições da SPEC 5.4', () => {
  it('o arquivo de sobreposições é a tabela da SPEC com as trocas do usuário', () => {
    expect(POSITION_OVERRIDES['62-67-71-74']).toEqual(APP_POSITIONS)
  })

  for (const [chordName, text] of Object.entries(SPEC_POSITIONS)) {
    it(`${chordName} = ${text}`, () => {
      const chord = parseChordName(chordName)!
      const position = parsePosition(text)!

      // As notas que soam são as conferidas.
      expect(noteNames(position)).toEqual(SPEC_NOTES[chordName])
      // A posição toca o acorde: só notas dele, sem faltar nota obrigatória.
      expect(isChordPosition(position, chord.root, chord.family)).toBe(true)
      // E o gerador também chega nela.
      const generated = generatePositions(chord.root, chord.family, STANDARD_TUNING, { limit: 500 })
      expect(generated.map(formatPosition)).toContain(text)
    })
  }

  for (const [chordName, { position: text, notes }] of Object.entries(USER_POSITIONS)) {
    it(`posição do usuário: ${chordName} = ${text}`, () => {
      const chord = parseChordName(chordName)!
      const position = parsePosition(text)!
      expect(noteNames(position)).toEqual(notes)
      expect(isChordPosition(position, chord.root, chord.family)).toBe(true)
      // Forma fechada: nenhuma corda solta, mão dentro de quatro casas.
      expect(Math.min(...position)).toBeGreaterThan(0)
      expect(positionSpan(position)).toBeLessThanOrEqual(4)
      const generated = generatePositions(chord.root, chord.family, STANDARD_TUNING, { limit: 500 })
      expect(generated.map(formatPosition)).toContain(text)
    })
  }

  it('a sobreposição tem prioridade sobre o gerador, em todos os acordes da lista', () => {
    for (const [chordName, text] of Object.entries(APP_POSITIONS)) {
      expect(formatPosition(chordPositions(chordName)[0]), chordName).toBe(text)
    }
  })

  it('a sobreposição vale para qualquer grafia e extensão do acorde', () => {
    expect(formatPosition(chordPositions('Gbm')[0])).toBe('4224')
    expect(formatPosition(chordPositions('C7M')[0])).toBe('2012')
    expect(formatPosition(chordPositions('Am7')[0])).toBe('2212')
    expect(formatPosition(chordPositions('G7(9)')[0])).toBe('3435')
    expect(formatPosition(chordPositions('C/E')[0])).toBe('2012')
  })

  it('a sobreposição não aparece repetida na lista', () => {
    const positions = chordPositions('G7').map(formatPosition)
    expect(new Set(positions).size).toBe(positions.length)
  })
})

describe('gerador de posições', () => {
  it('toda fundamental e toda família têm posição na afinação padrão', () => {
    for (let root = 0; root < 12; root++) {
      for (const family of FAMILIES) {
        const positions = generatePositions(root, family)
        expect(positions.length, `${NOTE_NAMES[root]} ${family}`).toBeGreaterThan(0)
      }
    }
  })

  it('toda posição gerada tem quatro cordas, cabe em 4 casas e toca o acorde', () => {
    for (let root = 0; root < 12; root++) {
      for (const family of FAMILIES) {
        for (const position of generatePositions(root, family, STANDARD_TUNING, { limit: 500 })) {
          const label = `${NOTE_NAMES[root]} ${family} ${formatPosition(position)}`
          expect(position, label).toHaveLength(4)
          expect(positionSpan(position), label).toBeLessThanOrEqual(4)
          expect(Math.max(...position), label).toBeLessThanOrEqual(12)
          expect(Math.min(...position), label).toBeGreaterThanOrEqual(0)
          expect(isChordPosition(position, root, family), label).toBe(true)
        }
      }
    }
  })

  it('prefere posições baixas: a casa mais alta nunca diminui ao longo da lista', () => {
    for (let root = 0; root < 12; root++) {
      for (const family of FAMILIES) {
        const highest = generatePositions(root, family).map((position) => Math.max(...position))
        expect(highest, `${NOTE_NAMES[root]} ${family}`).toEqual([...highest].sort((a, b) => a - b))
      }
    }
  })

  it('primeira posição de acordes sem sobreposição (conferidas à mão)', () => {
    const first = (name: string) => formatPosition(chordPositions(name)[0])
    expect(first('Gm')).toBe('0335') // D Bb D G
    expect(first('Ab')).toBe('1111') // Eb Ab C Eb
    expect(first('Eb')).toBe('5345') // G Bb Eb G
    expect(first('Bm7(b5)')).toBe('0203') // D A B F
    expect(first('Cº')).toBe('1214') // Eb A C Gb
  })

  it('sem sobreposição, o gerador já acerta as posições mais baixas da SPEC', () => {
    const first = (name: string) => {
      const chord = parseChordName(name)!
      return formatPosition(generatePositions(chord.root, chord.family)[0])
    }
    expect(first('G')).toBe('0000')
    expect(first('G7')).toBe('0003')
    expect(first('D7')).toBe('0214')
    expect(first('A7')).toBe('2225')
    expect(first('C7')).toBe('2312')
    expect(first('B7')).toBe('1201')
  })

  it('com sétima da dominante a quinta pode faltar; nas tríades, não', () => {
    expect(chordTones(0, 'dom')).toEqual({ required: [0, 4, 10], optional: [7] })
    expect(chordTones(0, 'maj')).toEqual({ required: [0, 4, 7], optional: [] })
    // 2012 é Dó maior, mas não é C7 (falta a sétima).
    expect(isChordPosition([2, 0, 1, 2], 0, 'maj')).toBe(true)
    expect(isChordPosition([2, 0, 1, 2], 0, 'dom')).toBe(false)
    // 0000 não é Sol menor.
    expect(isChordPosition([0, 0, 0, 0], 7, 'min')).toBe(false)
  })

  it('respeita os limites pedidos', () => {
    expect(generatePositions(7, 'maj', STANDARD_TUNING, { limit: 3 })).toHaveLength(3)
    for (const position of generatePositions(3, 'maj', STANDARD_TUNING, { maxFret: 5, limit: 500 })) {
      expect(Math.max(...position)).toBeLessThanOrEqual(5)
    }
    for (const position of generatePositions(0, 'maj', STANDARD_TUNING, { maxSpan: 2, limit: 500 })) {
      expect(positionSpan(position)).toBeLessThanOrEqual(2)
    }
  })
})

describe('afinação configurável', () => {
  const DGBE = [62, 67, 71, 76]

  it('as sobreposições só valem para a afinação delas', () => {
    expect(overridePosition(7, 'maj', STANDARD_TUNING)).toEqual([5, 4, 3, 5])
    expect(overridePosition(7, 'maj', DGBE)).toBeNull()
  })

  it('o gerador usa a afinação pedida', () => {
    // Ré–Sol–Si–Mi: Sol maior é 0003 (D G B G).
    expect(formatPosition(chordPositions('G', DGBE)[0])).toBe('0003')
    for (const position of chordPositions('Am', DGBE)) {
      expect(isChordPosition(position, 9, 'min', DGBE)).toBe(true)
    }
  })
})

describe('formato das posições', () => {
  it('lê e escreve', () => {
    expect(parsePosition('2012')).toEqual([2, 0, 1, 2])
    expect(parsePosition('10-9-8-10')).toEqual([10, 9, 8, 10])
    expect(parsePosition('2 0 1 2')).toEqual([2, 0, 1, 2])
    expect(formatPosition([2, 0, 1, 2])).toBe('2012')
    expect(formatPosition([10, 9, 8, 10])).toBe('10-9-8-10')
    expect(parsePosition('')).toBeNull()
    expect(parsePosition('20x2')).toBeNull()
  })

  it('abertura conta só as cordas presas', () => {
    expect(positionSpan([0, 0, 0, 0])).toBe(0)
    expect(positionSpan([0, 2, 3, 4])).toBe(3)
    expect(positionSpan([2, 2, 2, 5])).toBe(4)
    expect(positionSpan([0, 2, 1, 4])).toBe(4)
  })
})
