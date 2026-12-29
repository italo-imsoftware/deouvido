import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { PlayIcon, StopIcon } from '../app/icons.tsx'
import type { OfflineStatus, PwaState } from '../app/pwa.ts'
import { useTheme, type ThemeChoice } from '../app/theme.ts'
import { planSequence, voiceChord } from '../audio/plan.ts'
import type { TimbreId } from '../audio/pluck.ts'
import { usePlayback } from '../audio/usePlayback.ts'
import { backupFileName, parseBackup } from '../data/backup.ts'
import { eraseAllData, exportBackup, importBackup, updateSettings, useAttempts, useSettings } from '../data/store.ts'
import { ALL_KEYS, keyName, keyNamePt, sameKey, type Key } from '../theory/index.ts'

const THEMES: Array<{ value: ThemeChoice; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

const TIMBRES: Array<{ value: TimbreId; label: string }> = [
  { value: 'bright', label: 'Brilhante' },
  { value: 'dry', label: 'Seco' },
]

/** O que o botão "Testar o som" toca: I, IV, V7 e I em Sol maior. */
const TEST_CHORDS = ['G', 'C', 'D7', 'G']

const OFFLINE_TEXT: Record<OfflineStatus, string> = {
  ready: 'Funciona sem rede',
  preparing: 'Preparando…',
  dev: 'Desligado (modo dev)',
  unsupported: 'Precisa de HTTPS',
}

/** Um backup de anos de treino diário não chega perto disto; o limite evita abrir por engano um vídeo. */
const MAX_BACKUP_BYTES = 100 * 1024 * 1024

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

interface SettingsScreenProps {
  pwa: PwaState
}

export function SettingsScreen({ pwa }: SettingsScreenProps) {
  const [theme, setTheme] = useTheme()
  const settings = useSettings()
  const playback = usePlayback()

  const attemptCount = useAttempts().length
  const fileInput = useRef<HTMLInputElement>(null)
  const [backupStatus, setBackupStatus] = useState<string | null>(null)
  const [confirmErase, setConfirmErase] = useState(false)

  const exportFile = () => {
    const backup = exportBackup()
    const name = backupFileName()
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setBackupStatus(`Backup com ${plural(backup.attempts.length, 'tentativa', 'tentativas')}. Procure ${name} nos downloads.`)
  }

  const importFile = async (file: File) => {
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupStatus('Este arquivo é grande demais para ser um backup do De Ouvido.')
      return
    }
    try {
      const parsed = parseBackup(await file.text())
      if (!parsed.ok) {
        setBackupStatus(parsed.error)
        return
      }
      const { added, alreadyThere } = await importBackup(parsed.backup)
      const repeated = alreadyThere > 0 ? `; ${plural(alreadyThere, 'já estava aqui', 'já estavam aqui')}` : ''
      const skipped =
        parsed.skipped > 0
          ? ` ${plural(parsed.skipped, 'entrada ilegível foi ignorada', 'entradas ilegíveis foram ignoradas')}.`
          : ''
      setBackupStatus(
        `Importado: ${plural(added, 'tentativa nova', 'tentativas novas')}${repeated}.${skipped} Os ajustes passaram a ser os do arquivo.`,
      )
    } catch {
      setBackupStatus('Não deu para importar: o navegador não deixou gravar no aparelho.')
    }
  }

  const eraseAll = async () => {
    try {
      await eraseAllData()
      setBackupStatus('Tudo apagado. Os ajustes voltaram aos de fábrica.')
    } catch {
      setBackupStatus('Não deu para apagar: o navegador não deixou mexer nos dados.')
    }
    setConfirmErase(false)
  }

  const testSound = () => {
    if (playback.playing) {
      playback.stop()
      return
    }
    const chords = TEST_CHORDS.map((name) => voiceChord(name, settings.tuning))
    playback.play(planSequence(chords, { bassVolume: settings.bassVolume }), settings.timbre)
  }

  // O navegador pode apagar dados de sites sob pressão de espaço, a menos que
  // tenha concedido armazenamento persistente (pedido na primeira tentativa gravada).
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    let cancelled = false
    void navigator.storage?.persisted?.().then((value) => {
      if (!cancelled) setPersisted(value)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const isPreferred = (key: Key) => settings.preferredKeys.some((preferred) => sameKey(preferred, key))
  const togglePreferred = (key: Key) => {
    // Mantém a ordem cromática e nunca deixa a lista vazia.
    const next = ALL_KEYS.filter((candidate) => (sameKey(candidate, key) ? !isPreferred(key) : isPreferred(candidate)))
    if (next.length > 0) updateSettings({ preferredKeys: next })
  }

  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Ajustes</h1>
      </header>

      <div className="grid">
        <section className="card settings" aria-labelledby="settings-look">
          <h2 className="section-title" id="settings-look">
            Aparência
          </h2>
          <div className="setting setting--stack">
            <span className="setting__label" id="theme-label">
              Tema
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="theme-label">
              {THEMES.map((option) => (
                <label key={option.value} className="segmented__option">
                  <input
                    type="radio"
                    name="theme"
                    value={option.value}
                    checked={theme === option.value}
                    onChange={() => setTheme(option.value)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className="card settings" aria-labelledby="settings-training">
          <h2 className="section-title" id="settings-training">
            Treino
          </h2>
          <div className="setting setting--stack">
            <span className="setting__label" id="keys-label">
              Tons preferidos
            </span>
            <span className="muted small">
              Os treinos sorteiam o tom entre estes. Os menores entram no nível 4 dos treinos de grau e em todos os níveis de “Qual é o tom?”.
            </span>
            {(['major', 'minor'] as const).map((mode) => (
              <div key={mode} className="chips" style={{ '--chips-cols': 6 } as CSSProperties} role="group" aria-labelledby="keys-label">
                {ALL_KEYS.filter((key) => key.mode === mode).map((key) => (
                  <button
                    key={keyName(key)}
                    type="button"
                    className="chip"
                    aria-pressed={isPreferred(key)}
                    aria-label={keyNamePt(key)}
                    onClick={() => togglePreferred(key)}
                  >
                    {keyName(key)}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="setting setting--stack">
            <span className="setting__label" id="advance-label">
              Acerto para subir de nível
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="advance-label">
              {[0.7, 0.8, 0.9].map((value) => (
                <label key={value} className="segmented__option">
                  <input
                    type="radio"
                    name="advance"
                    checked={settings.advanceAccuracy === value}
                    onChange={() => updateSettings({ advanceAccuracy: value })}
                  />
                  <span>{Math.round(value * 100)}%</span>
                </label>
              ))}
            </div>
            <span className="muted small">
              O app sugere o nível seguinte quando você chega a esse acerto nas últimas 30 respostas do nível, em 3 dias
              diferentes.
            </span>
          </div>
          <div className="setting setting--stack">
            <label className="setting__label" htmlFor="bass-volume">
              Volume do baixo: {Math.round(settings.bassVolume * 100)}%
            </label>
            <input
              id="bass-volume"
              className="range"
              type="range"
              min="0"
              max="100"
              step="5"
              value={Math.round(settings.bassVolume * 100)}
              onChange={(event) => updateSettings({ bassVolume: Number(event.target.value) / 100 })}
            />
            <span className="muted small">O baixo dá a fundamental de cada acorde no treino de graus.</span>
          </div>
          <div className="setting setting--stack">
            <span className="setting__label" id="timbre-label">
              Timbre do cavaquinho
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby="timbre-label">
              {TIMBRES.map((option) => (
                <label key={option.value} className="segmented__option">
                  <input
                    type="radio"
                    name="timbre"
                    value={option.value}
                    checked={settings.timbre === option.value}
                    onChange={() => updateSettings({ timbre: option.value })}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            <span className="muted small">No brilhante a nota soa mais tempo; no seco ela morre logo, como batida abafada.</span>
          </div>
          <div className="setting setting--stack">
            <button type="button" className="btn btn--block" onClick={testSound}>
              {playback.playing ? <StopIcon /> : <PlayIcon />}
              {playback.playing ? 'Parar' : 'Testar o som'}
            </button>
            <span className="muted small">Toca Sol, Dó, Ré com sétima e Sol, com o volume e o timbre escolhidos.</span>
          </div>
        </section>

        <section className="card settings" aria-labelledby="settings-backup">
          <h2 className="section-title" id="settings-backup">
            Backup
          </h2>
          <div className="setting setting--stack">
            <span className="muted small">
              Tentativas e ajustes ficam só neste aparelho. O backup é um arquivo que você guarda onde quiser e pode
              importar de volta, aqui ou em outro aparelho.
            </span>
            <div className="btn-row">
              <button type="button" className="btn" onClick={exportFile}>
                Exportar
              </button>
              <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
                Importar
              </button>
            </div>
            {/* Sem filtro de tipo: em alguns celulares um .json que veio por mensagem ou pela nuvem não é reconhecido como JSON e ficaria desabilitado na lista. */}
            <input
              ref={fileInput}
              type="file"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void importFile(file)
              }}
            />
            {backupStatus && (
              <p className="notice" role="status">
                {backupStatus}
              </p>
            )}
          </div>
          <div className="setting setting--stack">
            {confirmErase ? (
              <>
                <span className="setting__label">
                  {attemptCount === 0
                    ? 'Voltar os ajustes de fábrica?'
                    : `Apagar ${attemptCount === 1 ? 'a única tentativa' : `as ${attemptCount} tentativas`} e voltar os ajustes de fábrica?`}
                </span>
                <span className="muted small">Não tem como desfazer. Para guardar o que há, exporte antes.</span>
                <div className="btn-row">
                  <button type="button" className="btn" onClick={() => setConfirmErase(false)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn btn--danger" onClick={() => void eraseAll()}>
                    Apagar tudo
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="btn btn--block" onClick={() => setConfirmErase(true)}>
                Limpar tudo
              </button>
            )}
          </div>
        </section>

        <section className="card settings" aria-labelledby="settings-app">
          <h2 className="section-title" id="settings-app">
            Aplicativo
          </h2>
          <div className="setting">
            <span className="setting__label">Uso offline</span>
            <span className="setting__value">
              <span className={`status-dot${pwa.offline === 'ready' ? ' status-dot--ok' : ''}`} />
              {OFFLINE_TEXT[pwa.offline]}
            </span>
          </div>
          {pwa.standalone ? (
            <div className="setting">
              <span className="setting__label">Instalação</span>
              <span className="setting__value">Instalado</span>
            </div>
          ) : pwa.canInstall ? (
            <div className="setting">
              <span className="setting__label">Instalação</span>
              <button type="button" className="btn btn--primary" onClick={() => void pwa.install()}>
                Instalar app
              </button>
            </div>
          ) : (
            <div className="setting setting--stack">
              <span className="setting__label">Instalação</span>
              <span className="muted small">No menu do navegador, toque em “Instalar app”.</span>
            </div>
          )}
          <div className="setting">
            <span className="setting__label">Proteção dos dados</span>
            <span className="setting__value">
              <span className={`status-dot${persisted ? ' status-dot--ok' : ''}`} />
              {persisted === null ? 'Verificando…' : persisted ? 'Ativa' : 'Não concedida'}
            </span>
          </div>
          <div className="setting">
            <span className="setting__label">Versão</span>
            <span className="setting__value">{__APP_VERSION__} · marco M2</span>
          </div>
        </section>
      </div>

      <p className="muted small">
        Sem login, sem analytics e sem coleta de dados: tentativas e ajustes ficam só neste aparelho. O nível de cada
        treino é escolhido na abertura dele. Afinação e exibição em graus ou nomes entram nos próximos marcos.
      </p>
    </div>
  )
}
