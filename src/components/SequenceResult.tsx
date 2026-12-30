import type { Settings } from '../data/types.ts'
import { chordPositions, degreeToChord, type Key } from '../theory/index.ts'
import { chordLabel, sequenceFeedback, sequenceScore, type SequenceSlot } from '../training/songSequence.ts'
import { ChordDiagram } from './ChordDiagram.tsx'

interface PartDiagramsProps {
  degrees: readonly string[]
  keyValue: Key
  tuning: readonly number[]
}

/** Os acordes diferentes de uma parte, na ordem em que aparecem, com o desenho no cavaquinho. */
export function PartDiagrams({ degrees, keyValue, tuning }: PartDiagramsProps) {
  return (
    <div className="field-diagrams">
      {[...new Set(degrees)].map((degree) => {
        const name = degreeToChord(keyValue, degree)
        const position = chordPositions(name, tuning)[0]
        return (
          <div key={degree} className="answer">
            <span>{degree}</span>
            <span className="answer__name">{name}</span>
            {position && <ChordDiagram position={position} name={name} width={62} />}
          </div>
        )
      })}
    </div>
  )
}

interface SequenceResultProps {
  slots: readonly SequenceSlot[]
  keyValue: Key
  showAs: Settings['showAs']
}

/** A correção: cada casa com o acorde certo e, riscado, o que foi respondido; e o porquê das trocas. */
export function SequenceResult({ slots, keyValue, showAs }: SequenceResultProps) {
  const score = sequenceScore(slots)
  const messages = sequenceFeedback(keyValue.mode, slots)
  const label = (degree: string) => chordLabel(degree, keyValue, showAs)
  // Só os acordes do gabarito são numerados; o "a mais" fica sem número.
  const numbers = slots.map((_, index) => slots.slice(0, index + 1).filter((slot) => slot.expected !== null).length)

  return (
    <>
      <div className="slots">
        {slots.map((slot, index) => (
          <div key={index} className={`slot ${slot.correct ? 'slot--right' : 'slot--wrong'}`}>
            {slot.expected !== null && <span className="slot__index">{numbers[index]}</span>}
            {slot.expected !== null ? label(slot.expected) : <span className="slot__sub">a mais</span>}
            {!slot.correct && <span className="slot__struck">{slot.answered ? label(slot.answered) : '—'}</span>}
          </div>
        ))}
      </div>
      <div className="feedback stack">
        <span>
          {score.right === score.total && score.extra === 0 ? (
            <strong>Tudo certo.</strong>
          ) : (
            <>
              Você acertou <strong>{score.right}</strong> de {score.total} {score.total === 1 ? 'acorde' : 'acordes'}
              {score.extra > 0 && ` e marcou ${score.extra} a mais`}.
            </>
          )}
        </span>
        {messages.map((message) => (
          <span key={message}>{message}</span>
        ))}
      </div>
    </>
  )
}
