import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERRED_KEYS,
  chordToDegree,
  degreeSemitones,
  degreeToChord,
  levelVocabulary,
  parseChordName,
  parseDegreeLabel,
  parseKeyName,
  type Level,
} from '../theory/index.ts'
import { FLASH_OPTION_COUNT, generateFlashQuestion, type FlashKind, type FlashQuestion } from './flash.ts'
import { seededRng } from './random.ts'

const LEVELS: Level[] = [1, 2, 3, 4]
const SAMPLES = 300

function questions(level: Level, seed: number, count = SAMPLES): FlashQuestion[] {
  const rng = seededRng(seed)
  const result: FlashQuestion[] = []
  for (let i = 0; i < count; i++) {
    result.push(generateFlashQuestion(level, DEFAULT_PREFERRED_KEYS, rng, result[result.length - 1]))
  }
  return result
}

describe('perguntas do M-A', () => {
  for (const level of LEVELS) {
    it(`nível ${level}: quatro alternativas distintas, uma única certa`, () => {
      for (const question of questions(level, level)) {
        expect(question.options, question.prompt).toHaveLength(FLASH_OPTION_COUNT)
        expect(new Set(question.options.map((option) => option.label)).size, question.prompt).toBe(FLASH_OPTION_COUNT)
        const right = question.options.filter((option) => option.degree === question.expected)
        expect(right, question.prompt).toHaveLength(1)
      }
    })

    it(`nível ${level}: a resposta certa confere com o motor de teoria`, () => {
      for (const question of questions(level, 10 + level)) {
        const right = question.options.find((option) => option.degree === question.expected)!
        expect(degreeToChord(question.key, question.expected), question.prompt).toBe(question.chord)
        if (question.kind === 'chord-to-degree') {
          expect(right.label).toBe(question.expected)
          expect(chordToDegree(question.key, question.chord)).toBe(question.expected)
        } else {
          expect(right.label).toBe(question.chord)
        }
      }
    })

    it(`nível ${level}: o grau perguntado é do vocabulário do nível`, () => {
      for (const question of questions(level, 20 + level)) {
        expect(levelVocabulary(level, question.key.mode), question.prompt).toContain(question.expected)
      }
    })

    it(`nível ${level}: só usa tons em que o nível tem vocabulário`, () => {
      const modes = new Set(questions(level, 30 + level).map((question) => question.key.mode))
      expect([...modes].sort()).toEqual(level === 4 ? ['major', 'minor'] : ['major'])
    })

    it(`nível ${level}: não repete a mesma pergunta em seguida`, () => {
      const list = questions(level, 40 + level)
      for (let i = 1; i < list.length; i++) {
        const [a, b] = [list[i - 1], list[i]]
        const same = a.kind === b.kind && a.expected === b.expected && a.key.tonic === b.key.tonic && a.key.mode === b.key.mode
        expect(same, `${a.prompt} / ${b.prompt}`).toBe(false)
      }
    })
  }

  it('"que acorde prepara" só aparece do nível 3 em diante', () => {
    const kinds = (level: Level) => new Set<FlashKind>(questions(level, 50 + level).map((question) => question.kind))
    expect(kinds(1).has('prepares')).toBe(false)
    expect(kinds(2).has('prepares')).toBe(false)
    expect(kinds(3).has('prepares')).toBe(true)
    expect(kinds(4).has('prepares')).toBe(true)
    for (const level of LEVELS) {
      expect(kinds(level).has('degree-to-chord')).toBe(true)
      expect(kinds(level).has('chord-to-degree')).toBe(true)
    }
  })

  it('em "que acorde prepara", a resposta é um dominante uma quinta acima do alvo', () => {
    const semitones = (degree: string) => degreeSemitones(parseDegreeLabel(degree)!)
    for (const question of questions(4, 60, 1000).filter((item) => item.kind === 'prepares')) {
      const target = question.prompt.match(/prepara o (.+)\?$/)![1]
      const targetDegree = chordToDegree(question.key, target)
      expect(parseChordName(question.chord)!.family, question.prompt).toBe('dom')
      expect((semitones(question.expected) - semitones(targetDegree) + 12) % 12, question.prompt).toBe(7)
      // Todas as alternativas são acordes com sétima da dominante.
      for (const option of question.options) expect(parseChordName(option.label)!.family).toBe('dom')
    }
  })

  it('os textos seguem os exemplos da SPEC', () => {
    const a = parseKeyName('A')!
    const d = parseKeyName('D')!
    const c = parseKeyName('C')!
    const all = [
      ...questions(2, 70, 1500).filter((item) => item.key.tonic === a.tonic || item.key.tonic === d.tonic),
      ...questions(3, 71, 1500).filter((item) => item.key.tonic === c.tonic),
    ]
    const prompts = new Set(all.map((item) => item.prompt))
    expect(prompts).toContain('Em Lá maior, qual é o VIm?')
    expect(prompts).toContain('Em Ré maior, o Bm é que grau?')
    expect(prompts).toContain('Em Dó maior, que acorde prepara o Dm?')
  })

  it('as alternativas erradas são do nível atual ou do seguinte', () => {
    for (const level of LEVELS) {
      for (const question of questions(level, 80 + level).filter((item) => item.kind !== 'prepares')) {
        const next = Math.min(level + 1, 4) as Level
        const allowed = new Set([...levelVocabulary(level, question.key.mode), ...levelVocabulary(next, question.key.mode)])
        for (const option of question.options) expect(allowed, question.prompt).toContain(option.degree)
      }
    }
  })

  it('no nível 1, com só três graus, a quarta alternativa vem do nível 2', () => {
    for (const question of questions(1, 85).filter((item) => item.kind === 'chord-to-degree')) {
      const outside = question.options.filter((option) => !['I', 'IV', 'V7'].includes(option.label))
      expect(outside.length).toBeGreaterThanOrEqual(1)
      for (const option of outside) expect(['IIm', 'VIm']).toContain(option.label)
    }
  })

  it('respeita os tons preferidos', () => {
    const rng = seededRng(90)
    const only = [parseKeyName('G')!]
    for (let i = 0; i < 100; i++) {
      expect(generateFlashQuestion(2, only, rng).key).toEqual(only[0])
    }
  })
})
