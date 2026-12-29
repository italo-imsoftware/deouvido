import type { OfflineStatus, PwaState } from '../app/pwa.ts'
import { useTheme, type ThemeChoice } from '../app/theme.ts'

const THEMES: Array<{ value: ThemeChoice; label: string }> = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
]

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
            <span className="setting__label">Versão</span>
            <span className="setting__value">{__APP_VERSION__} · marco M0</span>
          </div>
        </section>
      </div>

      <p className="muted small">
        Sem login, sem analytics e sem coleta de dados. Os outros ajustes (níveis, tons preferidos, afinação, volume do
        baixo, backup) entram junto com os módulos que dependem deles.
      </p>
    </div>
  )
}
