import { ProgressIcon } from '../app/icons.tsx'
import { EmptyState } from '../components/EmptyState.tsx'

export function ProgressScreen() {
  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Evolução</h1>
        <p className="screen__lede">O que você acerta, o que confunde e quanto tempo leva.</p>
      </header>

      <EmptyState icon={<ProgressIcon size={28} />} title="Sem tentativas registradas">
        O painel chega no marco M2 e é montado a partir das tentativas que os exercícios gravarem.
      </EmptyState>
    </div>
  )
}
