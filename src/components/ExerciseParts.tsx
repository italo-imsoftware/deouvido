/** Peças comuns às telas de exercício. */

import type { ReactNode } from 'react'
import { CloseIcon } from '../app/icons.tsx'
import { routeHref } from '../app/routes.ts'
import { LEVELS, levelAdditions, type Level } from '../theory/index.ts'

interface ExerciseHeaderProps {
  title: string
  /** Informação à direita: tempo, placar, número da sequência. */
  children?: ReactNode
}

export function ExerciseHeader({ title, children }: ExerciseHeaderProps) {
  return (
    <header className="exercise__bar">
      <a className="icon-btn" href={routeHref('treinar')} aria-label="Fechar e voltar aos treinos">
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
