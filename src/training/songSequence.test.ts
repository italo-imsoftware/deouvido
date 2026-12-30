import { describe, expect, it } from 'vitest'
import type { Attempt, Section, Song } from '../data/types.ts'
import { degreeToChord, parseKeyName } from '../theory/index.ts'
import { seededRng } from './random.ts'
import {
  OTHER_KINDS,
  OTHER_ROOTS,
  drawSection,
  gradeAligned,
  gradeSlots,
  partLevel,
  partPalette,
  rekeySections,
  restateDegree,
  sectionKey,
  sectionWindow,
  sequenceAttempts,
  sequenceFeedback,
  sequenceScore,
  trainableSections,
  uniquePartName,
  type SequenceSlot,
} from './songSequence.ts'

const key = (name: string) => parseKeyName(name)!
const section = (fields: Partial<Section> = {}): Section => ({
  id: 'refrao',
  name: 'Refrão',
  chords: ['I', 'VIm', 'IIm', 'V7'].map((degree) => ({ degree })),
  ...fields,
})
const song = (fields: Partial<Song> = {}): Song => ({
  id: 'm1',
  title: 'Exemplo',
  videoId: 'M7lc1UVf-VE',
  key: key('D'),
  sections: [section()],
  verified: false,
  playable: 'unknown',
  ...fields,
})
/** "I=I, VIm×IIm, IV×-, -×V7" */
const show = (slots: readonly SequenceSlot[]) =>
  slots.map((slot) => `${slot.expected ?? '-'}${slot.correct ? '=' : '×'}${slot.answered ?? '-'}`).join(', ')

describe('a parte', () => {
  it('usa o tom da música, ou o dela quando modula', () => {
    expect(sectionKey(song(), section())).toEqual(key('D'))
    expect(sectionKey(song(), section({ key: key('E') }))).toEqual(key('E'))
    expect(sectionKey(song({ key: undefined }), section())).toBeUndefined()
  })

  it('dá para treinar a que tem acordes e tom', () => {
    expect(trainableSections(song())).toHaveLength(1)
    expect(trainableSections(song({ sections: [section({ chords: [] })] }))).toEqual([])
    expect(trainableSections(song({ key: undefined }))).toEqual([])
    expect(trainableSections(song({ key: undefined, sections: [section({ key: key('E') })] }))).toHaveLength(1)
  })

  it('toca do começo marcado; sem marca, do trecho do treino ou do começo da música', () => {
    expect(sectionWindow(song(), section({ start: 40, end: 62 }))).toEqual({ start: 40, end: 62 })
    expect(sectionWindow(song({ excerpt: { start: 25 } }), section())).toEqual({ start: 25 })
    expect(sectionWindow(song(), section())).toEqual({ start: 0 })
    // Fim antes do começo não vale.
    expect(sectionWindow(song(), section({ start: 40, end: 30 }))).toEqual({ start: 40 })
    expect(sectionWindow(song({ excerpt: { start: 25 } }), section({ end: 20 }))).toEqual({ start: 25 })
  })

  it('o nome não se repete dentro da música', () => {
    expect(uniquePartName('Refrão', [])).toBe('Refrão')
    expect(uniquePartName('Refrão', [{ name: 'Refrão' }])).toBe('Refrão 2')
    expect(uniquePartName('Refrão', [{ name: 'Refrão' }, { name: 'Refrão 2' }])).toBe('Refrão 3')
  })
})

describe('paleta', () => {
  it('sobe até o nível dos acordes da parte, e nunca desce do escolhido', () => {
    expect(partLevel(1, ['I', 'IV', 'V7'])).toBe(1)
    expect(partLevel(1, ['I', 'VIm', 'IIm', 'V7'])).toBe(2)
    expect(partLevel(2, ['I', 'VI7', 'IIm', 'V7'])).toBe(3)
    expect(partLevel(4, ['I', 'V7'])).toBe(4)
    expect(partLevel(3, [])).toBe(3)
  })

  it('traz o vocabulário do nível; em tom menor, o do campo menor', () => {
    expect(partPalette(1, 'major')).toEqual(['I', 'IV', 'V7'])
    expect(partPalette(2, 'major')).toEqual(['I', 'IIm', 'IV', 'V7', 'VIm'])
    expect(partPalette(1, 'minor')).toEqual(['Im', 'IIm7(b5)', 'bIII', 'IVm', 'V7', 'bVI', 'bVII'])
  })

  it('"Outro acorde" alcança qualquer nota e tipo, em qualquer tom', () => {
    for (const root of OTHER_ROOTS) {
      for (const { suffix } of OTHER_KINDS) {
        expect(degreeToChord(key('Bb'), root + suffix), root + suffix).toMatch(/^[A-G][#b]?/)
      }
    }
    expect(new Set(OTHER_ROOTS.map((root) => degreeToChord(key('C'), root))).size).toBe(12)
  })
})

describe('correção casa a casa', () => {
  it('compara posição com posição; casa vazia é erro', () => {
    expect(show(gradeSlots(['I', 'VIm', 'IIm', 'V7'], ['I', 'IV', null, 'V7']))).toBe('I=I, VIm×IV, IIm×-, V7=V7')
  })

  it('V e V7 são o mesmo item; I e I7, não', () => {
    expect(show(gradeSlots(['V7', 'I7'], ['V', 'I']))).toBe('V7=V, I7×I')
  })
})

describe('correção por alinhamento (distância de edição)', () => {
  const align = (expected: string, answered: string) =>
    show(gradeAligned('major', expected.split(' '), answered.split(' ').filter(Boolean)))

  it('tudo certo', () => {
    expect(align('I VIm IIm V7', 'I VIm IIm V7')).toBe('I=I, VIm=VIm, IIm=IIm, V7=V7')
  })

  it('um acorde esquecido não estraga os seguintes', () => {
    expect(align('I VIm IIm V7', 'I IIm V7')).toBe('I=I, VIm×-, IIm=IIm, V7=V7')
    expect(align('I VIm IIm V7', 'VIm IIm V7')).toBe('I×-, VIm=VIm, IIm=IIm, V7=V7')
  })

  it('um acorde a mais também não', () => {
    expect(align('I IV V7 I', 'I IV IIm V7 I')).toBe('I=I, IV=IV, -×IIm, V7=V7, I=I')
  })

  it('a troca fica junto do acorde de mesma função', () => {
    // O IIm respondido é par do IV (afastamento), e não do I.
    expect(align('I IV V7', 'IIm V7')).toBe('I×-, IV×IIm, V7=V7')
  })

  it('sem resposta, falta tudo; e a ordem do gabarito é mantida', () => {
    expect(align('I V7', '')).toBe('I×-, V7×-')
    const slots = gradeAligned('major', ['I', 'VI7', 'IIm', 'V7', 'I'], ['VI7', 'V7', 'IV'])
    expect(slots.filter((slot) => slot.expected !== null).map((slot) => slot.expected)).toEqual(['I', 'VI7', 'IIm', 'V7', 'I'])
    expect(slots.filter((slot) => slot.answered !== null).map((slot) => slot.answered)).toEqual(['VI7', 'V7', 'IV'])
  })

  it('o placar conta os acordes do gabarito e diz quantos sobraram', () => {
    expect(sequenceScore(gradeAligned('major', ['I', 'IV', 'V7'], ['I', 'IIm', 'IV', 'V7']))).toEqual({ right: 3, total: 3, extra: 1 })
    expect(sequenceScore(gradeSlots(['I', 'IV'], ['I', null]))).toEqual({ right: 1, total: 2, extra: 0 })
  })
})

describe('feedback por função (SPEC 10.3)', () => {
  it('uma frase por troca diferente, sem repetir', () => {
    const slots = gradeSlots(['I', 'IV', 'V7', 'IV'], ['VIm', 'IIm', 'V7', 'IIm'])
    const messages = sequenceFeedback('major', slots)
    expect(messages).toHaveLength(2)
    expect(messages[0]).toMatch(/^I × VIm: Mesma função: repouso/)
    expect(messages[1]).toMatch(/^IV × IIm: Mesma função: saiu de casa/)
  })

  it('acorde que faltou ou sobrou não tem troca para explicar; o limite vale', () => {
    expect(sequenceFeedback('major', gradeAligned('major', ['I', 'IV'], ['I']))).toEqual([])
    const many = gradeSlots(['I', 'IV', 'V7', 'VI7'], ['V7', 'V7', 'I', 'VIm'])
    expect(sequenceFeedback('major', many, 2)).toHaveLength(2)
  })
})

describe('o mesmo acorde visto de outro tom', () => {
  it('quem achou a relativa ouviu os acordes certos', () => {
    // Em Lá menor: Im, IVm, V7. Os acordes são Am, Dm, E7; em Dó maior: VIm, IIm, III7.
    expect(['Im', 'IVm', 'V7'].map((degree) => restateDegree(degree, key('Am'), key('C')))).toEqual(['VIm', 'IIm', 'III7'])
    expect(restateDegree('I', key('G'), key('C'))).toBe('V7')
    expect(restateDegree('V', key('C'), key('C'))).toBe('V7')
  })

  it('trocar o tom sem mudar os acordes reescreve os graus; a parte que modula fica como está', () => {
    const own = section({ id: 'b', key: key('E'), chords: [{ degree: 'I', t: 3 }] })
    const sections = rekeySections([section({ chords: [{ degree: 'I', t: 1 }, { degree: 'IVm' }] }), own], key('Am'), key('C'))
    expect(sections[0].chords).toEqual([{ degree: 'VI', t: 1 }, { degree: 'IIm' }])
    expect(sections[1]).toEqual(own)
  })
})

describe('tentativas', () => {
  const context = { sessionId: 's1', songId: 'm1', sectionId: 'refrao', key: key('D'), level: 2 as const, responseMs: 95_000, replays: 4 }

  it('uma por acorde do gabarito, com a música, a parte e o tipo de erro', () => {
    const attempts = sequenceAttempts(gradeSlots(['I', 'IV', 'V7', 'VIm'], ['I', 'IIm', 'IV', null]), context)
    expect(attempts).toHaveLength(4)
    expect(attempts[0]).toEqual({
      sessionId: 's1',
      module: 'sequence',
      source: 'song',
      songId: 'm1',
      sectionId: 'refrao',
      key: key('D'),
      level: 2,
      expected: 'I',
      answered: 'I',
      correct: true,
      errorKind: undefined,
      responseMs: 95_000,
      replays: 4,
      hints: 0,
    })
    expect(attempts.map((attempt) => attempt.errorKind)).toEqual([undefined, 'same-function', 'other', undefined])
    expect(attempts[3]).toMatchObject({ expected: 'VIm', answered: null, correct: false })
  })

  it('acorde a mais não vira tentativa', () => {
    const attempts = sequenceAttempts(gradeAligned('major', ['I', 'V7'], ['I', 'IV', 'V7']), context)
    expect(attempts.map((attempt) => attempt.expected)).toEqual(['I', 'V7'])
  })
})

describe('sorteio da parte', () => {
  it('a mais errada vem mais vezes; sem parte treinável, nenhuma', () => {
    const two = song({ sections: [section({ id: 'a' }), section({ id: 'b' })] })
    const answer = (sectionId: string, correct: boolean, index: number): Attempt => ({
      ...sequenceAttempts(gradeSlots(['I'], [correct ? 'I' : 'IV']), {
        sessionId: 's',
        songId: 'm1',
        sectionId,
        key: key('D'),
        level: 1,
        responseMs: 1,
        replays: 0,
      })[0],
      id: `${sectionId}${index}`,
      at: new Date(Date.UTC(2026, 11, 1, 0, 0, index)).toISOString(),
    })
    const attempts = [
      ...Array.from({ length: 10 }, (_, index) => answer('a', false, index)),
      ...Array.from({ length: 10 }, (_, index) => answer('b', true, index)),
    ]
    const rng = seededRng(5)
    let first = 0
    for (let i = 0; i < 1000; i++) if (drawSection(two, attempts, rng)?.id === 'a') first += 1
    // Pesos 4 e 1.
    expect(first / 1000).toBeGreaterThan(0.74)
    expect(first / 1000).toBeLessThan(0.86)
    expect(drawSection(song({ sections: [] }), [], rng)).toBeNull()
  })
})
