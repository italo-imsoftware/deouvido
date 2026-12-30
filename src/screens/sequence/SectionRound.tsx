import { useRef, useState, type ReactNode } from 'react'
import { songHref } from '../../app/routes.ts'
import { useRoundKeys } from '../../app/useRoundKeys.ts'
import { useSequenceKeys } from '../../app/useSequenceKeys.ts'
import { ExerciseHeader } from '../../components/ExerciseParts.tsx'
import { PartControls } from '../../components/PartControls.tsx'
import { PlayerFrame, PlayerNotices } from '../../components/PlayerFrame.tsx'
import { SequenceEditor, ShowAsPicker } from '../../components/SequenceEditor.tsx'
import { PartDiagrams, SequenceResult } from '../../components/SequenceResult.tsx'
import { newAttempts, recordAttempts, updateSettings } from '../../data/store.ts'
import type { Section, Settings, Song } from '../../data/types.ts'
import { useSongPlayer } from '../../songs/usePlayer.ts'
import { usePlayerWindow } from '../../songs/usePlayerWindow.ts'
import { keyNamePt, type Key } from '../../theory/index.ts'
import type { PartScore } from '../../training/daily.ts'
import {
  answeredChords,
  chooseChord,
  emptyAnswer,
  eraseChord,
  insertSlot,
  isComplete,
  selectSlot,
} from '../../training/sequenceAnswer.ts'
import {
  gradeAligned,
  gradeSlots,
  partLevel,
  partPalette,
  sectionWindow,
  sequenceAttempts,
  sequenceScore,
  type SequenceSlot,
} from '../../training/songSequence.ts'

interface SectionRoundProps {
  song: Song
  section: Section
  /** Tom da parte. */
  keyValue: Key
  settings: Settings
  sessionId: string
  title: string
  /** Canto do cabeçalho, no Treino do dia. */
  progress?: ReactNode
  nextLabel: string
  onNext: (score: PartScore) => void
  close?: { href: string; label: string }
  /** A gravação não toca, ou o player falhou: segue sem registrar resposta. */
  onSkip?: () => void
  /** Outro caminho ao lado do botão de seguir. */
  aside?: ReactNode
}

/**
 * "Tirar o trecho" com gabarito (SPEC, M-D): o usuário ouve uma parte da
 * música quantas vezes quiser e marca o grau de cada acorde. Não depende de
 * marcação de tempo.
 */
export function SectionRound({
  song,
  section,
  keyValue,
  settings,
  sessionId,
  title,
  progress,
  nextLabel,
  onNext,
  close,
  onSkip,
  aside,
}: SectionRoundProps) {
  const span = sectionWindow(song, section)
  const player = useSongPlayer(song, span.start)
  const expected = section.chords.map((chord) => chord.degree)
  const level = partLevel(settings.level.sequence, expected)
  const options = partPalette(level, keyValue.mode)
  const { showAs, hideCount } = settings

  const [answer, setAnswer] = useState(() => emptyAnswer(hideCount ? null : expected.length))
  const [results, setResults] = useState<SequenceSlot[] | null>(null)
  const [loop, setLoop] = useState(true)
  const replays = useRef(0)

  // A resposta só abre depois que a música toca de verdade: é o player que diz.
  const heard = player.hasPlayed
  const answered = results !== null

  const playerWindow = usePlayerWindow(player, {
    ...span,
    loop,
    onRepeat: () => {
      if (!answered) replays.current += 1
    },
  })

  const finish = () => {
    if (!heard || answered) return
    const graded = answer.open
      ? gradeAligned(keyValue.mode, expected, answeredChords(answer))
      : gradeSlots(expected, answer.slots)
    recordAttempts(
      newAttempts(
        sequenceAttempts(graded, {
          sessionId,
          songId: song.id,
          sectionId: section.id,
          key: keyValue,
          level,
          responseMs: Math.round(performance.now() - player.firstPlayedAt()),
          replays: replays.current,
        }),
      ),
    )
    setResults(graded)
  }

  const next = () => {
    if (!results) return
    const { right, total } = sequenceScore(results)
    onNext({ right, total })
  }

  useRoundKeys({
    onSpace: playerWindow.toggle,
    onEnter: () => {
      if (answered) next()
      else if (isComplete(answer)) finish()
    },
  })
  useSequenceKeys(answer, options, heard && !answered, setAnswer)

  const skipButton = onSkip && (
    <button type="button" className="btn btn--primary" onClick={onSkip}>
      Pular esta parte
    </button>
  )

  return (
    <div className="exercise exercise--wide">
      <ExerciseHeader title={title} close={close}>
        {progress}
      </ExerciseHeader>

      <div className="stage">
        <div className="stage__player">
          <PlayerFrame player={player} />
          <PlayerNotices
            player={player}
            videoId={song.videoId}
            whenBlocked={
              <>
                <a className="btn" href={songHref(song.id)}>
                  Trocar o link
                </a>
                {skipButton}
              </>
            }
            whenError={!answered && skipButton}
            whenOffline={skipButton}
          />
        </div>

        <div className="stage__panel">
          <div className="key-banner">
            <div>
              <span className="field-label">Tom</span>
              <div className="key-banner__name">{keyNamePt(keyValue)}</div>
            </div>
            <div className="key-banner__song">
              <span className="key-banner__title">{section.name}</span>
              <span className="muted small">{song.title}</span>
            </div>
          </div>

          <PartControls
            player={player}
            playerWindow={playerWindow}
            startLabel="Tocar a parte"
            loop={span.end !== undefined ? { value: loop, onChange: setLoop } : undefined}
          />

          <ShowAsPicker name="round-show-as" value={showAs} onChange={(value) => updateSettings({ showAs: value })} />

          {!results ? (
            <>
              {!heard && (
                <p className="notice">
                  {hideCount
                    ? 'Toque a parte e marque os acordes na ordem em que ouvir. O app não diz quantos são.'
                    : `Esta parte tem ${expected.length} ${expected.length === 1 ? 'acorde' : 'acordes'}. Toque quantas vezes quiser e marque cada um.`}{' '}
                  Ouça o baixo: ele dá a fundamental.
                </p>
              )}
              <SequenceEditor
                keyValue={keyValue}
                showAs={showAs}
                answer={answer}
                options={options}
                disabled={!heard}
                onSelect={(index) => setAnswer(selectSlot(answer, index))}
                onChoose={(degree) => setAnswer(chooseChord(answer, degree))}
                onErase={() => setAnswer(eraseChord(answer))}
                onInsert={() => setAnswer(insertSlot(answer))}
              />
              <button
                type="button"
                className="btn btn--primary btn--large btn--block"
                disabled={!heard || !isComplete(answer)}
                onClick={finish}
              >
                Conferir
              </button>
              <button type="button" className="link-btn" disabled={!heard} onClick={finish}>
                Não sei o resto: mostrar a resposta
              </button>
            </>
          ) : (
            <>
              <SequenceResult slots={results} keyValue={keyValue} showAs={showAs} />
              <p className="muted small">
                Toque de novo e acompanhe no cavaquinho.
                {!song.verified &&
                  ' Este gabarito ainda não foi conferido: se tocando junto algum acorde não bater, corrija na página da música.'}
              </p>
              <div className="stack">
                <span className="field-label">Acordes da parte</span>
                <PartDiagrams degrees={expected} keyValue={keyValue} tuning={settings.tuning} />
              </div>
              <button type="button" className="btn btn--primary btn--large btn--block" onClick={next}>
                {nextLabel}
              </button>
              {aside}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
