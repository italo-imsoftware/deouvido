import { formatPosition, type Position } from '../theory/index.ts'

interface ChordDiagramProps {
  /** Casas da 4ª para a 1ª corda; 0 = corda solta. */
  position: Position
  /** Nome do acorde, para leitores de tela. */
  name?: string
  /** Largura em pixels; a altura acompanha. */
  width?: number
}

const STRING_GAP = 16
const FRET_GAP = 17
const LEFT = 18
const TOP = 22
const MIN_FRETS = 4

/**
 * Diagrama de acorde no braço do cavaquinho: cordas na vertical, da 4ª (à
 * esquerda) para a 1ª, e casas na horizontal a partir da pestana.
 */
export function ChordDiagram({ position, name, width = 84 }: ChordDiagramProps) {
  const fretted = position.filter((fret) => fret > 0)
  const highest = fretted.length ? Math.max(...fretted) : 0
  const lowest = fretted.length ? Math.min(...fretted) : 1
  // Até a 4ª casa o diagrama começa na pestana; acima disso, na casa mais baixa usada.
  const firstFret = highest <= MIN_FRETS ? 1 : lowest
  const fretCount = Math.max(MIN_FRETS, highest - firstFret + 1)

  const strings = position.length
  const right = LEFT + (strings - 1) * STRING_GAP
  const bottom = TOP + fretCount * FRET_GAP
  const viewWidth = right + 12
  const viewHeight = bottom + 6
  const label = `${name ? `${name}: ` : ''}casas ${position.join(', ')}, da 4ª para a 1ª corda`

  return (
    <svg
      className="chord-diagram"
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      width={width}
      height={(width * viewHeight) / viewWidth}
      role="img"
      aria-label={label}
    >
      <title>{`${name ?? 'Acorde'} · ${formatPosition(position)}`}</title>

      {/* Casas */}
      {Array.from({ length: fretCount + 1 }, (_, fret) => (
        <line
          key={`fret-${fret}`}
          x1={LEFT}
          x2={right}
          y1={TOP + fret * FRET_GAP}
          y2={TOP + fret * FRET_GAP}
          className={fret === 0 && firstFret === 1 ? 'chord-diagram__nut' : 'chord-diagram__fret'}
        />
      ))}

      {/* Cordas */}
      {position.map((_, string) => (
        <line
          key={`string-${string}`}
          x1={LEFT + string * STRING_GAP}
          x2={LEFT + string * STRING_GAP}
          y1={TOP}
          y2={bottom}
          className="chord-diagram__string"
        />
      ))}

      {firstFret > 1 && (
        <text x={LEFT - 7} y={TOP + FRET_GAP / 2 + 3.5} className="chord-diagram__label" textAnchor="end">
          {firstFret}
        </text>
      )}

      {position.map((fret, string) => {
        const x = LEFT + string * STRING_GAP
        if (fret === 0) {
          return <circle key={`dot-${string}`} cx={x} cy={TOP - 9} r={4} className="chord-diagram__open" />
        }
        const y = TOP + (fret - firstFret + 0.5) * FRET_GAP
        return <circle key={`dot-${string}`} cx={x} cy={y} r={5.5} className="chord-diagram__dot" />
      })}
    </svg>
  )
}
