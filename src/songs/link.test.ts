import { describe, expect, it } from 'vitest'
import { isVideoId, parseVideoId, youtubeMusicUrl } from './link.ts'

const ID = 'M7lc1UVf-VE'

describe('link colado → videoId (SPEC 8.3)', () => {
  it('aceita os três formatos da spec', () => {
    expect(parseVideoId(`https://music.youtube.com/watch?v=${ID}`)).toBe(ID)
    expect(parseVideoId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID)
    expect(parseVideoId(`https://youtu.be/${ID}`)).toBe(ID)
  })

  it('ignora o que o botão de compartilhar acrescenta', () => {
    expect(parseVideoId(`https://music.youtube.com/watch?v=${ID}&si=AbCdEfGh123&feature=share`)).toBe(ID)
    expect(parseVideoId(`https://music.youtube.com/watch?list=RDAMVM${ID}&v=${ID}`)).toBe(ID)
    expect(parseVideoId(`https://youtu.be/${ID}?si=xyz&t=42`)).toBe(ID)
    expect(parseVideoId(`https://www.youtube.com/watch?v=${ID}#t=30`)).toBe(ID)
  })

  it('aceita sem "https://", com "m." e com espaços em volta', () => {
    expect(parseVideoId(`music.youtube.com/watch?v=${ID}`)).toBe(ID)
    expect(parseVideoId(`  https://m.youtube.com/watch?v=${ID}\n`)).toBe(ID)
    expect(parseVideoId(`youtu.be/${ID}`)).toBe(ID)
    expect(parseVideoId(`HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`)).toBe(ID)
  })

  it('aceita shorts, ao vivo, incorporado e o identificador sozinho', () => {
    expect(parseVideoId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID)
    expect(parseVideoId(`https://www.youtube.com/live/${ID}?feature=share`)).toBe(ID)
    expect(parseVideoId(`https://www.youtube.com/embed/${ID}`)).toBe(ID)
    expect(parseVideoId(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(ID)
    expect(parseVideoId(ID)).toBe(ID)
  })

  it('acha o link no meio de um texto compartilhado', () => {
    expect(parseVideoId(`Ouça essa: https://music.youtube.com/watch?v=${ID}&si=abc no YouTube Music`)).toBe(ID)
  })

  it('recusa o que não é um vídeo do YouTube', () => {
    for (const text of [
      '',
      'trem das onze',
      'https://music.youtube.com/playlist?list=PL123',
      'https://www.youtube.com/@canal',
      'https://www.youtube.com/watch?v=curto',
      'https://www.youtube.com/watch?v=tem!caracter',
      `https://vimeo.com/${ID}`,
      `https://youtube.com.exemplo.com/watch?v=${ID}`,
      `https://notyoutube.com/watch?v=${ID}`,
      `ftp://youtu.be/${ID}`,
      'https://youtu.be/',
    ]) {
      expect(parseVideoId(text), text).toBeNull()
    }
  })

  it('reconhece um identificador: 11 caracteres de letras, números, "-" e "_"', () => {
    expect(isVideoId(ID)).toBe(true)
    expect(isVideoId('a_b-c_d-e_f')).toBe(true)
    expect(isVideoId('curto')).toBe(false)
    expect(isVideoId(`${ID}x`)).toBe(false)
    expect(isVideoId('com espaço!')).toBe(false)
  })

  it('monta o endereço para abrir no YouTube Music', () => {
    expect(youtubeMusicUrl(ID)).toBe(`https://music.youtube.com/watch?v=${ID}`)
  })
})
