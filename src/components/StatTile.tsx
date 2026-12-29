interface StatTileProps {
  label: string
  value: string
  /** Variação em relação a um período nomeado, já escrita: "▲ 12 desde a semana passada". */
  delta?: string | null
}

/** Um número de destaque: valor, rótulo e, quando faz sentido, a variação. */
export function StatTile({ label, value, delta }: StatTileProps) {
  return (
    <div className="stat">
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
      {delta && <span className="stat__delta">{delta}</span>}
    </div>
  )
}
