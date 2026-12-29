import { useState, type KeyboardEvent, type PointerEvent } from 'react'

export interface WeekPoint {
  /** Primeiro dia da semana. */
  start: Date
  /** Valor da semana; `null` em semana sem dado. */
  value: number | null
  /** Quantas respostas entraram no valor. */
  count: number
}

interface WeeklyChartProps {
  /** Semanas da mais antiga para a atual. */
  weeks: WeekPoint[]
  /** Topo do eixo; a base é sempre zero. */
  max: number
  format: (value: number) => string
  /** O que o gráfico mede, para leitores de tela e para a tabela: "Acerto". */
  measure: string
  /** O que é contado em cada semana, no singular e no plural: "resposta", "respostas". */
  unit: readonly [singular: string, plural: string]
  /** Texto da semana sem dado. */
  empty?: string
}

const WIDTH = 320
const HEIGHT = 170
const LEFT = 30
const RIGHT = 36
const TOP = 14
const BOTTOM = 24
const PLOT_WIDTH = WIDTH - LEFT - RIGHT
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM

const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

/**
 * Um valor por semana: uma série só, em linha. Semana sem dado não tem ponto e
 * interrompe a linha, em vez de aparecer como zero. O valor de cada semana sai
 * no toque, no foco pelo teclado e na tabela logo abaixo.
 */
export function WeeklyChart({ weeks, max, format, measure, unit, empty = 'Sem treino' }: WeeklyChartProps) {
  const [active, setActive] = useState<number | null>(null)

  const x = (index: number) => LEFT + (weeks.length > 1 ? (index * PLOT_WIDTH) / (weeks.length - 1) : PLOT_WIDTH / 2)
  const y = (value: number) => TOP + (1 - Math.min(value, max) / max) * PLOT_HEIGHT
  const ticks = [0, max / 2, max]

  // Trechos contínuos de semanas com dado.
  const runs: number[][] = []
  weeks.forEach((week, index) => {
    if (week.value === null) return
    const last = runs[runs.length - 1]
    if (last && last[last.length - 1] === index - 1) last.push(index)
    else runs.push([index])
  })
  const point = (index: number) => `${x(index).toFixed(1)},${y(weeks[index].value ?? 0).toFixed(1)}`
  const lastWithData = weeks.findLastIndex((week) => week.value !== null)
  const lastValue = lastWithData >= 0 ? weeks[lastWithData].value : null

  const nearest = (clientX: number, element: SVGSVGElement) => {
    const box = element.getBoundingClientRect()
    const position = ((clientX - box.left) / box.width) * WIDTH
    const index = Math.round(((position - LEFT) / PLOT_WIDTH) * (weeks.length - 1))
    return Math.max(0, Math.min(weeks.length - 1, index))
  }

  const onPointer = (event: PointerEvent<SVGSVGElement>) => setActive(nearest(event.clientX, event.currentTarget))

  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const from = active ?? (lastWithData >= 0 ? lastWithData : weeks.length - 1)
    setActive(Math.max(0, Math.min(weeks.length - 1, from + (event.key === 'ArrowRight' ? 1 : -1))))
  }

  const activeWeek = active === null ? null : weeks[active]

  return (
    <figure className="chart">
      {/* A leitura fica numa linha fixa, fora do desenho: no celular um balão cobriria a própria linha. */}
      <p className="chart__readout" role="status">
        {activeWeek ? (
          <>
            <strong>{activeWeek.value !== null ? format(activeWeek.value) : empty}</strong> na semana de{' '}
            {DAY.format(activeWeek.start)}
            {activeWeek.value !== null && ` · ${activeWeek.count} ${activeWeek.count === 1 ? unit[0] : unit[1]}`}
          </>
        ) : (
          'Toque numa semana para ver o valor.'
        )}
      </p>
      <svg
        className="chart__svg"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${measure} por semana, nas últimas ${weeks.length} semanas. Use as setas para ler cada semana.`}
        tabIndex={0}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="chart__grid" x1={LEFT} x2={LEFT + PLOT_WIDTH} y1={y(tick)} y2={y(tick)} />
            <text className="chart__tick" x={LEFT - 6} y={y(tick) + 3.5} textAnchor="end">
              {format(tick)}
            </text>
          </g>
        ))}

        {weeks.map((week, index) =>
          // Um rótulo de data a cada duas semanas, terminando na atual, para não encavalar.
          (weeks.length - 1 - index) % 2 === 0 ? (
            <text key={index} className="chart__tick" x={x(index)} y={HEIGHT - 6} textAnchor="middle">
              {DAY.format(week.start)}
            </text>
          ) : null,
        )}

        {runs.map((run) =>
          run.length > 1 ? (
            <g key={run[0]}>
              <polygon
                className="chart__area"
                points={`${x(run[0]).toFixed(1)},${y(0)} ${run.map(point).join(' ')} ${x(run[run.length - 1]).toFixed(1)},${y(0)}`}
              />
              <polyline className="chart__line" points={run.map(point).join(' ')} />
            </g>
          ) : null,
        )}

        {active !== null && (
          <line className="chart__crosshair" x1={x(active)} x2={x(active)} y1={TOP} y2={TOP + PLOT_HEIGHT} />
        )}

        {weeks.map((week, index) =>
          week.value !== null ? (
            <circle key={index} className="chart__dot" cx={x(index)} cy={y(week.value)} r={index === active ? 5.5 : 4} />
          ) : null,
        )}

        {lastValue !== null && active === null && (
          <text className="chart__label" x={x(lastWithData) + 8} y={y(lastValue) + 4}>
            {format(lastValue)}
          </text>
        )}
      </svg>

      <details className="table-view">
        <summary>Ver os números</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Semana de</th>
              <th scope="col">{unit[1][0].toUpperCase() + unit[1].slice(1)}</th>
              <th scope="col">{measure}</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.start.getTime()}>
                <td>{DAY.format(week.start)}</td>
                <td>{week.count}</td>
                <td>{week.value !== null ? format(week.value) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
