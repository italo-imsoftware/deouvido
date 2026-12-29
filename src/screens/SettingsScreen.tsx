import { useEffect, useState, type CSSProperties } from 'react'
import { PlayIcon, StopIcon } from '../app/icons.tsx'
import type { OfflineStatus, PwaState } from '../app/pwa.ts'
import { useTheme, type ThemeChoice } from '../app/theme.ts'
import { planSequence, voiceChord } from '../audio/plan.ts'
import type { TimbreId } from '../audio/pluck.ts'
import { usePlayback } from '../audio/usePlayback.ts'
import { updateSettings, useSettings } from '../data/store.ts'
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

interface SettingsScreenProps {
  pwa: PwaState
}

export function SettingsScreen({ pwa }: SettingsScreenProps) {
  const [theme, setTheme] = useTheme()
  const settings = useSettings()
  const playback = usePlayback()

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
              Os treinos sorteiam o tom entre estes. Os menores só entram no nível 4.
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
            <span className="setting__value">{__APP_VERSION__} · marco M1</span>
          </div>
        </section>
      </div>

      <p className="muted small">
        Sem login, sem analytics e sem coleta de dados: tentativas e ajustes ficam só neste aparelho. O nível de cada
        treino é escolhido na abertura dele. Afinação, exibição em graus ou nomes e backup entram nos próximos marcos.
      </p>
    </div>
  )
}
