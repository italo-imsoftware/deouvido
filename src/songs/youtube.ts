/**
 * Player do YouTube pela IFrame Player API, que é o caminho oficial para tocar
 * uma gravação dentro do app (SPEC, seção 8.2). Aqui ficam o carregamento da
 * API, os tipos da parte dela que o app usa e a leitura dos códigos de erro.
 *
 * Conferido na documentação oficial em 29/12/2026 (SPEC, seção 15):
 * - o script é `https://www.youtube.com/iframe_api` e avisa que está pronto
 *   chamando `onYouTubeIframeAPIReady`;
 * - erros de `onError`: 2, 5, 100, 101, 150 e 153;
 * - `onAutoplayBlocked` avisa quando o navegador segura o início da reprodução;
 * - o player precisa de pelo menos 200 × 200 px e de nada na frente dele;
 * - a página se identifica pelo cabeçalho Referer, que o navegador manda
 *   sozinho quando a política de referrer não é "no-referrer".
 *
 * O app não lê, não baixa e não analisa o áudio: só manda tocar, pausar e
 * mudar de ponto, e lê o tempo e o estado.
 */

export const YOUTUBE_API_URL = 'https://www.youtube.com/iframe_api'

/** Tempo máximo de espera pelo carregamento da API. */
export const API_TIMEOUT_MS = 15_000

/** Estados que o player informa em `onStateChange` e em `getPlayerState()`. */
export const PLAYER_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const

export type PlayerState = (typeof PLAYER_STATE)[keyof typeof PLAYER_STATE]

/** A parte do `YT.Player` que o app usa. */
export interface YouTubePlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  destroy(): void
}

export interface PlayerEvent {
  data: number
}

export interface PlayerOptions {
  width: string
  height: string
  videoId: string
  playerVars: Record<string, string | number>
  events: {
    onReady?: () => void
    onStateChange?: (event: PlayerEvent) => void
    onError?: (event: PlayerEvent) => void
    onAutoplayBlocked?: () => void
  }
}

export interface YouTubeApi {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer
}

declare global {
  interface Window {
    YT?: Partial<YouTubeApi>
    onYouTubeIframeAPIReady?: () => void
  }
}

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

export type PlayerErrorKind = 'bad-id' | 'not-found' | 'embed-disabled' | 'identity' | 'player'

export interface PlayerError {
  code: number
  kind: PlayerErrorKind
  /**
   * O problema é desta gravação: ela fica marcada como indisponível no player
   * e trocar o link por outra versão resolve. Nos outros casos o problema é do
   * player ou da página, e a música não leva a culpa.
   */
  songProblem: boolean
  /** Explicação para o usuário. */
  message: string
}

/** Lê o código de `onError` (SPEC 8.2: 100, 101 e 150 marcam a música; 153 é o Referer). */
export function describePlayerError(code: number): PlayerError {
  switch (code) {
    case 2:
      return {
        code,
        kind: 'bad-id',
        songProblem: true,
        message: 'O endereço deste vídeo não vale para o player. Confira o link da música.',
      }
    case 100:
      return { code, kind: 'not-found', songProblem: true, message: 'Este vídeo saiu do ar ou é privado.' }
    case 101:
    case 150:
      // Na prática o player também devolve 150 para um vídeo que não existe
      // (visto em 29/12/2026), então o texto não afirma mais do que se sabe.
      return {
        code,
        kind: 'embed-disabled',
        songProblem: true,
        message:
          'O YouTube não libera este vídeo para tocar em outros sites. Costuma ser escolha do dono do vídeo; também acontece quando ele saiu do ar.',
      }
    case 153:
      return {
        code,
        kind: 'identity',
        songProblem: false,
        message:
          'O YouTube não recebeu a identificação desta página (erro 153). O problema é do endereço em que o app está aberto, e não da música.',
      }
    default:
      return {
        code,
        kind: 'player',
        songProblem: false,
        message: `O player teve um problema para tocar esta gravação (erro ${code}).`,
      }
  }
}

// ---------------------------------------------------------------------------
// Carregamento da API
// ---------------------------------------------------------------------------

/** O que o carregador precisa do navegador. Separado para poder ser testado. */
export interface ApiHost {
  /** A API, se já estiver pronta. */
  api(): YouTubeApi | null
  /** Registra o aviso de "pronto" da API (`onYouTubeIframeAPIReady`). */
  onReady(callback: () => void): void
  /** Inclui o script na página. Devolve como tirar. */
  addScript(src: string, onError: () => void): () => void
  /** Esquece uma API que ficou pela metade, para a próxima tentativa começar do zero. */
  reset(): void
  setTimeout(callback: () => void, ms: number): number
  clearTimeout(id: number): void
}

/**
 * Carregador da API: uma carga só, compartilhada por todos os players. Se a
 * carga falha (sem rede, por exemplo), a chamada seguinte tenta de novo.
 */
export function createApiLoader(host: ApiHost): () => Promise<YouTubeApi> {
  let pending: Promise<YouTubeApi> | null = null

  const start = () =>
    new Promise<YouTubeApi>((resolve, reject) => {
      const ready = host.api()
      if (ready) {
        resolve(ready)
        return
      }

      let finished = false
      let removeScript = () => {}
      const fail = () => {
        if (finished) return
        finished = true
        host.clearTimeout(timer)
        removeScript()
        host.reset()
        reject(new Error('Não deu para carregar o player do YouTube.'))
      }
      const timer = host.setTimeout(fail, API_TIMEOUT_MS)

      host.onReady(() => {
        if (finished) return
        const api = host.api()
        if (!api) {
          fail()
          return
        }
        finished = true
        host.clearTimeout(timer)
        resolve(api)
      })
      removeScript = host.addScript(YOUTUBE_API_URL, fail)
    })

  return () => {
    if (!pending) {
      const attempt = start()
      pending = attempt
      attempt.catch(() => {
        if (pending === attempt) pending = null
      })
    }
    return pending
  }
}

const browserHost: ApiHost = {
  api: () => (window.YT?.Player ? (window.YT as YouTubeApi) : null),
  onReady(callback) {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      callback()
    }
  },
  addScript(src, onError) {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onerror = onError
    document.head.append(script)
    return () => script.remove()
  },
  reset() {
    // O script da API só recomeça a carga se não encontrar `YT` na página.
    window.YT = undefined
  },
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => window.clearTimeout(id),
}

/** Carrega a IFrame Player API (uma vez) e devolve o `YT`. */
export const loadYouTubeApi = createApiLoader(browserHost)
