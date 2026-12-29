import { describe, expect, it } from 'vitest'
import { degreeErrorKind, degreeFeedback, functionFeedback } from './feedback.ts'

describe('feedback por tipo de erro (SPEC 10.3)', () => {
  it('IV × IIm', () => {
    const message = 'Mesma função: saiu de casa. Ouça o baixo: no IV ele está no 4º grau; no IIm, no 2º.'
    expect(degreeFeedback('major', 'IV', 'IIm')).toBe(message)
    expect(degreeFeedback('major', 'IIm', 'IV')).toBe(message)
  })

  it('I × VIm', () => {
    const message = 'Mesma função: repouso. O VIm soa mais escuro e o baixo desce uma terça.'
    expect(degreeFeedback('major', 'I', 'VIm')).toBe(message)
    expect(degreeFeedback('major', 'VIm', 'I')).toBe(message)
  })

  it('V7 × IV', () => {
    const message = 'O V7 pede a volta para casa; o IV só se afasta. Cante a tônica por cima: no V7 ela incomoda.'
    expect(degreeFeedback('major', 'V7', 'IV')).toBe(message)
    expect(degreeFeedback('major', 'IV', 'V7')).toBe(message)
    // "V" e "V7" são o mesmo item.
    expect(degreeFeedback('major', 'V', 'IV')).toBe(message)
  })

  it('VI7 × VIm', () => {
    const message = 'Mesmo baixo. O VI7 é maior e empurra para o IIm.'
    expect(degreeFeedback('major', 'VI7', 'VIm')).toBe(message)
    expect(degreeFeedback('major', 'VIm', 'VI7')).toBe(message)
  })

  it('outros pares da mesma função falam da função e do baixo', () => {
    expect(degreeFeedback('major', 'I', 'IIIm')).toBe(
      'Mesma função: repouso. Ouça o baixo para separar o I do IIIm.',
    )
    expect(degreeFeedback('minor', 'IVm', 'bVI')).toBe(
      'Mesma função: afastamento. Ouça o baixo para separar o IVm do bVI.',
    )
  })

  it('pares de funções diferentes dizem a função de cada um', () => {
    expect(degreeFeedback('major', 'I', 'V7')).toBe('O I é repouso; o V7 é tensão.')
    expect(degreeFeedback('major', 'IIm', 'VIm')).toBe('O IIm é afastamento; o VIm é repouso.')
    expect(degreeFeedback('minor', 'Im', 'V7')).toBe('O Im é repouso; o V7 é tensão.')
  })

  it('acorde sem função definida cai no conselho do baixo', () => {
    expect(degreeFeedback('major', 'bIII', 'I')).toBe('Era bIII. Ouça o baixo: ele dá a fundamental do acorde.')
  })
})

describe('degreeErrorKind', () => {
  it('mesma função', () => {
    expect(degreeErrorKind('major', 'IV', 'IIm')).toBe('same-function')
    expect(degreeErrorKind('major', 'I', 'VIm')).toBe('same-function')
    expect(degreeErrorKind('major', 'V7', 'VI7')).toBe('same-function')
    expect(degreeErrorKind('minor', 'IVm', 'bVII')).toBe('same-function')
  })

  it('funções diferentes ou desconhecidas', () => {
    expect(degreeErrorKind('major', 'V7', 'IV')).toBe('other')
    expect(degreeErrorKind('major', 'I', 'IV')).toBe('other')
    expect(degreeErrorKind('major', 'bIII', 'bVI')).toBe('other')
  })
})

describe('functionFeedback', () => {
  it('nomeia as duas funções', () => {
    expect(functionFeedback('SD', 'D')).toBe('Era afastamento (SD), não tensão (D).')
    expect(functionFeedback('T', 'SD')).toBe('Era repouso (T), não afastamento (SD).')
  })
})
