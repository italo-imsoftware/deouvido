import { describe, expect, it } from 'vitest'
import { newPartHref, parseRoute, partHref, routeHref, songHref, songKeyHref } from './routes.ts'

const path = (href: string) => href.replace(/^#\/?/, '')

describe('rotas', () => {
  it('as cinco telas e os exercícios', () => {
    expect(parseRoute('')).toEqual({ id: 'inicio', exercise: null, songId: null, sectionId: null })
    expect(parseRoute('treinar')).toEqual({ id: 'treinar', exercise: null, songId: null, sectionId: null })
    expect(parseRoute('treinar/graus')).toEqual({ id: 'treinar', exercise: 'graus', songId: null, sectionId: null })
    expect(parseRoute('treinar/dia')).toEqual({ id: 'treinar', exercise: 'dia', songId: null, sectionId: null })
    expect(parseRoute('evolucao')).toEqual({ id: 'evolucao', exercise: null, songId: null, sectionId: null })
    expect(parseRoute('ajustes')).toEqual({ id: 'ajustes', exercise: null, songId: null, sectionId: null })
  })

  it('endereço desconhecido cai no início; exercício desconhecido cai em Treinar', () => {
    expect(parseRoute('qualquer/coisa')).toEqual({ id: 'inicio', exercise: null, songId: null, sectionId: null })
    expect(parseRoute('treinar/karaoke')).toEqual({ id: 'treinar', exercise: null, songId: null, sectionId: null })
  })

  it('a biblioteca e a página de uma música', () => {
    expect(parseRoute('musicas')).toEqual({ id: 'musicas', exercise: null, songId: null, sectionId: null })
    expect(parseRoute(path(songHref('trem-das-onze')))).toEqual({ id: 'musicas', exercise: null, songId: 'trem-das-onze', sectionId: null })
  })

  it('"Qual é o tom?" com uma música só', () => {
    expect(parseRoute('treinar/tom')).toEqual({ id: 'treinar', exercise: 'tom', songId: null, sectionId: null })
    expect(parseRoute(path(songKeyHref('m1')))).toEqual({ id: 'treinar', exercise: 'tom', songId: 'm1', sectionId: null })
    // Só "Qual é o tom?" aceita música no endereço.
    expect(parseRoute('treinar/graus/m1')).toEqual({ id: 'treinar', exercise: 'graus', songId: null, sectionId: null })
  })

  it('"Tirar o trecho": a lista, uma parte com gabarito e uma parte nova', () => {
    expect(parseRoute('treinar/trecho')).toEqual({ id: 'treinar', exercise: 'trecho', songId: null, sectionId: null })
    expect(parseRoute(path(partHref('m1', 'refrao')))).toEqual({ id: 'treinar', exercise: 'trecho', songId: 'm1', sectionId: 'refrao' })
    expect(parseRoute(path(partHref('minha música/1', 'parte a/b')))).toMatchObject({ songId: 'minha música/1', sectionId: 'parte a/b' })
    expect(parseRoute(path(newPartHref('m1')))).toEqual({ id: 'treinar', exercise: 'tirar', songId: 'm1', sectionId: null })
    // Uma parte chamada "tirar" não se confunde com a rota de parte nova.
    expect(parseRoute(path(partHref('m1', 'tirar')))).toMatchObject({ exercise: 'trecho', sectionId: 'tirar' })
  })

  it('identificador com espaço, barra ou acento vai e volta inteiro', () => {
    for (const id of ['yt-M7lc1UVf-VE', 'minha música/ao vivo', 'a?b#c', '100%']) {
      expect(parseRoute(path(songHref(id))).songId).toBe(id)
      expect(parseRoute(path(songKeyHref(id))).songId).toBe(id)
    }
  })

  it('endereço malformado não quebra a navegação', () => {
    expect(parseRoute('musicas/%E0%A4%A')).toEqual({ id: 'musicas', exercise: null, songId: null, sectionId: null })
  })

  it('os endereços das telas', () => {
    expect(routeHref('inicio')).toBe('#/')
    expect(routeHref('musicas')).toBe('#/musicas')
    expect(routeHref('treinar', 'tom')).toBe('#/treinar/tom')
    expect(songHref('m1')).toBe('#/musicas/m1')
    expect(songKeyHref('m1')).toBe('#/treinar/tom/m1')
  })
})
