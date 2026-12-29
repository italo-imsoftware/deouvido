import { SongsIcon } from '../app/icons.tsx'
import { EmptyState } from '../components/EmptyState.tsx'

export function SongsScreen() {
  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Músicas</h1>
        <p className="screen__lede">Sua biblioteca para treinar com gravações reais.</p>
      </header>

      <EmptyState icon={<SongsIcon size={28} />} title="Nenhuma música ainda">
        No marco M3 você cola um link do YouTube Music e a música entra aqui, pronta para tocar dentro do app.
      </EmptyState>
    </div>
  )
}
