import { PauseIcon, PlayIcon } from '../app/icons.tsx'
import type { Player } from '../songs/usePlayer.ts'
import type { PlayerWindow } from '../songs/usePlayerWindow.ts'
import { PLAYER_STATE } from '../songs/youtube.ts'
import { Toggle } from './ExerciseParts.tsx'

/** Quanto o botão de voltar volta (SPEC, M-D). */
export const BACK_SECONDS = 5

interface PartControlsProps {
  player: Player
  playerWindow: PlayerWindow
  /** Texto do botão antes de a música tocar. */
  startLabel: string
  /** Repetição da parte. Ausente quando a parte não tem fim marcado. */
  loop?: { value: boolean; onChange: (value: boolean) => void }
}

/** Ouvir à vontade: tocar e pausar, voltar 5 segundos, voltar ao começo da parte, repetir (SPEC, M-D). */
export function PartControls({ player, playerWindow, startLabel, loop }: PartControlsProps) {
  const playing = player.state === PLAYER_STATE.PLAYING
  const heard = player.hasPlayed
  return (
    <div className="stack part-controls">
      <div className="play-trio">
        <button
          type="button"
          className="btn btn--primary btn--large"
          disabled={player.status !== 'ready'}
          onClick={playerWindow.toggle}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
          {playing ? 'Pausar' : !heard ? startLabel : playerWindow.atEnd ? 'Ouvir de novo' : 'Continuar'}
        </button>
        <button
          type="button"
          className="btn btn--large"
          disabled={!heard}
          aria-label={`Voltar ${BACK_SECONDS} segundos`}
          onClick={() => playerWindow.back(BACK_SECONDS)}
        >
          −{BACK_SECONDS} s
        </button>
        <button type="button" className="btn btn--large" disabled={!heard} onClick={playerWindow.restart}>
          Do começo
        </button>
      </div>
      {loop && <Toggle label="Repetir a parte" checked={loop.value} onChange={loop.onChange} />}
    </div>
  )
}
