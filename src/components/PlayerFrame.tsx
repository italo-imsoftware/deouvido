import type { ReactNode } from 'react'
import { youtubeMusicUrl } from '../songs/link.ts'
import type { Player } from '../songs/usePlayer.ts'

interface PlayerFrameProps {
  player: Player
}

/**
 * O player do YouTube na tela (SPEC, seção 8.2): sempre visível, com pelo
 * menos 200 × 200 px e sem nada por cima. O texto de espera fica atrás do
 * player e some quando ele está pronto.
 */
export function PlayerFrame({ player }: PlayerFrameProps) {
  return (
    <div className="player">
      {player.status !== 'ready' && (
        <p className="player__wait">{player.status === 'failed' ? 'O player não carregou.' : 'Carregando o player…'}</p>
      )}
      <div className="player__frame" ref={player.frameRef} />
    </div>
  )
}

interface PlayerNoticesProps {
  player: Player
  videoId: string
  /** O que oferecer quando a gravação não toca dentro do app: trocar o link, pular a música. */
  whenBlocked?: ReactNode
  /** O que oferecer, além de tentar de novo, quando o player não carrega: usar o som sintetizado. */
  whenOffline?: ReactNode
  /** O que oferecer, além de tentar de novo, quando o player falha sem culpa da gravação: pular a música. */
  whenError?: ReactNode
}

/** Avisos do player, sempre abaixo dele: gravação barrada, falta de rede, início segurado pelo navegador. */
export function PlayerNotices({ player, videoId, whenBlocked, whenOffline, whenError }: PlayerNoticesProps) {
  if (player.status === 'failed') {
    return (
      <div className="notice stack" role="status">
        <span>Não deu para carregar o player do YouTube. As músicas reais precisam de internet.</span>
        <div className="notice__actions">
          <button type="button" className="btn" onClick={player.retry}>
            Tentar de novo
          </button>
          {whenOffline}
        </div>
      </div>
    )
  }

  if (player.error?.songProblem) {
    return (
      <div className="notice stack" role="status">
        <span>
          <strong>Esta gravação não toca dentro do app.</strong> {player.error.message} Você pode ouvir no YouTube Music
          ou trocar o link por outra versão da música.
        </span>
        <div className="notice__actions">
          <a className="btn" href={youtubeMusicUrl(videoId)} target="_blank" rel="noopener">
            Abrir no YouTube Music
          </a>
          {whenBlocked}
        </div>
      </div>
    )
  }

  if (player.error) {
    return (
      <div className="notice stack" role="status">
        <span>{player.error.message}</span>
        <div className="notice__actions">
          <button type="button" className="btn" onClick={player.retry}>
            Tentar de novo
          </button>
          {whenError}
        </div>
      </div>
    )
  }

  if (player.autoplayBlocked) {
    return (
      <p className="notice" role="status">
        O navegador segurou o início da música. Toque no botão de tocar dentro do vídeo.
      </p>
    )
  }

  return null
}
