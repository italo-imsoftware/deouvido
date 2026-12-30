import { useState } from 'react'
import { plural } from '../../app/files.ts'
import { newPartHref, partHref } from '../../app/routes.ts'
import { ChordSheetInput } from '../../components/ChordSheetInput.tsx'
import { PartControls } from '../../components/PartControls.tsx'
import { PartMarks, type Marks } from '../../components/PartMarks.tsx'
import { PartDiagrams } from '../../components/SequenceResult.tsx'
import { removeSection, saveSection, useSettings } from '../../data/store.ts'
import type { Section, Song } from '../../data/types.ts'
import { useChordSheet } from '../../songs/useChordSheet.ts'
import type { Player } from '../../songs/usePlayer.ts'
import type { PlayerWindow } from '../../songs/usePlayerWindow.ts'
import { degreeToChord, type Key } from '../../theory/index.ts'
import { formatClock } from '../../training/daily.ts'
import { sheetInRecording } from '../../training/firstTry.ts'
import { PART_NAMES, sectionKey, sectionWindow, uniquePartName, type PartWindow } from '../../training/songSequence.ts'

interface NamePickerProps {
  value: string
  /** Nome que a parte já tem, ou que veio da cifra, quando não está entre os de sempre. */
  extra?: string | null
  onChange: (name: string) => void
}

function NamePicker({ value, extra, onChange }: NamePickerProps) {
  const names: string[] = [...PART_NAMES]
  if (extra && !names.includes(extra)) names.unshift(extra)
  return (
    <div className="tags" role="group" aria-label="Nome da parte">
      {names.map((name) => (
        <button key={name} type="button" className="chip chip--wide" aria-pressed={value === name} onClick={() => onChange(name)}>
          {name}
        </button>
      ))}
    </div>
  )
}

function clock(seconds: number): string {
  return formatClock(Math.floor(seconds) * 1000)
}

/** "4 acordes · de 0:40 a 1:02" */
function describePart(section: Section): string {
  const chords = plural(section.chords.length, 'acorde', 'acordes')
  if (section.start !== undefined && section.end !== undefined) return `${chords} · de ${clock(section.start)} a ${clock(section.end)}`
  if (section.start !== undefined) return `${chords} · começa em ${clock(section.start)}`
  return chords
}

interface ChordsFormProps {
  song: Song
  section: Section
  onDone: () => void
}

/** Corrige os acordes de uma parte: o campo já vem com os que estão guardados. */
function ChordsForm({ song, section, onDone }: ChordsFormProps) {
  const key = sectionKey(song, section)
  const names = key ? section.chords.map((chord) => degreeToChord(key, chord.degree)).join('  ') : ''
  // O campo já vem no tom da gravação: é nele que a correção é lida.
  const sheet = useChordSheet({
    recording: key,
    part: section.name,
    initialText: names,
    refine: (_chords, suggested) => key ?? suggested,
  })

  const save = () => {
    if (!sheet.key || sheet.degrees.length === 0) return
    const recording = key ?? sheet.key
    const degrees = sheetInRecording({ key: sheet.key, degrees: sheet.degrees }, recording)
    // Os tempos marcados só continuam valendo se o número de acordes não mudou.
    const keepTimes = degrees.length === section.chords.length
    const chords = degrees.map((degree, index) => {
      const t = keepTimes ? section.chords[index].t : undefined
      return { degree, ...(t !== undefined ? { t } : {}) }
    })
    saveSection(song.id, { ...section, chords }, key ? {} : { key: recording })
    onDone()
  }

  return (
    <div className="stack">
      <ChordSheetInput sheet={sheet} label="Acordes desta parte" recording={key} />
      <div className="btn-row">
        <button type="button" className="btn" onClick={onDone}>
          Cancelar
        </button>
        <button type="button" className="btn btn--primary" disabled={sheet.degrees.length === 0} onClick={save}>
          Salvar acordes
        </button>
      </div>
    </div>
  )
}

interface PlayerProps {
  player: Player
  playerWindow: PlayerWindow
  /** Toca um pedaço da gravação. */
  onListen: (span: PartWindow) => void
}

interface PartItemProps extends PlayerProps {
  song: Song
  section: Section
  open: boolean
  onOpen: (open: boolean) => void
}

function PartItem({ song, section, player, playerWindow, open, onOpen, onListen }: PartItemProps) {
  const { tuning } = useSettings()
  const key = sectionKey(song, section)
  const [shown, setShown] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const degrees = section.chords.map((chord) => chord.degree)

  const changeMarks = (marks: Marks) => {
    const { start: _start, end: _end, ...rest } = section
    saveSection(song.id, { ...rest, ...marks })
  }

  return (
    <li className="part">
      <div className="part__head">
        <span className="part-row__name">{section.name}</span>
        <span className="muted small">{describePart(section)}</span>
      </div>
      <div className="part__actions">
        {key && degrees.length > 0 && (
          <a className="btn btn--primary" href={partHref(song.id, section.id)}>
            Tirar
          </a>
        )}
        <button type="button" className="btn" disabled={player.status !== 'ready'} onClick={() => onListen(sectionWindow(song, section))}>
          Ouvir
        </button>
        <button type="button" className="btn" aria-expanded={open} onClick={() => onOpen(!open)}>
          {open ? 'Fechar' : 'Editar'}
        </button>
      </div>

      {open && (
        <div className="stack part__edit">
          {editing ? (
            <ChordsForm song={song} section={section} onDone={() => setEditing(false)} />
          ) : (
            <>
              {shown && key && (
                <>
                  <p className="muted small">{degrees.join(' – ')}</p>
                  <PartDiagrams degrees={degrees} keyValue={key} tuning={tuning} />
                </>
              )}
              <span className="field-label">Acordes</span>
              <div className="btn-row">
                <button type="button" className="btn" disabled={!key} aria-expanded={shown} onClick={() => setShown(!shown)}>
                  {shown ? 'Esconder' : 'Mostrar'}
                </button>
                <button type="button" className="btn" onClick={() => setEditing(true)}>
                  Corrigir
                </button>
              </div>
              <span className="field-label">Nome</span>
              <NamePicker
                value={section.name}
                extra={section.name}
                onChange={(name) => {
                  const others = song.sections.filter((item) => item.id !== section.id)
                  if (name !== section.name) saveSection(song.id, { ...section, name: uniquePartName(name, others) })
                }}
              />
              <span className="field-label">Onde fica na música</span>
              <PartControls
                player={player}
                playerWindow={{ ...playerWindow, restart: () => onListen(sectionWindow(song, section)) }}
                startLabel="Tocar"
              />
              <PartMarks
                marks={{ start: section.start, end: section.end }}
                currentTime={player.controls.currentTime}
                disabled={!player.hasPlayed}
                onChange={changeMarks}
                onEndMarked={(next) => onListen(sectionWindow(song, next))}
              />
              {confirming ? (
                <div className="btn-row">
                  <button type="button" className="btn" onClick={() => setConfirming(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn--danger" onClick={() => removeSection(song.id, section.id)}>
                    Apagar parte
                  </button>
                </div>
              ) : (
                <button type="button" className="link-btn" onClick={() => setConfirming(true)}>
                  Apagar esta parte
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
}

interface PasteFormProps {
  song: Song
  onDone: () => void
}

/** Cola a cifra direto, sem tirar antes: o gabarito fica escondido para treinar depois. */
function PasteForm({ song, onDone }: PasteFormProps) {
  const [chosen, setChosen] = useState<string | null>(null)
  const sheet = useChordSheet({ recording: song.key })
  const fromSheet = sheet.blocks[sheet.blockIndex]?.name ?? null
  const unused = PART_NAMES.find((name) => !song.sections.some((section) => section.name === name))
  const name = chosen ?? fromSheet ?? unused ?? 'Refrão'

  const save = () => {
    if (!sheet.key || sheet.degrees.length === 0) return
    const recording: Key = song.key ?? sheet.key
    const degrees = sheetInRecording({ key: sheet.key, degrees: sheet.degrees }, recording)
    saveSection(
      song.id,
      { id: crypto.randomUUID(), name: uniquePartName(name, song.sections), chords: degrees.map((degree) => ({ degree })) },
      { source: 'cifra', ...(song.key ? {} : { key: recording }) },
    )
    onDone()
  }

  return (
    <div className="stack part__edit">
      <ChordSheetInput sheet={sheet} label="Cifra da parte" recording={song.key} />
      <span className="field-label">Nome da parte</span>
      <NamePicker value={name} extra={fromSheet} onChange={setChosen} />
      {!song.key && sheet.key && (
        <p className="muted small">
          A música ainda não tem tom: ela fica com o da cifra. Se a gravação estiver em outro, troque em “Tom da gravação”.
        </p>
      )}
      <div className="btn-row">
        <button type="button" className="btn" onClick={onDone}>
          Cancelar
        </button>
        <button type="button" className="btn btn--primary" disabled={sheet.degrees.length === 0} onClick={save}>
          Guardar parte
        </button>
      </div>
    </div>
  )
}

interface PartsSectionProps extends PlayerProps {
  song: Song
  /** Parte aberta para editar. */
  openPart: string | null
  onOpenPart: (sectionId: string | null) => void
}

/** As partes da música com gabarito, e os dois jeitos de incluir uma (SPEC, M-D). */
export function PartsSection({ song, openPart, onOpenPart, ...playerProps }: PartsSectionProps) {
  const [pasting, setPasting] = useState(false)
  return (
    <section className="card" aria-labelledby="song-parts-title">
      <h2 className="card__title" id="song-parts-title">
        Partes e acordes
      </h2>
      {song.sections.length === 0 ? (
        <p className="card__text">
          Nenhuma parte ainda. Tire uma de ouvido e confira depois com a cifra; ou cole a cifra direto, e o app esconde os
          acordes para você tirar outro dia.
        </p>
      ) : (
        <ul className="parts">
          {song.sections.map((section) => (
            <PartItem
              key={section.id}
              song={song}
              section={section}
              open={openPart === section.id}
              onOpen={(open) => onOpenPart(open ? section.id : null)}
              {...playerProps}
            />
          ))}
        </ul>
      )}
      {pasting ? (
        <PasteForm song={song} onDone={() => setPasting(false)} />
      ) : (
        <>
          <a className="btn btn--primary btn--block" href={newPartHref(song.id)}>
            {song.sections.length === 0 ? 'Tirar uma parte de ouvido' : 'Tirar outra parte de ouvido'}
          </a>
          <button type="button" className="btn btn--block" onClick={() => setPasting(true)}>
            Colar a cifra de uma parte
          </button>
        </>
      )}
    </section>
  )
}
