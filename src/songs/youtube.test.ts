import { describe, expect, it } from 'vitest'
import {
  API_TIMEOUT_MS,
  PLAYER_STATE,
  YOUTUBE_API_URL,
  createApiLoader,
  describePlayerError,
  type ApiHost,
  type YouTubeApi,
} from './youtube.ts'

describe('erros do player (SPEC 8.2)', () => {
  it('100: vídeo indisponível; 101 e 150: incorporação desativada pelo dono. A música fica marcada', () => {
    expect(describePlayerError(100)).toMatchObject({ kind: 'not-found', songProblem: true })
    expect(describePlayerError(101)).toMatchObject({ kind: 'embed-disabled', songProblem: true })
    expect(describePlayerError(150)).toMatchObject({ kind: 'embed-disabled', songProblem: true })
    expect(describePlayerError(101).message).toBe(describePlayerError(150).message)
  })

  it('2: o identificador do vídeo não vale; trocar o link resolve, então também marca a música', () => {
    expect(describePlayerError(2)).toMatchObject({ kind: 'bad-id', songProblem: true })
  })

  it('153 (Referer) e 5 (player) não são culpa da música', () => {
    expect(describePlayerError(153)).toMatchObject({ kind: 'identity', songProblem: false })
    expect(describePlayerError(153).message).toContain('153')
    expect(describePlayerError(5)).toMatchObject({ kind: 'player', songProblem: false })
  })

  it('código desconhecido vira problema do player, com o número na mensagem', () => {
    expect(describePlayerError(999)).toMatchObject({ code: 999, kind: 'player', songProblem: false })
    expect(describePlayerError(999).message).toContain('999')
  })

  it('os estados são os da documentação', () => {
    expect(PLAYER_STATE).toEqual({ UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 })
  })
})

/** Navegador de mentira: guarda o que o carregador pediu e deixa o teste disparar os eventos. */
function fakeHost() {
  const api = { Player: class {} } as unknown as YouTubeApi
  const state = {
    api: null as YouTubeApi | null,
    scripts: [] as Array<{ src: string; fail: () => void; removed: boolean }>,
    readyCallbacks: [] as Array<() => void>,
    timers: new Map<number, { callback: () => void; ms: number }>(),
    resets: 0,
    nextTimer: 1,
  }
  const host: ApiHost = {
    api: () => state.api,
    onReady: (callback) => state.readyCallbacks.push(callback),
    addScript(src, onError) {
      const script = { src, fail: onError, removed: false }
      state.scripts.push(script)
      return () => {
        script.removed = true
      }
    },
    reset() {
      state.resets += 1
      state.api = null
    },
    setTimeout(callback, ms) {
      const id = state.nextTimer++
      state.timers.set(id, { callback, ms })
      return id
    },
    clearTimeout: (id) => void state.timers.delete(id),
  }
  /** O script chegou e a API avisou que está pronta. */
  const becomeReady = () => {
    state.api = api
    for (const callback of state.readyCallbacks) callback()
  }
  return { host, state, api, becomeReady }
}

describe('carregamento da IFrame Player API', () => {
  it('inclui o script oficial uma vez e entrega a API quando ela avisa que está pronta', async () => {
    const { host, state, api, becomeReady } = fakeHost()
    const load = createApiLoader(host)
    const first = load()
    const second = load()
    expect(second).toBe(first)
    expect(state.scripts.map((script) => script.src)).toEqual([YOUTUBE_API_URL])
    expect(YOUTUBE_API_URL).toBe('https://www.youtube.com/iframe_api')

    becomeReady()
    expect(await first).toBe(api)
    // O relógio de espera foi desarmado e o script continua na página.
    expect(state.timers.size).toBe(0)
    expect(state.scripts[0].removed).toBe(false)
    // Depois de pronta, não carrega de novo.
    expect(await load()).toBe(api)
    expect(state.scripts).toHaveLength(1)
  })

  it('se a API já está na página, não inclui script nenhum', async () => {
    const { host, state, api } = fakeHost()
    state.api = api
    expect(await createApiLoader(host)()).toBe(api)
    expect(state.scripts).toEqual([])
  })

  it('sem rede: o script falha, a carga é desfeita e a tentativa seguinte começa do zero', async () => {
    const { host, state, api, becomeReady } = fakeHost()
    const load = createApiLoader(host)
    const first = load()
    state.scripts[0].fail()
    await expect(first).rejects.toThrow('player do YouTube')
    expect(state.scripts[0].removed).toBe(true)
    expect(state.resets).toBe(1)
    expect(state.timers.size).toBe(0)

    // Um "pronto" atrasado da tentativa que falhou não ressuscita nada.
    const second = load()
    expect(second).not.toBe(first)
    expect(state.scripts).toHaveLength(2)
    becomeReady()
    expect(await second).toBe(api)
  })

  it('se a API não avisa que está pronta, a espera acaba no tempo máximo', async () => {
    const { host, state } = fakeHost()
    const pending = createApiLoader(host)()
    const [timer] = [...state.timers.values()]
    expect(timer.ms).toBe(API_TIMEOUT_MS)
    timer.callback()
    await expect(pending).rejects.toThrow()
    expect(state.scripts[0].removed).toBe(true)
  })

  it('"pronto" sem a API de verdade conta como falha', async () => {
    const { host, state } = fakeHost()
    const pending = createApiLoader(host)()
    for (const callback of state.readyCallbacks) callback()
    await expect(pending).rejects.toThrow()
    expect(state.resets).toBe(1)
  })
})
