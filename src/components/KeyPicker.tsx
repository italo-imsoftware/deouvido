import type { Mode } from '../theory/index.ts'

/** As doze notas, com as duas grafias onde há duas. */
const NOTE_LABELS = ['C', 'C# · Db', 'D', 'D# · Eb', 'E', 'F', 'F# · Gb', 'G', 'G# · Ab', 'A', 'A# · Bb', 'B']

interface KeyPickerProps {
  tonic: number | null
  mode: Mode | null
  onTonic: (tonic: number) => void
  onMode: (mode: Mode) => void
  /** Nome do grupo de rádio; precisa ser único na tela. */
  name: string
  disabled?: boolean
}

/** Escolha de um tom com dois toques: a nota (12 botões) e maior ou menor (SPEC, M-C). */
export function KeyPicker({ tonic, mode, onTonic, onMode, name, disabled = false }: KeyPickerProps) {
  return (
    <>
      <div className="palette palette--notes">
        {NOTE_LABELS.map((label, pitchClass) => (
          <button
            key={label}
            type="button"
            className="palette__btn"
            aria-pressed={tonic === pitchClass}
            disabled={disabled}
            onClick={() => onTonic(pitchClass)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="segmented" role="radiogroup" aria-label="Maior ou menor">
        {(['major', 'minor'] as const).map((value) => (
          <label key={value} className="segmented__option">
            <input type="radio" name={name} checked={mode === value} disabled={disabled} onChange={() => onMode(value)} />
            <span>{value === 'major' ? 'Maior' : 'Menor'}</span>
          </label>
        ))}
      </div>
    </>
  )
}
