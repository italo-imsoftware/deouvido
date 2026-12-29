import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/app.css'
import './styles/exercise.css'
import './styles/charts.css'
import './styles/songs.css'
import App from './app/App.tsx'
import { initTheme } from './app/theme.ts'
import { loadStoredData } from './data/store.ts'

initTheme()
// Tentativas, músicas e ajustes gravados no aparelho. A tela não espera por eles para aparecer.
void loadStoredData()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
