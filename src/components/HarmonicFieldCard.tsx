import { useState, type CSSProperties } from 'react'
import { useSettings } from '../data/store.ts'
import {
  ALL_KEYS,
  chordPositions,
  formatPosition,
  harmonicField,
  keyName,
  keyNamePt,
  parallelKey,
  relativeKey,
  sameKey,
  type HarmonicFunction,
  type Key,
} from '../theory/index.ts'

const FUNCTION_NAMES: Record<HarmonicFunction, string> = {
  T: 'repouso',
  SD: 'afastamento',
  D: 'tensão',
}

const MAJOR_KEYS = ALL_KEYS.filter((key) => key.mode === 'major')
const MINOR_KEYS = ALL_KEYS.filter((key) => key.mode === 'minor')

interface KeyChipsProps {
  keys: readonly Key[]
  selected: Key
  columns: number
  onSelect: (key: Key) => void
}

function KeyChips({ keys, selected, columns, onSelect }: KeyChipsProps) {
  return (
    <div className="chips" style={{ '--chips-cols': columns } as CSSProperties}>
      {keys.map((key) => (
        <button
          key={keyName(key)}
          type="button"
          className="chip"
          aria-pressed={sameKey(key, selected)}
          aria-label={keyNamePt(key)}
          onClick={() => onSelect(key)}
        >
          {keyName(key)}
        </button>
      ))}
    </div>
  )
}

/**
 * Consulta do campo harmônico: escolhe o tom e mostra grau, acorde, função e a
 * posição no cavaquinho. Reaproveitado depois em "Qual é o tom?" (M-C).
 */
export function HarmonicFieldCard() {
  const { preferredKeys, tuning } = useSettings()
  const [key, setKey] = useState<Key>(preferredKeys[0])
  const [showAll, setShowAll] = useState(false)

  const isPreferred = preferredKeys.some((preferred) => sameKey(preferred, key))
  const expanded = showAll || !isPreferred
  const relative = relativeKey(key)
  const parallel = parallelKey(key)

  return (
    <section className="card" aria-labelledby="field-title">
      <div className="card__head">
        <h2 className="card__title" id="field-title">
          Campo harmônico
        </h2>
        {isPreferred && (
          <button type="button" className="link-btn small" onClick={() => setShowAll((value) => !value)}>
            {showAll ? 'Só os preferidos' : 'Todos os tons'}
          </button>
        )}
      </div>

      {expanded ? (
        <div className="field-keys">
          <span className="field-keys__label">Maiores</span>
          <KeyChips keys={MAJOR_KEYS} selected={key} columns={6} onSelect={setKey} />
          <span className="field-keys__label">Menores</span>
          <KeyChips keys={MINOR_KEYS} selected={key} columns={6} onSelect={setKey} />
        </div>
      ) : (
        <KeyChips keys={preferredKeys} selected={key} columns={5} onSelect={setKey} />
      )}

      <table className="field-table">
        <caption>{keyNamePt(key)}</caption>
        <thead>
          <tr>
            <th scope="col">Grau</th>
            <th scope="col">Acorde</th>
            <th scope="col">Função</th>
            <th scope="col">Posição</th>
          </tr>
        </thead>
        <tbody>
          {harmonicField(key).map((chord) => {
            const position = chordPositions(chord.name, tuning)[0]
            return (
              <tr key={chord.degree}>
                <td className="field-table__degree">{chord.degree}</td>
                <td className="field-table__chord">{chord.name}</td>
                <td>
                  <span className={`fn fn--${chord.function}`}>
                    {chord.function}
                    <span className="visually-hidden"> ({FUNCTION_NAMES[chord.function]})</span>
                  </span>
                </td>
                <td>
                  <span className="field-table__position">{position ? formatPosition(position) : '—'}</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <ul className="legend" aria-label="Funções">
        {(['T', 'SD', 'D'] as const).map((fn) => (
          <li key={fn}>
            <span className={`fn fn--${fn}`}>{fn}</span>
            {FUNCTION_NAMES[fn]}
          </li>
        ))}
      </ul>

      <div className="field-links">
        <button type="button" className="link-btn" onClick={() => setKey(relative)}>
          Relativo: <strong>{keyName(relative)}</strong>
        </button>
        <button type="button" className="link-btn" onClick={() => setKey(parallel)}>
          Homônimo: <strong>{keyName(parallel)}</strong>
        </button>
      </div>

      <p className="muted small">Posição: casas da 4ª para a 1ª corda, na afinação Ré–Sol–Si–Ré. 0 é corda solta.</p>
    </section>
  )
}
