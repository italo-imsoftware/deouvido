import { useEffect, useRef, useState } from 'react'
import { plural } from '../app/files.ts'
import { SongsIcon } from '../app/icons.tsx'
import { routeHref, songHref } from '../app/routes.ts'
import { useRoundKeys } from '../app/useRoundKeys.ts'
import { useSequenceKeys } from '../app/useSequenceKeys.ts'
import { useWakeLock } from '../app/useWakeLock.ts'
import { ChordSheetInput } from '../components/ChordSheetInput.tsx'
import { EmptyState } from '../components/EmptyState.tsx'
import { ExerciseHeader, Toggle } from '../components/ExerciseParts.tsx'
import { KeyPicker } from '../components/KeyPicker.tsx'
import { PartControls } from '../components/PartControls.tsx'
import { PartMarks, type Marks } from '../components/PartMarks.tsx'
import { PlayerFrame, PlayerNotices } from '../components/PlayerFrame.tsx'
import { SequenceEditor, ShowAsPicker } from '../components/SequenceEditor.tsx'
import { PartDiagrams, SequenceResult } from '../components/SequenceResult.tsx'
import {
  newAttempts,
  recordAttempts,
  saveSection,
  updateSettings,
  updateSong,
  useSettings,
  useSongs,
  useStorageStatus,
} from '../data/store.ts'
import type { Song } from '../data/types.ts'
import { chordsToDegrees } from '../songs/chordText.ts'
import { useChordSheet } from '../songs/useChordSheet.ts'
import { useSongPlayer } from '../songs/usePlayer.ts'
import { usePlayerWindow } from '../songs/usePlayerWindow.ts'
import { LEVELS, keyNamePt, sameKey, type Key, type Level, type Mode } from '../theory/index.ts'
import {
  clearDraft,
  compareFirstTry,
  firstTryAttempts,
  mayBeTransposed,
  readDraft,
  samePitch,
  saveDraft,
  type Comparison,
  type FirstTry,
} from '../training/firstTry.ts'
import { keyFeedback } from '../training/keyExercise.ts'
import {
  answeredChords,
  chooseChord,
  eraseChord,
  insertSlot,
  isComplete,
  selectSlot,
  type SequenceAnswer,
} from '../training/sequenceAnswer.ts'
import { PART_NAMES, partPalette, restateDegree, sectionWindow, uniquePartName } from '../training/songSequence.ts'

type Step = 'part' | 'chords' | 'sheet' | 'done'

const STEP_NUMBER: Record<Step, number> = { part: 1, chords: 2, sheet: 3, done: 4 }

/** O que ficou guardado no fim do fluxo. */
interface Saved {
  name: string
  key: Key
  degrees: string[]
  /** `null` quando o usuário não tinha a cifra e guardou a própria versão. */
  comparison: Comparison | null
}

function filledAnswer(degrees: readonly string[]): SequenceAnswer {
  return { open: true, slots: [...degrees], selected: degrees.length }
}

interface FlowProps {
  song: Song
  onAgain: () => void
}

/**
 * Tirar primeiro, conferir depois (SPEC, M-D), para uma parte ainda sem
 * gabarito: o usuário marca o tom e os acordes que ouviu; depois cola a cifra;
 * o app compara, registra as respostas e guarda a versão corrigida.
 */
function Flow({ song, onAgain }: FlowProps) {
  const settings = useSettings()
  const { showAs } = settings
  const [draft] = useState(() => readDraft(song.id))

  // O tom que a música já tinha ao abrir. Depois de guardar, ela passa a ter um, e isto não pode mudar.
  const [knownKey] = useState(song.key)
  const unused = PART_NAMES.find((name) => !song.sections.some((section) => section.name === name))

  const [step, setStep] = useState<Step>(draft?.step ?? 'part')
  const [name, setName] = useState<string>(draft?.name ?? unused ?? 'Refrão')
  const [marks, setMarks] = useState<Marks>({ start: draft?.start, end: draft?.end })
  const [tonic, setTonic] = useState<number | null>(draft?.key?.tonic ?? null)
  const [mode, setMode] = useState<Mode | null>(draft?.key?.mode ?? null)
  const [answer, setAnswer] = useState<SequenceAnswer>(() => filledAnswer(draft?.degrees ?? []))
  /** Tom em que os acordes foram marcados, para reescrevê-los se o usuário voltar e trocar o tom. */
  const [answerKey, setAnswerKey] = useState<Key | null>(knownKey ?? draft?.key ?? null)
  const [paletteLevel, setPaletteLevel] = useState<Level>(settings.level.sequence)
  /** A gravação está no tom que o usuário achou, e a cifra em outro? `null` até ele responder. */
  const [transposed, setTransposed] = useState<boolean | null>(null)
  const [loop, setLoop] = useState(true)
  const [saved, setSaved] = useState<Saved | null>(null)

  // Tempos e repetições de cada passo. Param quando o usuário vai conferir: colar a cifra não é treino.
  const counters = useRef({
    keyMs: draft?.keyMs ?? 0,
    keyReplays: draft?.keyReplays ?? 0,
    chordsMs: draft?.chordsMs ?? 0,
    replays: draft?.replays ?? 0,
    chordsSince: 0,
  })

  const span = sectionWindow(song, marks)
  const player = useSongPlayer(song, span.start)
  const heard = player.hasPlayed
  const playerWindow = usePlayerWindow(player, {
    ...span,
    loop,
    onRepeat: () => {
      if (step === 'part') counters.current.keyReplays += 1
      else if (step === 'chords') counters.current.replays += 1
    },
  })

  const foundKey: Key | null = knownKey ?? (tonic !== null && mode !== null ? { tonic, mode } : null)
  const options = partPalette(paletteLevel, foundKey?.mode ?? 'major')
  const sheet = useChordSheet({
    recording: knownKey,
    guess: foundKey ?? undefined,
    part: name,
    // Com o tom da gravação conhecido: se os acordes que ele tirou têm os nomes da
    // cifra, ela está no tom da gravação, mesmo que a parte gire em torno de outro acorde.
    refine: (chords, suggested) =>
      knownKey &&
      samePitch({ key: knownKey, degrees: answeredChords(answer) }, { key: suggested, degrees: chordsToDegrees(chords, suggested) })
        ? knownKey
        : suggested,
  })

  useWakeLock(step !== 'sheet')

  const persist = (nextStep: 'part' | 'chords' | 'sheet', slots: SequenceAnswer = answer) => {
    const { keyMs, keyReplays, chordsMs, replays } = counters.current
    saveDraft({
      songId: song.id,
      step: nextStep,
      name,
      ...marks,
      ...(!knownKey && foundKey ? { key: foundKey } : {}),
      degrees: answeredChords(slots),
      keyMs,
      keyReplays,
      chordsMs,
      replays,
    })
  }

  const changeAnswer = (next: SequenceAnswer) => {
    setAnswer(next)
    persist('chords', next)
  }

  const goTo = (next: 'part' | 'chords' | 'sheet') => {
    const now = performance.now()
    let slots = answer
    if (step === 'part' && next === 'chords') {
      if (heard && counters.current.keyMs === 0) counters.current.keyMs = Math.round(now - player.firstPlayedAt())
      // O tom mudou depois de os acordes terem sido marcados: os acordes achados no
      // braço são os mesmos; o que muda é o grau deles.
      if (foundKey && answerKey && !sameKey(foundKey, answerKey)) {
        slots = { ...answer, slots: answer.slots.map((slot) => slot && restateDegree(slot, answerKey, foundKey)) }
        setAnswer(slots)
      }
      setAnswerKey(foundKey)
    }
    // O relógio dos acordes anda só no passo dos acordes, e a partir de quando a música toca.
    if (step === 'chords' && heard) {
      counters.current.chordsMs += Math.round(now - Math.max(counters.current.chordsSince, player.firstPlayedAt()))
    }
    if (next === 'chords') counters.current.chordsSince = now
    if (next === 'sheet') player.controls.pause()
    setStep(next)
    persist(next, slots)
    window.scrollTo(0, 0)
  }

  const tried: FirstTry | null = foundKey
    ? { key: foundKey, foundKey: knownKey === undefined, degrees: answeredChords(answer) }
    : null

  const store = (key: Key, degrees: readonly string[], source: string) => {
    const section = {
      id: crypto.randomUUID(),
      name: uniquePartName(name, song.sections),
      ...marks,
      chords: degrees.map((degree) => ({ degree })),
    }
    saveSection(song.id, section, { source, ...(knownKey ? {} : { key }) })
    clearDraft()
    return section
  }

  const askTransposed =
    tried !== null && sheet.key !== null && mayBeTransposed(tried, { key: sheet.key, degrees: sheet.degrees })
  const canCompare = sheet.degrees.length > 0 && (!askTransposed || transposed !== null)
  // Colar a música inteira em vez da parte daria uma correção sem sentido.
  const muchLonger = tried !== null && sheet.degrees.length > 2 * tried.degrees.length + 4

  const compare = () => {
    if (!tried || !sheet.key || !canCompare) return
    const comparison = compareFirstTry(tried, { key: sheet.key, degrees: sheet.degrees }, transposed === true)
    const section = store(comparison.key, comparison.expected, 'cifra')
    const { keyMs, keyReplays, chordsMs, replays } = counters.current
    const attempts = firstTryAttempts(comparison, {
      songId: song.id,
      sectionId: section.id,
      level: paletteLevel,
      keySessionId: crypto.randomUUID(),
      sequenceSessionId: crypto.randomUUID(),
      keyMs,
      keyReplays,
      chordsMs,
      replays,
    })
    recordAttempts([...newAttempts(attempts.key), ...newAttempts(attempts.sequence)])
    setSaved({ name: section.name, key: comparison.key, degrees: comparison.expected, comparison })
    setStep('done')
    window.scrollTo(0, 0)
  }

  /** Sem cifra: a versão do usuário vira o gabarito, e não há resposta a registrar. */
  const keepMine = () => {
    if (!tried) return
    const section = store(tried.key, tried.degrees, 'tirada por mim')
    setSaved({ name: section.name, key: tried.key, degrees: tried.degrees, comparison: null })
    setStep('done')
    window.scrollTo(0, 0)
  }

  const partReady = foundKey !== null && (heard || draft !== null)

  useRoundKeys({
    onSpace: playerWindow.toggle,
    onEnter: () => {
      if (step === 'part' && partReady) goTo('chords')
      else if (step === 'chords' && isComplete(answer)) goTo('sheet')
    },
  })
  useSequenceKeys(answer, options, step === 'chords' && (heard || answer.slots.length > 0), changeAnswer)

  const close = { href: songHref(song.id), label: 'Fechar e voltar à música' }

  return (
    <div className="exercise exercise--wide">
      <ExerciseHeader title={step === 'done' ? 'Parte guardada' : 'Tirar uma parte'} close={close}>
        <span className="muted small">Passo {STEP_NUMBER[step]} de 4</span>
      </ExerciseHeader>

      <div className="stage">
        <div className={`stage__player${step === 'sheet' ? ' stage__player--loose' : ''}`}>
          <PlayerFrame player={player} />
          <PlayerNotices
            player={player}
            videoId={song.videoId}
            whenBlocked={
              <a className="btn" href={songHref(song.id)}>
                Trocar o link
              </a>
            }
          />
        </div>

        <div className="stage__panel">
          <div className="key-banner">
            <div>
              <span className="field-label">Tom</span>
              <div className="key-banner__name">
                {saved ? keyNamePt(saved.key) : foundKey ? keyNamePt(foundKey) : 'Qual é?'}
              </div>
            </div>
            <div className="key-banner__song">
              <span className="key-banner__title">{song.title}</span>
              <span className="muted small">{saved?.name ?? name}</span>
            </div>
          </div>

          {step !== 'sheet' && (
            <PartControls
              player={player}
              playerWindow={playerWindow}
              startLabel="Tocar"
              loop={span.end !== undefined ? { value: loop, onChange: setLoop } : undefined}
            />
          )}

          {step === 'part' && (
            <>
              <div className="stack">
                <span className="field-label">Que parte você vai tirar?</span>
                <div className="tags">
                  {PART_NAMES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className="chip chip--wide"
                      aria-pressed={name === option}
                      onClick={() => setName(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <PartMarks
                  marks={marks}
                  currentTime={player.controls.currentTime}
                  disabled={!heard}
                  onChange={setMarks}
                  onEndMarked={(next) => player.controls.seekTo(sectionWindow(song, next).start)}
                />
              </div>
              {!knownKey && (
                <div className="stack">
                  <span className="field-label">Em que tom está? A nota em que a música descansa</span>
                  <KeyPicker tonic={tonic} mode={mode} onTonic={setTonic} onMode={setMode} name="new-part-mode" disabled={!heard && !draft} />
                </div>
              )}
              <button
                type="button"
                className="btn btn--primary btn--large btn--block"
                disabled={!partReady}
                onClick={() => goTo('chords')}
              >
                Agora, os acordes
              </button>
              {!heard && !draft && <p className="muted small">Toque a música para liberar as respostas.</p>}
            </>
          )}

          {step === 'chords' && foundKey && (
            <>
              <ShowAsPicker name="new-part-show-as" value={showAs} onChange={(value) => updateSettings({ showAs: value })} />
              <p className="muted small">
                Marque os acordes na ordem em que ouvir. Ouça o baixo: ele dá a fundamental. Não precisa acertar tudo; a
                conferência vem depois.
              </p>
              <SequenceEditor
                keyValue={foundKey}
                showAs={showAs}
                answer={answer}
                options={options}
                disabled={!heard && answer.slots.length === 0}
                onSelect={(index) => setAnswer(selectSlot(answer, index))}
                onChoose={(degree) => changeAnswer(chooseChord(answer, degree))}
                onErase={() => changeAnswer(eraseChord(answer))}
                onInsert={() => setAnswer(insertSlot(answer))}
              />
              {foundKey.mode === 'major' && (
                <div className="stack">
                  <span className="field-label">Acordes para marcar</span>
                  <div className="segmented" role="radiogroup" aria-label="Acordes para marcar, por nível">
                    {LEVELS.map((level) => (
                      <label key={level} className="segmented__option">
                        <input
                          type="radio"
                          name="new-part-level"
                          checked={paletteLevel === level}
                          onChange={() => setPaletteLevel(level)}
                        />
                        <span>N{level}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="button"
                className="btn btn--primary btn--large btn--block"
                disabled={!isComplete(answer)}
                onClick={() => goTo('sheet')}
              >
                Conferir com a cifra
              </button>
              <button type="button" className="link-btn" onClick={() => goTo('part')}>
                Voltar para a parte e o tom
              </button>
            </>
          )}

          {step === 'sheet' && tried && (
            <>
              <p className="card__text">
                Você tirou {plural(tried.degrees.length, 'acorde', 'acordes')}. Agora copie os acordes desta parte da
                cifra e cole aqui. Pode sair do app para copiar: o que você marcou fica guardado.
              </p>
              <ChordSheetInput
                sheet={sheet}
                label={`Cifra: ${name}`}
                recording={knownKey}
                guess={knownKey ? undefined : tried.key}
              />
              {muchLonger && (
                <p className="notice">
                  A cifra tem {sheet.degrees.length} trocas, bem mais do que você tirou. Confira se colou só esta parte da
                  música.
                </p>
              )}
              {askTransposed && (
                <div className="stack">
                  <span className="field-label">E esta gravação, está em que tom?</span>
                  <div className="segmented" role="radiogroup" aria-label="Tom da gravação">
                    {[false, true].map((value) => (
                      <label key={String(value)} className="segmented__option">
                        <input
                          type="radio"
                          name="recording-key"
                          checked={transposed === value}
                          onChange={() => setTransposed(value)}
                        />
                        <span>
                          {value ? `${keyNamePt(tried.key)}, como achei` : `${keyNamePt(sheet.key!)}, como na cifra`}
                        </span>
                      </label>
                    ))}
                  </div>
                  <span className="muted small">
                    Cifra e gravação podem estar em tons diferentes. Vale o da gravação: toque a nota de casa no cavaquinho
                    junto com ela e veja qual das duas combina.
                  </span>
                  <PartControls player={player} playerWindow={playerWindow} startLabel="Tocar" />
                </div>
              )}
              <button
                type="button"
                className="btn btn--primary btn--large btn--block"
                disabled={!canCompare}
                onClick={compare}
              >
                Comparar
              </button>
              <button type="button" className="btn btn--block" onClick={keepMine}>
                Não tenho a cifra: guardar o que tirei
              </button>
              <button type="button" className="link-btn" onClick={() => goTo('chords')}>
                Voltar para os acordes
              </button>
            </>
          )}

          {step === 'done' && saved && (
            <>
              {saved.comparison?.keyResult && (
                <p className="feedback">
                  <strong>Tom:</strong>{' '}
                  {!saved.comparison.keyResult.correct && `você achou ${keyNamePt(saved.comparison.keyResult.answered)}. `}
                  {keyFeedback(saved.comparison.keyResult)}
                </p>
              )}
              {saved.comparison && (
                <>
                  <ShowAsPicker name="done-show-as" value={showAs} onChange={(value) => updateSettings({ showAs: value })} />
                  <SequenceResult slots={saved.comparison.slots} keyValue={saved.key} showAs={showAs} />
                </>
              )}
              <div className="stack">
                <span className="field-label">Toque junto</span>
                <p className="muted small">
                  {saved.name}: {saved.degrees.join(' – ')}
                </p>
                <PartDiagrams degrees={saved.degrees} keyValue={saved.key} tuning={settings.tuning} />
              </div>
              <div className="card settings">
                <Toggle
                  label="Conferi tocando junto"
                  hint="Marque se, tocando com a gravação, o tom e os acordes batem."
                  checked={song.verified}
                  onChange={(verified) => updateSong(song.id, { verified })}
                />
              </div>
              <p className="muted small">
                {saved.comparison
                  ? 'A cifra ficou guardada como o gabarito desta parte.'
                  : 'A sua versão ficou guardada como o gabarito desta parte.'}{' '}
                Se algum acorde não bater com a gravação, corrija na página da música.
              </p>
              <a className="btn btn--primary btn--large btn--block" href={songHref(song.id)}>
                Ir para a página da música
              </a>
              <button type="button" className="btn btn--block" onClick={onAgain}>
                Tirar outra parte
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

interface NewPartScreenProps {
  songId: string | null
}

export function NewPartScreen({ songId }: NewPartScreenProps) {
  const storage = useStorageStatus()
  const song = useSongs().find((item) => item.id === songId)
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (songId === null) window.location.hash = routeHref('treinar', 'trecho')
  }, [songId])

  if (!song) {
    const waiting = storage === 'loading' || storage === 'blocked'
    return (
      <div className="exercise">
        <ExerciseHeader title="Tirar uma parte" close={{ href: routeHref('musicas'), label: 'Fechar e voltar às músicas' }} />
        <EmptyState icon={<SongsIcon size={28} />} title={waiting ? 'Abrindo a música…' : 'Música não encontrada'}>
          {waiting ? 'Lendo a biblioteca gravada neste aparelho.' : 'Ela pode ter sido apagada. Escolha outra em Músicas.'}
        </EmptyState>
      </div>
    )
  }

  return (
    <Flow
      key={round}
      song={song}
      onAgain={() => {
        setRound((count) => count + 1)
        window.scrollTo(0, 0)
      }}
    />
  )
}
