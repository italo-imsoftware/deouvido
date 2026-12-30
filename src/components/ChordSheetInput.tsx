import { useId, useState } from 'react'
import { plural } from '../app/files.ts'
import type { ChordSheet } from '../songs/useChordSheet.ts'
import { degreeToChord, keyName, keyNamePt, sameKey, type Key, type Mode } from '../theory/index.ts'
import { sheetInRecording } from '../training/firstTry.ts'
import { KeyPicker } from './KeyPicker.tsx'

interface ChordSheetInputProps {
  sheet: ChordSheet
  label: string
  /** Tom da gravação, se já for conhecido: mostra como a cifra será lida nele. */
  recording?: Key
  /** Tom que o usuário achou, quando a música ainda não tinha um. */
  guess?: Key
}

/** Onde se cola a cifra (SPEC, M-D): mostra o que foi lido e em que tom, para o usuário confirmar. */
export function ChordSheetInput({ sheet, label, recording, guess }: ChordSheetInputProps) {
  const id = useId()
  const [picking, setPicking] = useState(false)
  const [tonic, setTonic] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode | null>(null)
  const { text, chords, blocks, key } = sheet

  const pick = (nextTonic: number | null, nextMode: Mode | null) => {
    setTonic(nextTonic)
    setMode(nextMode)
    if (nextTonic !== null && nextMode !== null) {
      sheet.setKey({ tonic: nextTonic, mode: nextMode })
      setPicking(false)
    }
  }

  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
        <textarea
          id={id}
          className="input input--area"
          rows={4}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          placeholder="C  Am  Dm  G7"
          aria-describedby={`${id}-hint`}
          value={text}
          onChange={(event) => sheet.setText(event.target.value)}
        />
        <span className="muted small" id={`${id}-hint`}>
          Pode colar com a letra junto: o app lê só os acordes e não guarda a letra.
        </span>
      </div>

      {text.trim() !== '' && chords.length === 0 && (
        <p className="notice" role="status">
          Não achei acordes neste texto. Escreva os nomes separados por espaço, como em “C Am Dm G7”.
        </p>
      )}

      {blocks.length > 1 && (
        <div className="stack">
          <span className="field-label">Esta cifra tem mais de uma parte. Qual é a sua?</span>
          <div className="tags">
            {blocks.map((block, index) => (
              <button
                key={index}
                type="button"
                className="chip chip--wide"
                aria-pressed={sheet.blockIndex === index}
                onClick={() => sheet.setBlock(index)}
              >
                {block.name ?? `Trecho ${index + 1}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {chords.length > 0 && key && (
        <>
          <p className="chord-line" role="status">
            {chords.map((chord, index) => (
              <span key={index}>{chord}</span>
            ))}
          </p>
          <p className="muted small">
            {plural(chords.length, 'acorde lido', 'acordes lidos')}
            {sheet.degrees.length < chords.length &&
              `; repetidos em seguida contam uma vez, então são ${plural(sheet.degrees.length, 'troca', 'trocas')}`}
            .{sheet.ignoredLines > 0 && ` ${plural(sheet.ignoredLines, 'linha sem acorde foi ignorada', 'linhas sem acorde foram ignoradas')}.`}
          </p>
          <div className="stack">
            <span className="field-label">Tom da cifra</span>
            <div className="tags">
              {sheet.keyOptions.map((option) => (
                <button
                  key={keyName(option)}
                  type="button"
                  className="chip chip--wide"
                  aria-pressed={sameKey(option, key)}
                  onClick={() => sheet.setKey(option)}
                >
                  {keyNamePt(option)}
                </button>
              ))}
              <button type="button" className="chip chip--wide" aria-expanded={picking} onClick={() => setPicking(!picking)}>
                Outro
              </button>
            </div>
            {picking && (
              <KeyPicker
                tonic={tonic}
                mode={mode}
                onTonic={(value) => pick(value, mode)}
                onMode={(value) => pick(tonic, value)}
                name={`${id}-mode`}
              />
            )}
            {recording && !sameKey(recording, key) ? (
              <p className="notice">
                A gravação está em {keyNamePt(recording)}. Lendo a cifra em {keyNamePt(key)}, os acordes da gravação ficam{' '}
                <strong>
                  {sheetInRecording({ key, degrees: sheet.degrees }, recording)
                    .map((degree) => degreeToChord(recording, degree))
                    .join(' – ')}
                </strong>
                . Se a cifra é desta mesma gravação, escolha {keyNamePt(recording)}.
              </p>
            ) : guess && !sameKey(guess, key) ? (
              <p className="notice">
                Você achou {keyNamePt(guess)}; pelos acordes, a cifra parece estar em {keyNamePt(key)}. Confira o tom que a
                cifra diz, em geral no alto dela, e escolha aqui.
              </p>
            ) : (
              <span className="muted small">
                O app sugere pelo jeito dos acordes. Se a cifra diz outro tom, escolha o dela.
              </span>
            )}
          </div>
        </>
      )}
    </>
  )
}
