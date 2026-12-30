import { useMemo, useState } from 'react'
import { rankKeys, sameKey, suggestChordKey, type Key } from '../theory/index.ts'
import { chordsToDegrees, parseChordText, type ChordBlock } from './chordText.ts'

const SUGGESTED_KEYS = 3

interface ChordSheetOptions {
  /** Tom da gravação, se já for conhecido. */
  recording?: Key
  /** Tom que o usuário achou: entra entre as opções, sem ser sugerido. */
  guess?: Key
  /** Parte que está sendo preenchida: se a cifra trouxer uma com esse nome, ela vem escolhida. */
  part?: string
  /** Acordes que já estão na parte, para corrigir. */
  initialText?: string
  /**
   * Revê o tom sugerido com o que mais se sabe: os acordes que o usuário tirou,
   * ou o fato de o texto já estar no tom da gravação.
   */
  refine?: (chords: readonly string[], suggested: Key) => Key
}

export interface ChordSheet {
  text: string
  setText: (text: string) => void
  blocks: ChordBlock[]
  blockIndex: number
  setBlock: (index: number) => void
  ignoredLines: number
  /** Acordes lidos na parte escolhida, como estão na cifra. */
  chords: string[]
  /** Tom da cifra; `null` enquanto não há acorde. */
  key: Key | null
  setKey: (key: Key) => void
  keyOptions: Key[]
  /** Os acordes como graus do tom da cifra, sem repetições seguidas. */
  degrees: string[]
}

/** Uma cifra colada: o texto fica só na tela; daqui saem os graus. */
export function useChordSheet({ recording, guess, part, initialText = '', refine }: ChordSheetOptions): ChordSheet {
  const [text, setText] = useState(initialText)
  const [chosenBlock, setBlock] = useState<number | null>(null)
  const [chosenKey, setKey] = useState<Key | null>(null)

  const { blocks, ignoredLines } = useMemo(() => parseChordText(text), [text])
  const samePart = blocks.findIndex((block) => block.name !== null && block.name === part)
  const blockIndex = chosenBlock !== null && chosenBlock < blocks.length ? chosenBlock : Math.max(0, samePart)
  const chords = blocks[blockIndex]?.chords ?? []

  const suggested = suggestChordKey(chords, recording)
  const key = suggested && (chosenKey ?? (refine ? refine(chords, suggested) : suggested))
  const keyOptions: Key[] = []
  if (chords.length > 0) {
    const ranked = rankKeys(chords)
      .slice(0, SUGGESTED_KEYS)
      .map((item) => item.key)
    for (const option of [key, recording, ...ranked, guess]) {
      if (option && !keyOptions.some((item) => sameKey(item, option))) keyOptions.push(option)
    }
  }

  return {
    text,
    setText: (next) => {
      setText(next)
      // Texto novo, leitura nova: a escolha de antes valia para os acordes de antes.
      setBlock(null)
      setKey(null)
    },
    blocks,
    blockIndex,
    setBlock: (index) => {
      setBlock(index)
      setKey(null)
    },
    ignoredLines,
    chords,
    key,
    setKey,
    keyOptions,
    degrees: key ? chordsToDegrees(chords, key) : [],
  }
}
