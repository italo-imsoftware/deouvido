/** Ícones de linha, desenhados aqui para não depender de biblioteca. */

import type { ReactNode } from 'react'

function Icon({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

interface IconProps {
  size?: number
}

export function HomeIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M4 11.5 12 4.5l8 7" />
      <path d="M6 10v9.5h12V10" />
    </Icon>
  )
}

export function TrainIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.25 8.5v7l5.5-3.5z" />
    </Icon>
  )
}

export function SongsIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M9 17.5V6l10-2v11.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="16.5" cy="15.5" r="2.5" />
    </Icon>
  )
}

export function ProgressIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M4 19.5h16" />
      <path d="M7 15.5v-3" />
      <path d="M12 15.5V6.5" />
      <path d="M17 15.5v-6" />
    </Icon>
  )
}

export function SettingsIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M4 7.5h8" />
      <path d="M17 7.5h3" />
      <circle cx="14.5" cy="7.5" r="2.5" />
      <path d="M4 16.5h3" />
      <path d="M12 16.5h8" />
      <circle cx="9.5" cy="16.5" r="2.5" />
    </Icon>
  )
}

export function CloseIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M6 6l12 12" />
      <path d="M18 6 6 18" />
    </Icon>
  )
}

export function BackIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M14.5 6 8.5 12l6 6" />
    </Icon>
  )
}

export function PauseIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="6.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" />
      <rect x="14" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" />
    </Icon>
  )
}

export function CheckIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  )
}

export function PlayIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </Icon>
  )
}

export function StopIcon({ size }: IconProps) {
  return (
    <Icon size={size}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="currentColor" />
    </Icon>
  )
}
