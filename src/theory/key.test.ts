import { describe, expect, it } from 'vitest'
import {
  ALL_KEYS,
  DEFAULT_PREFERRED_KEYS,
  classifyKeyError,
  keyId,
  keyName,
  keyNamePt,
  keySignature,
  parallelKey,
  parseKeyId,
  parseKeyName,
  relativeKey,
  sameKey,
  transpose,
  type Key,
} from './index.ts'

function key(name: string): Key {
  const parsed = parseKeyName(name)
  if (!parsed) throw new Error(`Tom inválido no teste: ${name}`)
  return parsed
}

describe('nomes de tom', () => {
  it('lê e escreve', () => {
    expect(key('C')).toEqual({ tonic: 0, mode: 'major' })
    expect(key('Am')).toEqual({ tonic: 9, mode: 'minor' })
    expect(key('Bb')).toEqual({ tonic: 10, mode: 'major' })
    expect(key('F#m')).toEqual({ tonic: 6, mode: 'minor' })
    expect(keyName({ tonic: 2, mode: 'major' })).toBe('D')
    expect(keyName({ tonic: 11, mode: 'minor' })).toBe('Bm')
  })

  it('cada tom tem um nome só, o de armadura mais simples', () => {
    expect(ALL_KEYS.map(keyName)).toEqual([
      'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
      'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
    ])
    expect(keyName(key('Gb'))).toBe('F#')
    expect(keyName(key('A#m'))).toBe('Bbm')
    expect(keyName(key('C#'))).toBe('Db')
  })

  it('nome por extenso', () => {
    expect(keyNamePt(key('A'))).toBe('Lá maior')
    expect(keyNamePt(key('Bb'))).toBe('Si bemol maior')
    expect(keyNamePt(key('F#m'))).toBe('Fá sustenido menor')
    expect(keyNamePt(key('Dm'))).toBe('Ré menor')
  })

  it('rejeita texto que não é tom', () => {
    for (const text of ['', 'H', 'Cmaj', 'c', 'Am7', 'Dó']) {
      expect(parseKeyName(text), text).toBeNull()
    }
  })

  it('formato do registro de tentativas: "D:major"', () => {
    expect(keyId(key('D'))).toBe('D:major')
    expect(keyId(key('F#m'))).toBe('F#:minor')
    expect(keyId(key('Bb'))).toBe('Bb:major')
    for (const k of ALL_KEYS) expect(sameKey(parseKeyId(keyId(k))!, k)).toBe(true)
    for (const text of ['D', 'D:maior', 'H:major', 'd:major', '']) expect(parseKeyId(text), text).toBeNull()
  })

  it('tons preferidos de fábrica: C, D, E, F, G, A, Am, Dm, Em, Bm', () => {
    expect(DEFAULT_PREFERRED_KEYS.map(keyName)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'Am', 'Dm', 'Em', 'Bm'])
  })
})

describe('armadura', () => {
  it('sustenidos positivos, bemóis negativos', () => {
    const signatures: Record<string, number> = {
      C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6,
      F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5,
      Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, 'G#m': 5,
      Dm: -1, Gm: -2, Cm: -3, Fm: -4, Bbm: -5, Ebm: -6,
    }
    for (const [name, expected] of Object.entries(signatures)) {
      expect(keySignature(key(name)), name).toBe(expected)
    }
  })

  it('tom relativo tem a mesma armadura', () => {
    for (const k of ALL_KEYS) {
      // F# maior (6 sustenidos) e Ebm (6 bemóis) são o mesmo conjunto de notas.
      const difference = Math.abs(keySignature(k) - keySignature(relativeKey(k)))
      expect([0, 12], keyName(k)).toContain(difference)
    }
  })
})

describe('relações entre tons', () => {
  it('relativo: C ↔ Am', () => {
    expect(keyName(relativeKey(key('C')))).toBe('Am')
    expect(keyName(relativeKey(key('Am')))).toBe('C')
    expect(keyName(relativeKey(key('D')))).toBe('Bm')
    expect(keyName(relativeKey(key('Dm')))).toBe('F')
    expect(keyName(relativeKey(key('A')))).toBe('F#m')
    expect(keyName(relativeKey(key('Em')))).toBe('G')
  })

  it('homônimo: C ↔ Cm', () => {
    expect(keyName(parallelKey(key('C')))).toBe('Cm')
    expect(keyName(parallelKey(key('Am')))).toBe('A')
  })

  it('relativo e homônimo são involuções', () => {
    for (const k of ALL_KEYS) {
      expect(sameKey(relativeKey(relativeKey(k)), k)).toBe(true)
      expect(sameKey(parallelKey(parallelKey(k)), k)).toBe(true)
    }
  })

  it('transpose sobe e desce em semitons, mantendo o modo', () => {
    expect(keyName(transpose(key('C'), 2))).toBe('D')
    expect(keyName(transpose(key('C'), -2))).toBe('Bb')
    expect(keyName(transpose(key('A'), 3))).toBe('C')
    expect(keyName(transpose(key('Am'), 5))).toBe('Dm')
    expect(keyName(transpose(key('Bm'), 12))).toBe('Bm')
    expect(keyName(transpose(key('E'), -14))).toBe('D')
  })
})

describe('classifyKeyError', () => {
  it('resposta certa não é erro', () => {
    expect(classifyKeyError(key('C'), key('C'))).toBeNull()
    expect(classifyKeyError(key('Am'), key('Am'))).toBeNull()
  })

  it('relativa: respondeu Am para C', () => {
    expect(classifyKeyError(key('C'), key('Am'))).toBe('relative')
    expect(classifyKeyError(key('Am'), key('C'))).toBe('relative')
    expect(classifyKeyError(key('D'), key('Bm'))).toBe('relative')
  })

  it('homônima: tônica certa, modo errado', () => {
    expect(classifyKeyError(key('C'), key('Cm'))).toBe('parallel')
    expect(classifyKeyError(key('Am'), key('A'))).toBe('parallel')
  })

  it('dominante: respondeu o V como tom', () => {
    expect(classifyKeyError(key('C'), key('G'))).toBe('dominant')
    expect(classifyKeyError(key('D'), key('A'))).toBe('dominant')
    expect(classifyKeyError(key('Am'), key('E'))).toBe('dominant')
    expect(classifyKeyError(key('Am'), key('Em'))).toBe('dominant')
  })

  it('subdominante: respondeu o IV como tom', () => {
    expect(classifyKeyError(key('C'), key('F'))).toBe('subdominant')
    expect(classifyKeyError(key('G'), key('C'))).toBe('subdominant')
    expect(classifyKeyError(key('Am'), key('Dm'))).toBe('subdominant')
  })

  it('o resto é "other"', () => {
    expect(classifyKeyError(key('C'), key('D'))).toBe('other')
    expect(classifyKeyError(key('C'), key('Em'))).toBe('other')
    expect(classifyKeyError(key('C'), key('Eb'))).toBe('other')
    expect(classifyKeyError(key('Am'), key('G'))).toBe('other')
  })

  it('todo par de tons diferentes recebe uma classificação', () => {
    for (const expected of ALL_KEYS) {
      for (const answered of ALL_KEYS) {
        const kind = classifyKeyError(expected, answered)
        if (sameKey(expected, answered)) expect(kind).toBeNull()
        else expect(['relative', 'parallel', 'dominant', 'subdominant', 'other']).toContain(kind)
      }
    }
  })
})
