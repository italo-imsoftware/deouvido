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

/** Exercícios, abertos dentro de "Treinar": `#/treinar/relampago`, `#/treinar/graus`, `#/treinar/tom`, `#/treinar/dia`. */
export const EXERCISES = ['relampago', 'graus', 'tom', 'dia'] as const
export type ExerciseId = (typeof EXERCISES)[number]

export interface Route {
  id: RouteId
  /** Exercício aberto, quando a rota é de um treino. */
  exercise: ExerciseId | null
  /**
   * Música da rota: a página dela (`#/musicas/<id>`) ou "Qual é o tom?" só com
   * ela (`#/treinar/tom/<id>`).
   */
  songId: string | null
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
  const [first = '', second = '', third = ''] = path.split('/')
  const id = ROUTES.find((route) => route.path === first)?.id ?? 'inicio'
  const exercise = id === 'treinar' ? (EXERCISES.find((item) => item === second) ?? null) : null
  const songId = id === 'musicas' ? decodeSegment(second) : exercise === 'tom' ? decodeSegment(third) : null
  return { id, exercise, songId }
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, currentPath))
}
