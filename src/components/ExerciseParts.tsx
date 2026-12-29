/** Peças comuns às telas de exercício. */

import type { ReactNode } from 'react'
import { CloseIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { useAttempts, useSettings } from '../data/store.ts'
import type { ModuleId } from '../data/types.ts'
import { DEFAULT_ADVANCE_RULE, levelProgress } from '../stats/advance.ts'
import { LEVELS, levelAdditions, type Level } from '../theory/index.ts'

interface ExerciseHeaderProps {
  title: string
  /** Informação à direita: tempo, placar, número da sequência. */
  children?: ReactNode
  /** Para onde o "fechar" leva, quando não é a lista de treinos. */
  close?: { href: string; label: string }
}

export function ExerciseHeader({ title, children, close }: ExerciseHeaderProps) {
  return (
    <header className="exercise__bar">
      <a className="icon-btn" href={close?.href ?? routeHref('treinar')} aria-label={close?.label ?? 'Fechar e voltar aos treinos'}>
        <CloseIcon />
      </a>
      <h1 className="exercise__title">{title}</h1>
      {children && <div className="exercise__meta">{children}</div>}
    </header>
  )
}

const LEVEL_SUMMARY: Record<Level, string> = {
  1: 'Os três acordes que resolvem a maioria das músicas.',
  2: 'Entram os menores do campo.',
  3: 'Entram o IIIm e os dominantes secundários.',
  4: 'Entram os empréstimos e os tons menores.',
}

interface LevelPickerProps {
  value: Level
  onChange: (level: Level) => void
  /** Nome do grupo de rádio; precisa ser único na tela. */
  name: string
}

/** Escolha do nível, com o que cada um acrescenta. */
export function LevelPicker({ value, onChange, name }: LevelPickerProps) {
  return (
    <div className="level-picker">
      <div className="segmented" role="radiogroup" aria-label="Nível">
        {LEVELS.map((level) => (
          <label key={level} className="segmented__option">
            <input type="radio" name={name} checked={value === level} onChange={() => onChange(level)} />
            <span>N{level}</span>
          </label>
        ))}
      </div>
      <p className="muted small">
        {LEVEL_SUMMARY[value]} {value === 1 ? 'Acordes' : 'Novos'}: <strong>{levelAdditions(value).join(' · ')}</strong>
        {value === 4 && ' e, nos tons menores, Im · IIm7(b5) · bIII · IVm · V7 · bVI · bVII'}.
      </p>
    </div>
  )
}

interface LevelAdviceProps {
  module: ModuleId
  level: Level
  onAdvance: (level: Level) => void
}

/**
 * Regra de avanço (SPEC, seção 2): mostra quanto falta e, cumprida a regra,
 * oferece o nível seguinte. O app só sugere; a troca é do usuário.
 */
export function LevelAdvice({ module, level, onAdvance }: LevelAdviceProps) {
  const attempts = useAttempts()
  const { advanceAccuracy } = useSettings()
  if (level === 4) return null

  const rule = { ...DEFAULT_ADVANCE_RULE, minAccuracy: advanceAccuracy }
  const progress = levelProgress(attempts, module, level, rule)
  const next = (level + 1) as Level
  const target = `${Math.round(rule.minAccuracy * 100)}% nas últimas ${rule.window} respostas, em ${rule.minDays} dias diferentes`

  if (progress.ready) {
    return (
      <div className="feedback stack">
        <span>
          Você acertou <strong>{Math.round(progress.accuracy * 100)}%</strong> das últimas {progress.total} respostas do
          nível {level}, em {progress.days} dias. Dá para subir.
        </span>
        <button type="button" className="btn btn--primary" onClick={() => onAdvance(next)}>
          Ir para o nível {next}
        </button>
      </div>
    )
  }

  return (
    <p className="muted small">
      Para subir ao nível {next}: {target}.{' '}
      {progress.total === 0
        ? 'Ainda não há respostas neste nível.'
        : `Até agora: ${progress.total} ${progress.total === 1 ? 'resposta' : 'respostas'}, ${Math.round(progress.accuracy * 100)}% de acerto, ${progress.days} ${progress.days === 1 ? 'dia' : 'dias'}.`}
    </p>
  )
}

interface ToggleProps {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Interruptor de opção, com a linha inteira clicável. */
export function Toggle({ label, hint, checked, onChange }: ToggleProps) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="toggle__input"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}
