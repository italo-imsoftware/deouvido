import { formatClock } from '../training/daily.ts'

export interface Marks {
  start?: number
  end?: number
}

interface PartMarksProps {
  marks: Marks
  /** Tempo do vídeo agora, em segundos. */
  currentTime: () => number
  disabled: boolean
  onChange: (marks: Marks) => void
  /**
   * O fim acabou de ser marcado: hora de voltar ao começo da parte. Esperar a
   * música chegar no fim não serve, porque ela já está nele, ou logo depois.
   */
  onEndMarked: (marks: Marks) => void
}

/** O dedo chega um pouco depois de a parte começar. */
const TAP_DELAY = 0.5

function round(seconds: number): number {
  return Math.round(Math.max(0, seconds) * 10) / 10
}

/** Começo e fim da parte, marcados enquanto a música toca. São opcionais e servem para repetir só esse pedaço. */
export function PartMarks({ marks, currentTime, disabled, onChange, onEndMarked }: PartMarksProps) {
  const markStart = () => {
    const start = round(currentTime() - TAP_DELAY)
    onChange(marks.end !== undefined && marks.end <= start ? { start } : { ...marks, start })
  }
  const markEnd = () => {
    const end = round(currentTime())
    const next = marks.start !== undefined && marks.start >= end ? { end } : { ...marks, end }
    onChange(next)
    onEndMarked(next)
  }
  const clock = (seconds: number) => formatClock(Math.floor(seconds) * 1000)

  return (
    <div className="stack part-marks">
      <div className="btn-row">
        <button type="button" className="btn" disabled={disabled} onClick={markStart}>
          Começa aqui
        </button>
        <button type="button" className="btn" disabled={disabled} onClick={markEnd}>
          Termina aqui
        </button>
      </div>
      {marks.start === undefined && marks.end === undefined ? (
        <span className="muted small">
          Opcional: com a música tocando, toque quando a parte começar e quando terminar. O app passa a repetir só esse
          pedaço.
        </span>
      ) : (
        <span className="muted small part-marks__times">
          <span>
            {marks.start !== undefined ? `Começa em ${clock(marks.start)}` : 'Sem começo marcado'}
            {' · '}
            {marks.end !== undefined ? `termina em ${clock(marks.end)}` : 'sem fim marcado'}
          </span>
          <button type="button" className="link-btn" onClick={() => onChange({})}>
            Tirar as marcas
          </button>
        </span>
      )}
    </div>
  )
}
