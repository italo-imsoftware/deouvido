import { useState, type CSSProperties } from 'react'
import type { Settings } from '../data/types.ts'
import { canonicalDegreeLabel, type Key } from '../theory/index.ts'
import type { SequenceAnswer } from '../training/sequenceAnswer.ts'
import { OTHER_KINDS, OTHER_ROOTS, chordLabel } from '../training/songSequence.ts'

type ShowAs = Settings['showAs']

interface ShowAsPickerProps {
  value: ShowAs
  onChange: (value: ShowAs) => void
  name: string
}

/** Alterna entre graus ("VIm") e nomes ("Bm"). */
export function ShowAsPicker({ value, onChange, name }: ShowAsPickerProps) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Mostrar os acordes como">
      {(['degrees', 'names'] as const).map((option) => (
        <label key={option} className="segmented__option">
          <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
          <span>{option === 'degrees' ? 'Graus' : 'Nomes'}</span>
        </label>
      ))}
    </div>
  )
}

interface OtherChordProps {
  keyValue: Key
  showAs: ShowAs
  onChoose: (degree: string) => void
}

/** Acorde que não está na paleta: a nota e o tipo, em dois toques. */
function OtherChord({ keyValue, showAs, onChoose }: OtherChordProps) {
  const [root, setRoot] = useState<string | null>(null)
  const [kind, setKind] = useState('')
  const degree = root === null ? null : canonicalDegreeLabel(root + kind)

  return (
    <details className="other-chord">
      <summary>Outro acorde</summary>
      <div className="stack">
        <div className="chips" style={{ '--chips-cols': 6 } as CSSProperties} role="group" aria-label="Nota do acorde">
          {OTHER_ROOTS.map((option) => (
            <button key={option} type="button" className="chip" aria-pressed={root === option} onClick={() => setRoot(option)}>
              {chordLabel(option, keyValue, showAs)}
            </button>
          ))}
        </div>
        <div className="chips" style={{ '--chips-cols': 3 } as CSSProperties} role="group" aria-label="Tipo do acorde">
          {OTHER_KINDS.map((option) => (
            <button key={option.label} type="button" className="chip" aria-pressed={kind === option.suffix} onClick={() => setKind(option.suffix)}>
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--block" disabled={degree === null} onClick={() => degree && onChoose(degree)}>
          {degree ? `Usar ${chordLabel(degree, keyValue, showAs)}` : 'Escolha a nota'}
        </button>
      </div>
    </details>
  )
}

interface SequenceEditorProps {
  keyValue: Key
  showAs: ShowAs
  answer: SequenceAnswer
  /** Acordes da paleta, como graus. */
  options: readonly string[]
  disabled: boolean
  onSelect: (index: number) => void
  onChoose: (degree: string) => void
  onErase: () => void
  onInsert: () => void
}

/** A fileira de casas e a paleta (SPEC, M-D). Um toque marca o acorde na casa escolhida. */
export function SequenceEditor({
  keyValue,
  showAs,
  answer,
  options,
  disabled,
  onSelect,
  onChoose,
  onErase,
  onInsert,
}: SequenceEditorProps) {
  const cells = answer.open ? [...answer.slots, undefined] : answer.slots
  return (
    <>
      <div className="slots">
        {cells.map((slot, index) => {
          const isNew = slot === undefined
          const label = slot ? chordLabel(slot, keyValue, showAs) : isNew ? '+' : '?'
          return (
            <button
              key={index}
              type="button"
              className={`slot${slot ? ' slot--filled' : ''}${index === answer.selected && !disabled ? ' slot--selected' : ''}`}
              disabled={disabled}
              aria-label={isNew ? 'Próximo acorde' : `Acorde ${index + 1}: ${slot ? label : 'sem resposta'}`}
              aria-current={index === answer.selected && !disabled ? 'true' : undefined}
              onClick={() => onSelect(index)}
            >
              {!isNew && <span className="slot__index">{index + 1}</span>}
              {label}
            </button>
          )
        })}
      </div>

      <div className="palette">
        {options.map((option) => (
          <button key={option} type="button" className="palette__btn" disabled={disabled} onClick={() => onChoose(option)}>
            {chordLabel(option, keyValue, showAs)}
          </button>
        ))}
      </div>

      <div className="edit-row">
        <button type="button" className="btn" disabled={disabled || answer.slots.every((slot) => slot === null)} onClick={onErase}>
          Apagar
        </button>
        {answer.open && (
          <button
            type="button"
            className="btn"
            disabled={disabled || answer.selected >= answer.slots.length}
            onClick={onInsert}
          >
            Abrir casa antes
          </button>
        )}
      </div>

      {!disabled && <OtherChord keyValue={keyValue} showAs={showAs} onChoose={onChoose} />}
    </>
  )
}
