/** Arquivos que entram e saem do app: backup e pacotes de músicas. */

/**
 * Um arquivo de anos de treino diário não chega perto disto; o limite evita
 * abrir por engano um vídeo.
 */
export const MAX_IMPORT_BYTES = 100 * 1024 * 1024

/** Entrega um JSON ao navegador como download. */
export function downloadJson(name: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "1 música", "3 músicas". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}
