import { useEffect, type ReactNode } from 'react'
import { HomeScreen } from '../screens/HomeScreen.tsx'
import { ProgressScreen } from '../screens/ProgressScreen.tsx'
import { SettingsScreen } from '../screens/SettingsScreen.tsx'
import { SongsScreen } from '../screens/SongsScreen.tsx'
import { TrainScreen } from '../screens/TrainScreen.tsx'
import { HomeIcon, ProgressIcon, SettingsIcon, SongsIcon, TrainIcon } from './icons.tsx'
import { usePwa } from './pwa.ts'
import { ROUTES, routeHref, useRoute, type RouteId } from './routes.ts'

const NAV_ICONS: Record<RouteId, ReactNode> = {
  inicio: <HomeIcon />,
  treinar: <TrainIcon />,
  musicas: <SongsIcon />,
  evolucao: <ProgressIcon />,
  ajustes: <SettingsIcon />,
}

export default function App() {
  const route = useRoute()
  const pwa = usePwa()
  const label = ROUTES.find((item) => item.id === route)!.label

  useEffect(() => {
    document.title = route === 'inicio' ? 'De Ouvido' : `${label} · De Ouvido`
    window.scrollTo(0, 0)
  }, [route, label])

  return (
    <div className="app">
      <nav className="nav" aria-label="Seções do app">
        {ROUTES.map((item) => (
          <a
            key={item.id}
            className="nav__link"
            href={routeHref(item.id)}
            aria-current={item.id === route ? 'page' : undefined}
          >
            <span className="nav__icon">{NAV_ICONS[item.id]}</span>
            {item.label}
          </a>
        ))}
      </nav>

      <main className="app__main">
        {route === 'inicio' && <HomeScreen />}
        {route === 'treinar' && <TrainScreen />}
        {route === 'musicas' && <SongsScreen />}
        {route === 'evolucao' && <ProgressScreen />}
        {route === 'ajustes' && <SettingsScreen pwa={pwa} />}
      </main>

      {pwa.needRefresh && (
        <div className="update" role="status">
          <span>Versão nova disponível</span>
          <button type="button" className="btn" onClick={pwa.update}>
            Atualizar
          </button>
        </div>
      )}
    </div>
  )
}
