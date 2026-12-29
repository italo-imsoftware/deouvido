/**
 * Tema claro e escuro. Por padrão segue o sistema; a escolha manual fica em
 * localStorage para ser lida antes da primeira pintura (ver index.html).
 */

import { useSyncExternalStore } from 'react'

export type ThemeChoice = 'system' | 'light' | 'dark'

/** A mesma chave é lida pelo script do index.html. */
const STORAGE_KEY = 'deouvido.theme'

/** Cor da barra do sistema: o mesmo valor de --bg em tokens.css. */
const THEME_COLORS = { light: '#f6f2ea', dark: '#14120f' } as const

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

let choice: ThemeChoice = readChoice()
const listeners = new Set<() => void>()

function apply(theme: ThemeChoice): void {
  const root = document.documentElement
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const scheme = meta.dataset.scheme === 'dark' ? 'dark' : 'light'
    meta.content = THEME_COLORS[theme === 'system' ? scheme : theme]
  }
}

export function initTheme(): void {
  apply(choice)
}

export function setTheme(theme: ThemeChoice): void {
  choice = theme
  try {
    if (theme === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Sem armazenamento (modo privado restrito): o tema vale só nesta sessão.
  }
  apply(theme)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme(): [ThemeChoice, (theme: ThemeChoice) => void] {
  return [useSyncExternalStore(subscribe, () => choice), setTheme]
}
