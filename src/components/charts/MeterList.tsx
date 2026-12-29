export interface MeterRow {
  /** Identifica a linha quando dois nomes podem ser iguais. Sem ele, vale o nome. */
  id?: string
  name: string
  /** Observação abaixo do nome, como "25 de 30". */
  note?: string
  /** 0 a 1. */
  value: number
}

interface MeterListProps {
  /** Descreve a lista para leitores de tela. */
  caption: string
  rows: MeterRow[]
}

/**
 * Várias taxas, uma por linha, cada uma contra o seu próprio total: nome, barra
 * e número, com as barras alinhadas. É uma tabela de verdade, então já serve
 * de versão em tabela de si mesma.
 */
export function MeterList({ caption, rows }: MeterListProps) {
  return (
    <table className="meters">
      <caption className="visually-hidden">{caption}</caption>
      <tbody>
        {rows.map((row) => {
          const percent = Math.round(row.value * 100)
          return (
            <tr key={row.id ?? row.name}>
              <th scope="row">
                {row.name}
                {row.note && <span className="meters__note">{row.note}</span>}
              </th>
              <td aria-hidden="true">
                <span className="meter">
                  <span className="meter__fill" style={{ width: `${percent}%` }} />
                </span>
              </td>
              <td className="meters__value">{percent}%</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
