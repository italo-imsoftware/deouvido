/**
 * Pacotes que vêm com o app (SPEC, seção 8.3): arquivos em `public/songs/`,
 * listados em `public/songs/index.json`. São servidos pelo próprio endereço do
 * app e guardados para uso sem rede, como o resto dele.
 */

export interface AppPack {
  /** Nome do arquivo, na mesma pasta do índice: "pacote-01.json". */
  file: string
  title: string
  description?: string
  /** Quantas músicas o pacote traz. */
  songs?: number
}

/** Só nomes de arquivo simples: o índice não pode apontar para fora da pasta. */
const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Lê o índice de pacotes. Entrada sem arquivo ou sem título é ignorada. */
export function readPackIndex(data: unknown): AppPack[] {
  if (!isRecord(data) || !Array.isArray(data.packs)) return []
  const packs: AppPack[] = []
  for (const item of data.packs) {
    if (!isRecord(item) || typeof item.file !== 'string' || !FILE_NAME.test(item.file)) continue
    if (typeof item.title !== 'string' || item.title.trim() === '') continue
    packs.push({
      file: item.file,
      title: item.title.trim(),
      ...(typeof item.description === 'string' && item.description.trim() ? { description: item.description.trim() } : {}),
      ...(typeof item.songs === 'number' && Number.isInteger(item.songs) && item.songs >= 0 ? { songs: item.songs } : {}),
    })
  }
  return packs
}

/** Endereço de um arquivo da pasta de pacotes. */
export function packUrl(file: string): string {
  return `${import.meta.env.BASE_URL}songs/${file}`
}

/** Busca a lista de pacotes do app. Sem rede e sem cópia guardada, devolve lista vazia. */
export async function fetchPackIndex(): Promise<AppPack[]> {
  try {
    const response = await fetch(packUrl('index.json'))
    if (!response.ok) return []
    return readPackIndex(await response.json())
  } catch {
    return []
  }
}

/** Busca o texto de um pacote do app. */
export async function fetchPackText(pack: AppPack): Promise<string> {
  const response = await fetch(packUrl(pack.file))
  if (!response.ok) throw new Error(`Pacote indisponível (${response.status}).`)
  return response.text()
}
