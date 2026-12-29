/**
 * Links do YouTube e do YouTube Music (SPEC, seção 8.3). Toda faixa do YouTube
 * Music é um vídeo do YouTube: o que o app guarda é só o `videoId`.
 */

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/** Endereços do YouTube, sem o prefixo "www.", "m." ou "music.". */
const WATCH_HOSTS = ['youtube.com', 'youtube-nocookie.com']
const SHORT_HOST = 'youtu.be'

/** Caminhos em que o identificador vem logo depois: youtube.com/shorts/ID. */
const ID_PATHS = ['embed', 'shorts', 'live', 'v']

export function isVideoId(text: string): boolean {
  return VIDEO_ID.test(text)
}

function idFromUrl(url: URL): string | null {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '')
  const parts = url.pathname.split('/').filter(Boolean)

  if (host === SHORT_HOST) return parts[0] ?? null
  if (!WATCH_HOSTS.includes(host)) return null
  if (parts[0] === 'watch') return url.searchParams.get('v')
  if (parts.length >= 2 && ID_PATHS.includes(parts[0])) return parts[1]
  return null
}

/**
 * Tira o `videoId` do que o usuário colou. Aceita `music.youtube.com/watch?v=`,
 * `youtube.com/watch?v=`, `youtu.be/`, com ou sem "https://" e com os parâmetros
 * extras que o botão de compartilhar acrescenta; aceita também o identificador
 * sozinho. Devolve `null` quando não reconhece.
 */
export function parseVideoId(text: string): string | null {
  const trimmed = text.trim()
  if (isVideoId(trimmed)) return trimmed

  // Quem compartilha pelo celular às vezes cola o título junto com o link.
  for (const token of trimmed.split(/\s+/)) {
    if (!/youtu/i.test(token)) continue
    let url: URL
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(token) ? token : `https://${token}`)
    } catch {
      continue
    }
    const id = idFromUrl(url)
    if (id && isVideoId(id)) return id
  }
  return null
}

/** Endereço para abrir a gravação no YouTube Music, fora do app. */
export function youtubeMusicUrl(videoId: string): string {
  return `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`
}
