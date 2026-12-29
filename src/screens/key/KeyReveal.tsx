import type { ReactNode } from 'react'
import { FieldDiagrams } from '../../components/FieldDiagrams.tsx'
import { keyNamePt } from '../../theory/index.ts'
import { keyFeedback, type KeyResult } from '../../training/keyExercise.ts'

interface KeyRevealProps {
  result: KeyResult
  tuning: readonly number[]
  nextLabel: string
  onNext: () => void
  /** Observação entre o feedback e o campo harmônico. */
  children?: ReactNode
}

/** Depois da resposta (SPEC, M-C): o que foi respondido, o feedback do erro e o campo harmônico com os desenhos. */
export function KeyReveal({ result, tuning, nextLabel, onNext, children }: KeyRevealProps) {
  return (
    <>
      <p className="feedback">
        {!result.correct && (
          <>
            Você respondeu <strong>{keyNamePt(result.answered)}</strong>.{' '}
          </>
        )}
        {keyFeedback(result)}
      </p>
      {children}
      <div className="stack">
        <span className="field-label">Campo harmônico de {keyNamePt(result.expected)}</span>
        <FieldDiagrams keyValue={result.expected} tuning={tuning} />
      </div>
      <button type="button" className="btn btn--primary btn--large btn--block" onClick={onNext}>
        {nextLabel}
      </button>
    </>
  )
}
