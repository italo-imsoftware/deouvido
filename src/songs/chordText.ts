/**
 * Leitura de uma cifra colada (SPEC, M-D): do texto que o usuário copiou, tira
 * só os nomes dos acordes. A cifra costuma vir com letra, tablatura e marcas de
 * repetição; nada disso é guardado. Os nomes de parte só saem daqui se forem de
 * uma lista fechada ("Refrão", "Intro"), então um verso nunca vira nome.
 */

import { chordToDegree, parseChordName, type Key } from '../theory/index.ts'

export interface ChordBlock {
  /** Nome da parte, quando a cifra traz um título conhecido; senão, `null`. */
  name: string | null
  /** Acordes como estão escritos na cifra, na ordem. */
  chords: string[]
}

export interface ParsedChordText {
  /** Partes com pelo menos um acorde. */
  blocks: ChordBlock[]
  /** Linhas de letra ou de tablatura, deixadas de fora. */
  ignoredLines: number
}

const ORDINALS = 'primeira|segunda|terceira|quarta|quinta'

/** Títulos de parte reconhecidos, já sem acento e em minúsculas. */
const NAMED_PARTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(intro|introducao)$/, 'Introdução'],
  [/^(refrao|estribilho|coro|chorus)( final)?$/, 'Refrão'],
  [/^pre[- ]?refrao$/, 'Pré-refrão'],
  [/^(ponte|bridge)$/, 'Ponte'],
  [/^solo$/, 'Solo'],
  [/^(interludio|instrumental)$/, 'Interlúdio'],
  [/^(final|fim|coda|encerramento)$/, 'Final'],
]

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Nome padrão de uma parte, ou `null` se o texto não for um título conhecido. */
export function partName(text: string): string | null {
  const name = plain(text)
  for (const [pattern, label] of NAMED_PARTS) if (pattern.test(name)) return label
  const ordinal = new RegExp(`^(${ORDINALS}) parte$`).exec(name)
  if (ordinal) return `${ordinal[1][0].toUpperCase()}${ordinal[1].slice(1)} parte`
  const letter = /^parte ([a-e]|\d{1,2})$/.exec(name)
  if (letter) return `Parte ${letter[1].toUpperCase()}`
  const verse = /^(?:verso|estrofe)(?: (\d{1,2}))?$/.exec(name)
  if (verse) return verse[1] ? `Verso ${verse[1]}` : 'Verso'
  return null
}

/** Marcas que aparecem entre acordes e não são acordes: "2x", "(3x)", "bis", "%", "N.C.", barras e traços. */
const NOISE = /^(?:\(?x?\d{1,2}x?\)?|\(?bis\)?|n\.?c\.?|[%/:.*\-()[\]{}~_+]+)$/i
/** Linha de tablatura: "E|---0--2---|". */
const TAB_LINE = /^\s*[A-Ga-g][#b]?\s*[|:].*-{2,}/

function count(text: string, char: string): number {
  return text.split(char).length - 1
}

/** Tira aspas, asteriscos e parênteses que envolvem o acorde sem fazer parte dele: "(C", "G)". */
function cleanToken(token: string): string {
  let text = token.replace(/^[*'"“”:.]+/, '').replace(/[*'"“”:]+$/, '')
  while (text.startsWith('(') && count(text, '(') > count(text, ')')) text = text.slice(1)
  while (text.endsWith(')') && count(text, ')') > count(text, '(')) text = text.slice(0, -1)
  return /^\([^()]*\)$/.test(text) ? text.slice(1, -1) : text
}

interface TokenChords {
  names: string[]
  /** Escrito com a letra maiúscula, como em cifra. "em" e "a" minúsculos são também palavras. */
  strict: boolean
}

function readToken(token: string): TokenChords | null {
  if (parseChordName(token)) return { names: [token], strict: true }
  const upper = token[0].toUpperCase() + token.slice(1)
  if (upper !== token && parseChordName(upper)) return { names: [upper], strict: false }
  // Acordes emendados por traço: "C-G-Am".
  const parts = token.split('-').filter(Boolean)
  if (parts.length > 1 && parts.every((part) => parseChordName(part))) return { names: parts, strict: true }
  return null
}

/** Acordes de uma linha, ou `null` quando ela é de letra. */
function readChordLine(line: string): string[] | null {
  const chords: string[] = []
  let words = 0
  let loose = 0
  for (const raw of line.split(/[\s|,;→·•–—]+/)) {
    if (raw === '' || NOISE.test(raw)) continue
    const token = cleanToken(raw)
    if (token === '' || NOISE.test(token)) continue
    const found = readToken(token)
    if (!found) {
      words += 1
      continue
    }
    chords.push(...found.names)
    if (!found.strict) loose += 1
  }
  if (chords.length === 0) return null
  if (words === 0) return chords
  // Uma palavra perdida entre acordes ("C G Am F repete") não derruba a linha.
  return loose === 0 && chords.length >= 3 && chords.length > 2 * words ? chords : null
}

/** Lê o texto colado. Separa por partes quando a cifra traz títulos ("[Refrão]", "Intro:"). */
export function parseChordText(text: string): ParsedChordText {
  const blocks: ChordBlock[] = [{ name: null, chords: [] }]
  let ignoredLines = 0

  const startBlock = (name: string | null) => {
    const current = blocks[blocks.length - 1]
    if (current.chords.length === 0) current.name = name
    else blocks.push({ name, chords: [] })
  }

  const readLine = (line: string) => {
    if (line.trim() === '') return
    const chords = TAB_LINE.test(line) ? null : readChordLine(line)
    if (chords) blocks[blocks.length - 1].chords.push(...chords)
    else ignoredLines += 1
  }

  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue

    // Acordes entre colchetes no meio da letra: "[C]… [G7]…".
    const inBrackets = [...line.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1].trim())
    const alone = /^\s*\[[^\]]+\]\s*$/.test(line)
    if (!alone && inBrackets.length > 0 && inBrackets.every((item) => parseChordName(item))) {
      blocks[blocks.length - 1].chords.push(...inBrackets)
      continue
    }

    const bracket = /^\s*\[([^\]]+)\]\s*(.*)$/.exec(line)
    if (bracket) {
      const letter = /^[A-E]$/.exec(bracket[1].trim())
      startBlock(letter ? `Parte ${letter[0]}` : partName(bracket[1]))
      readLine(bracket[2])
      continue
    }

    const colon = /^\s*([^:|]{2,30}):\s*(.*)$/.exec(line)
    const title = colon ? partName(colon[1]) : partName(line)
    if (title) {
      startBlock(title)
      if (colon) readLine(colon[2])
      continue
    }
    readLine(line)
  }

  return { blocks: blocks.filter((block) => block.chords.length > 0), ignoredLines }
}

/**
 * Converte os acordes da cifra em graus do tom dela. Extensões e baixo são
 * ignorados, e o mesmo acorde repetido em seguida vira um só: de ouvido, não
 * houve troca.
 */
export function chordsToDegrees(chords: readonly string[], key: Key): string[] {
  const degrees: string[] = []
  for (const chord of chords) {
    const degree = chordToDegree(key, chord)
    if (degree !== degrees[degrees.length - 1]) degrees.push(degree)
  }
  return degrees
}
