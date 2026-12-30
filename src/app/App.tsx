import { useEffect, type ReactNode } from 'react'
import { DailyScreen } from '../screens/DailyScreen.tsx'
import { DegreesScreen } from '../screens/DegreesScreen.tsx'
import { FlashScreen } from '../screens/FlashScreen.tsx'
import { HomeScreen } from '../screens/HomeScreen.tsx'
import { KeyScreen } from '../screens/KeyScreen.tsx'
import { NewPartScreen } from '../screens/NewPartScreen.tsx'
import { ProgressScreen } from '../screens/ProgressScreen.tsx'
import { SequenceScreen } from '../screens/SequenceScreen.tsx'
import { SettingsScreen } from '../screens/SettingsScreen.tsx'
import { SongScreen } from '../screens/SongScreen.tsx'
import { SongsScreen } from '../screens/SongsScreen.tsx'
import { TrainScreen } from '../screens/TrainScreen.tsx'
import { useStorageStatus } from '../data/store.ts'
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
  const storage = useStorageStatus()
  const label = ROUTES.find((item) => item.id === route.id)!.label
  // Exercício aberto: tela inteira, sem a barra de abas.
  const immersive = route.exercise !== null

  useEffect(() => {
    document.title = route.id === 'inicio' ? 'De Ouvido' : `${label} · De Ouvido`
    window.scrollTo(0, 0)
  }, [route.id, route.exercise, route.songId, route.sectionId, label])

  return (
    <div className={`app${immersive ? ' app--immersive' : ''}`}>
      <nav className="nav" aria-label="Seções do app">
        {ROUTES.map((item) => (
          <a
            key={item.id}
            className="nav__link"
            href={routeHref(item.id)}
            aria-current={item.id === route.id ? 'page' : undefined}
          >
            <span className="nav__icon">{NAV_ICONS[item.id]}</span>
            {item.label}
          </a>
        ))}
      </nav>

      <main className="app__main">
        {storage === 'blocked' && (
          <p className="notice app__alert" role="status">
            Para terminar de abrir, feche as outras abas ou janelas do De Ouvido. Uma delas está numa versão anterior do
            app e segura os dados.
          </p>
        )}
        {storage === 'stale' && (
          <div className="notice app__alert stack" role="alert">
            <span>O app foi atualizado em outra aba. Recarregue esta para continuar; até lá, nada do que for feito aqui fica salvo.</span>
            <div className="notice__actions">
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                Recarregar
              </button>
            </div>
          </div>
        )}
        {route.id === 'inicio' && <HomeScreen />}
        {route.id === 'treinar' && route.exercise === null && <TrainScreen />}
        {route.exercise === 'relampago' && <FlashScreen />}
        {route.exercise === 'graus' && <DegreesScreen />}
        {route.exercise === 'tom' && <KeyScreen songId={route.songId} />}
        {route.exercise === 'trecho' && <SequenceScreen songId={route.songId} sectionId={route.sectionId} />}
        {route.exercise === 'tirar' && <NewPartScreen key={route.songId} songId={route.songId} />}
        {route.exercise === 'dia' && <DailyScreen />}
        {route.id === 'musicas' && route.songId === null && <SongsScreen />}
        {route.id === 'musicas' && route.songId !== null && <SongScreen key={route.songId} songId={route.songId} />}
        {route.id === 'evolucao' && <ProgressScreen />}
        {route.id === 'ajustes' && <SettingsScreen pwa={pwa} />}
      </main>

      {/* No meio de um exercício o aviso esperaria por cima dos botões; aparece ao sair. */}
      {pwa.needRefresh && !immersive && (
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
