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
}

export function routeHref(id: RouteId, exercise?: ExerciseId): string {
  const path = ROUTES.find((route) => route.id === id)!.path
  return exercise ? `#/${path}/${exercise}` : `#/${path}`
}

function currentPath(): string {
  return window.location.hash.replace(/^#\/?/, '').split('?')[0]
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function parseRoute(path: string): Route {
  const [first = '', second = ''] = path.split('/')
  const id = ROUTES.find((route) => route.path === first)?.id ?? 'inicio'
  const exercise = id === 'treinar' ? (EXERCISES.find((item) => item === second) ?? null) : null
  return { id, exercise }
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, currentPath))
}
