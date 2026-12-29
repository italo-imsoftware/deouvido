import { chordPositions, harmonicField, type Key } from '../theory/index.ts'
import { ChordDiagram } from './ChordDiagram.tsx'

interface FieldDiagramsProps {
  keyValue: Key
  tuning: readonly number[]
}

/** O campo harmônico do tom, com o desenho de cada acorde no cavaquinho. */
export function FieldDiagrams({ keyValue, tuning }: FieldDiagramsProps) {
  return (
    <div className="field-diagrams">
      {harmonicField(keyValue).map((chord) => {
        const position = chordPositions(chord.name, tuning)[0]
        return (
          <div key={chord.degree} className="answer">
            <span>{chord.degree}</span>
            <span className="answer__name">{chord.name}</span>
            {position && <ChordDiagram position={position} name={chord.name} width={62} />}
          </div>
        )
      })}
    </div>
  )
}
