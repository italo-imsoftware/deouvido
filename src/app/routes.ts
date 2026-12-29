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

export function routeHref(id: RouteId): string {
  return `#/${ROUTES.find((route) => route.id === id)!.path}`
}

function currentRoute(): RouteId {
  const path = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  return ROUTES.find((route) => route.path === path)?.id ?? 'inicio'
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): RouteId {
  return useSyncExternalStore(subscribe, currentRoute)
}
