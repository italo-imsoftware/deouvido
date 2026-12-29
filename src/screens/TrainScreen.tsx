/** Os cinco módulos de treino (SPEC, seção 7). No M0 a tela só os apresenta. */
const MODULES = [
  {
    code: 'M-A',
    title: 'Campo harmônico relâmpago',
    text: 'Rodadas de 60 segundos, sem áudio. Achado o tom, a mão já sabe os acordes.',
    pillars: ['Pensar em graus'],
    milestone: 'M1',
  },
  {
    code: 'M-B',
    title: 'Treino de graus',
    text: 'O app toca quatro acordes com baixo e você marca o grau de cada um.',
    pillars: ['Pensar em graus', 'Ouvir o baixo', 'Sentir a função', 'Clichês'],
    milestone: 'M1',
  },
  {
    code: 'M-C',
    title: 'Qual é o tom?',
    text: 'Ouça um trecho, procure a casa no instrumento e responda: tônica, maior ou menor.',
    pillars: ['Achar a casa'],
    milestone: 'M3',
  },
  {
    code: 'M-D',
    title: 'Tirar o trecho',
    text: 'Uma seção de música real como fileira de casas vazias. Preencha com os graus.',
    pillars: ['Pensar em graus', 'Ouvir o baixo', 'Sentir a função', 'Clichês'],
    milestone: 'M4',
  },
  {
    code: 'M-E',
    title: 'Próximo acorde',
    text: 'A música pausa antes de cada troca e pergunta: qual vem agora?',
    pillars: ['Sentir a função', 'Clichês'],
    milestone: 'M5',
  },
]

export function TrainScreen() {
  return (
    <div className="screen">
      <header className="screen__head">
        <h1 className="screen__title">Treinar</h1>
        <p className="screen__lede">Cinco exercícios curtos, para fazer com o cavaquinho na mão.</p>
      </header>

      <div className="grid">
        {MODULES.map((module) => (
          <article key={module.code} className="card module">
            <div className="card__head">
              <span className="module__code">{module.code}</span>
              <span className="tag tag--outline">Chega no {module.milestone}</span>
            </div>
            <h2 className="card__title">{module.title}</h2>
            <p className="card__text">{module.text}</p>
            <div className="tags">
              {module.pillars.map((pillar) => (
                <span key={pillar} className="tag">
                  {pillar}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
