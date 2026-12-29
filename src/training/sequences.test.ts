import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERRED_KEYS,
  degreeSemitones,
  isSecondaryDominant,
  keyName,
  levelAdditions,
  levelVocabulary,
  parseDegreeLabel,
  songLevel,
  type Level,
  type Mode,
} from '../theory/index.ts'
import { CLICHES, clicheLabel, clichesFor } from './cliches.ts'
import { seededRng } from './random.ts'
import {
  SEQUENCE_LENGTH,
  allowedNext,
  eligibleKeys,
  generateByGrammar,
  generateSequence,
  pickCliche,
  pickKey,
} from './sequences.ts'

const LEVELS: Level[] = [1, 2, 3, 4]
const CASES: Array<[Level, Mode]> = [
  [1, 'major'],
  [2, 'major'],
  [3, 'major'],
  [4, 'major'],
  [4, 'minor'],
]
const SAMPLES = 400

function semitones(degree: string): number {
  return degreeSemitones(parseDegreeLabel(degree)!)
}

describe('clichês (sementes da SPEC)', () => {
  it('a lista é a da SPEC, por nível', () => {
    const byLevel = (level: Level) => CLICHES.filter((c) => c.level === level).map((c) => clicheLabel(c.degrees))
    expect(byLevel(1)).toEqual(['I–IV–V7–I', 'I–V7–I–IV', 'I–IV–I–V7'])
    expect(byLevel(2)).toEqual(['I–VIm–IIm–V7', 'I–IIm–V7–I', 'VIm–IIm–V7–I', 'I–VIm–IV–V7'])
    expect(byLevel(3)).toEqual(['I–VI7–IIm–V7', 'I–I7–IV–V7', 'I–II7–V7–I', 'IIIm–VI7–IIm–V7'])
    expect(byLevel(4)).toEqual(['I–I7–IV–IVm', 'Im–IVm–V7–Im', 'Im–bVII–bVI–V7'])
  })

  it('cada clichê está no nível em que todos os acordes dele existem', () => {
    for (const cliche of CLICHES) {
      expect(songLevel(cliche.degrees), clicheLabel(cliche.degrees)).toBe(cliche.level)
      const vocabulary = levelVocabulary(cliche.level, cliche.mode)
      for (const degree of cliche.degrees) expect(vocabulary, clicheLabel(cliche.degrees)).toContain(degree)
    }
  })

  it('separa clichês de tom maior e de tom menor', () => {
    expect(clichesFor(4, 'minor').map((c) => clicheLabel(c.degrees))).toEqual(['Im–IVm–V7–Im', 'Im–bVII–bVI–V7'])
    expect(clichesFor(3, 'minor')).toEqual([])
    expect(clichesFor(1, 'major')).toHaveLength(3)
    expect(clichesFor(4, 'major')).toHaveLength(12)
  })

  it('todos têm quatro acordes', () => {
    for (const cliche of CLICHES) expect(cliche.degrees).toHaveLength(SEQUENCE_LENGTH)
  })
})

describe('gerador por gramática', () => {
  for (const [level, mode] of CASES) {
    const name = `nível ${level}, tom ${mode === 'major' ? 'maior' : 'menor'}`

    it(`${name}: quatro acordes do vocabulário, sem repetir em seguida`, () => {
      const rng = seededRng(level * 10 + (mode === 'minor' ? 1 : 0))
      const vocabulary = levelVocabulary(level, mode)
      for (let i = 0; i < SAMPLES; i++) {
        const sequence = generateByGrammar(level, mode, rng)!
        expect(sequence).toHaveLength(SEQUENCE_LENGTH)
        sequence.forEach((degree, index) => {
          expect(vocabulary, sequence.join('–')).toContain(degree)
          if (index > 0) expect(degree, sequence.join('–')).not.toBe(sequence[index - 1])
        })
      }
    })

    it(`${name}: cada passo é um caminho da gramática`, () => {
      const rng = seededRng(100 + level)
      for (let i = 0; i < SAMPLES; i++) {
        const sequence = generateByGrammar(level, mode, rng)!
        for (let index = 1; index < sequence.length; index++) {
          expect(allowedNext(mode, sequence[index - 1]), sequence.join('–')).toContain(sequence[index])
        }
      }
    })

    it(`${name}: dominante secundário sempre resolve uma quinta abaixo e nunca fica no fim`, () => {
      const rng = seededRng(200 + level)
      for (let i = 0; i < SAMPLES; i++) {
        const sequence = generateByGrammar(level, mode, rng)!
        sequence.forEach((degree, index) => {
          if (!isSecondaryDominant(degree)) return
          expect(index, sequence.join('–')).toBeLessThan(sequence.length - 1)
          const interval = (semitones(degree) - semitones(sequence[index + 1]) + 12) % 12
          expect(interval, sequence.join('–')).toBe(7)
        })
      }
    })

    it(`${name}: termina em repouso ou em suspensão`, () => {
      const rng = seededRng(300 + level)
      const endings = mode === 'major' ? ['I', 'V7', 'IV', 'VIm'] : ['Im', 'V7']
      for (let i = 0; i < SAMPLES; i++) {
        const sequence = generateByGrammar(level, mode, rng)!
        expect(endings, sequence.join('–')).toContain(sequence[sequence.length - 1])
      }
    })

    it(`${name}: a maioria das sequências usa o que o nível traz de novo`, () => {
      const rng = seededRng(400 + level)
      const additions = levelAdditions(level, mode)
      let withNew = 0
      for (let i = 0; i < SAMPLES; i++) {
        if (generateByGrammar(level, mode, rng)!.some((degree) => additions.includes(degree))) withNew++
      }
      expect(withNew / SAMPLES).toBeGreaterThan(0.7)
    })

    it(`${name}: não gera vaivém A–B–A–B`, () => {
      const rng = seededRng(450 + level)
      for (let i = 0; i < SAMPLES; i++) {
        const [a, b, c, d] = generateByGrammar(level, mode, rng)!
        expect(a === c && b === d, [a, b, c, d].join('–')).toBe(false)
      }
    })

    it(`${name}: não gera sempre a mesma coisa`, () => {
      const rng = seededRng(500 + level)
      const distinct = new Set<string>()
      for (let i = 0; i < 300; i++) distinct.add(generateByGrammar(level, mode, rng)!.join('–'))
      expect(distinct.size).toBeGreaterThan(level === 1 ? 5 : 12)
    })
  }

  it('todo acorde de cada vocabulário aparece em alguma sequência', () => {
    for (const [level, mode] of CASES) {
      const rng = seededRng(600 + level)
      const seen = new Set<string>()
      for (let i = 0; i < 5000; i++) for (const degree of generateByGrammar(level, mode, rng)!) seen.add(degree)
      expect([...seen].sort(), `nível ${level} ${mode}`).toEqual(levelVocabulary(level, mode).sort())
    }
  })

  it('tom menor não tem sequência abaixo do nível 4', () => {
    expect(generateByGrammar(2, 'minor', seededRng(1))).toBeNull()
  })

  it('a mesma semente dá a mesma sequência', () => {
    expect(generateByGrammar(3, 'major', seededRng(42))).toEqual(generateByGrammar(3, 'major', seededRng(42)))
  })
})

describe('generateSequence', () => {
  it('mistura clichês e sequências da gramática', () => {
    for (const [level, mode] of CASES) {
      const rng = seededRng(700 + level)
      const sources = { cliche: 0, grammar: 0 }
      for (let i = 0; i < 1000; i++) sources[generateSequence(level, mode, rng).source]++
      expect(sources.cliche, `nível ${level} ${mode}`).toBeGreaterThan(250)
      expect(sources.grammar, `nível ${level} ${mode}`).toBeGreaterThan(450)
    }
  })

  it('nunca passa do nível pedido', () => {
    for (const level of LEVELS) {
      const rng = seededRng(800 + level)
      for (let i = 0; i < 1000; i++) {
        expect(songLevel(generateSequence(level, 'major', rng).degrees)).toBeLessThanOrEqual(level)
      }
    }
  })

  it('pickCliche prefere os clichês do próprio nível', () => {
    const rng = seededRng(9)
    let own = 0
    for (let i = 0; i < 1000; i++) if (songLevel(pickCliche(3, 'major', rng)!) === 3) own++
    expect(own).toBeGreaterThan(500)
    expect(pickCliche(2, 'minor', rng)).toBeNull()
  })
})

describe('tons do exercício', () => {
  it('até o nível 3, só os tons maiores dos preferidos', () => {
    expect(eligibleKeys(1, DEFAULT_PREFERRED_KEYS).map(keyName)).toEqual(['C', 'D', 'E', 'F', 'G', 'A'])
    expect(eligibleKeys(3, DEFAULT_PREFERRED_KEYS).map(keyName)).toEqual(['C', 'D', 'E', 'F', 'G', 'A'])
  })

  it('no nível 4 entram os menores', () => {
    expect(eligibleKeys(4, DEFAULT_PREFERRED_KEYS).map(keyName)).toEqual([
      'C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em', 'Bm',
    ])
  })

  it('se nenhum preferido serve, vale Dó maior', () => {
    expect(eligibleKeys(2, [{ tonic: 9, mode: 'minor' }]).map(keyName)).toEqual(['C'])
  })

  it('pickKey sorteia entre os tons possíveis', () => {
    const rng = seededRng(3)
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) seen.add(keyName(pickKey(1, DEFAULT_PREFERRED_KEYS, rng)))
    expect([...seen].sort()).toEqual(['A', 'C', 'D', 'E', 'F', 'G'])
  })
})
