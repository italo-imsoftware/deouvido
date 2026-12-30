/** Navegação por hash: funciona em hospedagem estática, offline e com o botão voltar. */

import { useSyncExternalStore } from 'react'

export const ROUTES = [
  { id: 'inicio', path: '', label: 'Início' },
  { id: 'treinar', path: 'treinar', label: 'Treinar' },
  { id: 'musicas', path: 'musicas', label: 'Músicas' },
  { id: 'evolucao', path: 'evolucao', label: 'Evolução' },
  { id: 'ajustes', path: 'ajustes', label: 'Ajustes' },
] as const

export type RouteId = (typeof ROUTES)[number]['id']

/**
 * Exercícios, abertos dentro de "Treinar": `#/treinar/relampago`,
 * `#/treinar/graus`, `#/treinar/tom`, `#/treinar/trecho`, `#/treinar/dia`.
 * `#/treinar/tirar/<música>` é tirar uma parte que ainda não tem gabarito.
 */
export const EXERCISES = ['relampago', 'graus', 'tom', 'trecho', 'tirar', 'dia'] as const
export type ExerciseId = (typeof EXERCISES)[number]

export interface Route {
  id: RouteId
  /** Exercício aberto, quando a rota é de um treino. */
  exercise: ExerciseId | null
  /**
   * Música da rota: a página dela (`#/musicas/<id>`) ou um treino só com ela
   * (`#/treinar/tom/<id>`, `#/treinar/trecho/<id>/<parte>`, `#/treinar/tirar/<id>`).
   */
  songId: string | null
  /** Parte da música, em "Tirar o trecho". */
  sectionId: string | null
}

export function routeHref(id: RouteId, exercise?: ExerciseId): string {
  const path = ROUTES.find((route) => route.id === id)!.path
  return exercise ? `#/${path}/${exercise}` : `#/${path}`
}

/** Página de uma música da biblioteca. */
export function songHref(songId: string): string {
  return `${routeHref('musicas')}/${encodeURIComponent(songId)}`
}

/** "Qual é o tom?" com uma música só. */
export function songKeyHref(songId: string): string {
  return `${routeHref('treinar', 'tom')}/${encodeURIComponent(songId)}`
}

/** "Tirar o trecho" com uma parte que já tem gabarito. */
export function partHref(songId: string, sectionId: string): string {
  return `${routeHref('treinar', 'trecho')}/${encodeURIComponent(songId)}/${encodeURIComponent(sectionId)}`
}

/** Tirar de ouvido uma parte nova da música, e conferir depois. */
export function newPartHref(songId: string): string {
  return `${routeHref('treinar', 'tirar')}/${encodeURIComponent(songId)}`
}

function currentPath(): string {
  return window.location.hash.replace(/^#\/?/, '').split('?')[0]
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function decodeSegment(segment: string): string | null {
  if (!segment) return null
  try {
    return decodeURIComponent(segment)
  } catch {
    return null
  }
}

export function parseRoute(path: string): Route {
  const [first = '', second = '', third = '', fourth = ''] = path.split('/')
  const id = ROUTES.find((route) => route.path === first)?.id ?? 'inicio'
  const exercise = id === 'treinar' ? (EXERCISES.find((item) => item === second) ?? null) : null
  const withSong = exercise === 'tom' || exercise === 'trecho' || exercise === 'tirar'
  const songId = id === 'musicas' ? decodeSegment(second) : withSong ? decodeSegment(third) : null
  const sectionId = exercise === 'trecho' && songId !== null ? decodeSegment(fourth) : null
  return { id, exercise, songId, sectionId }
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, currentPath))
}
