# De Ouvido

App de treino de ouvido para cavaquinho: achar o tom e conduzir o resto pelo campo harmônico. PWA instalável, sem backend, com tudo guardado no aparelho. A especificação completa está em [SPEC.md](SPEC.md).

**Estado:** marco M4. Funcionam o Campo harmônico relâmpago (M-A), o Treino de graus (M-B), “Qual é o tom?” (M-C), com som sintetizado ou com música real, e “Tirar o trecho” (M-D), com as partes de músicas da biblioteca; a biblioteca de músicas, tocadas pelo player do YouTube, com importação e exportação de pacotes; a leitura de cifra colada, que vira gabarito em graus; o Treino do dia, de 10 minutos; o painel de evolução; o sorteio que repete mais o que foi mais errado; e o backup em arquivo.

**No ar:** https://italo-imsoftware.github.io/deouvido/

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências |
| `npm run dev` | Servidor de desenvolvimento em `http://localhost:5173` (sem service worker) |
| `npm test` | Testes do motor de teoria (tabelas 5.3 e 5.4 da spec), dos treinos, do áudio, das estatísticas, da biblioteca, dos pacotes, do banco (com a atualização de versão) e do backup |
| `npm run build` | Confere os tipos e gera o site estático em `dist/` |
| `npm run preview` | Serve o `dist/` em `http://localhost:4173`, com service worker |
| `npm run lint` | Oxlint |
| `npm run icons` | Regera os ícones PNG em `public/icons/` |

Requer Node 20.19 ou mais novo.

## Estrutura

```
index.html               entrada; aplica o tema antes da primeira pintura
vite.config.ts           Vite, React, PWA (manifest e service worker) e Vitest
public/
  favicon.svg            ícone em SVG
  icons/                 ícones PNG do PWA (gerados por scripts/make-icons.mjs)
  songs/                 pacotes de músicas que vêm com o app, listados em index.json
scripts/make-icons.mjs   gera os PNG sem dependências
src/
  main.tsx               monta o app
  theory/                motor de teoria: puro, sem UI, coberto por testes
    pitch.ts               classes de altura e grafia de notas
    key.ts                 tons, armadura, relativo, homônimo, classificação de erro
    chord.ts               leitura de cifra e família do acorde
    degree.ts              graus: leitura, escrita e forma canônica
    field.ts               campo harmônico, grau ↔ acorde, funções, dominantes secundários
    levels.ts              vocabulário N1–N4 e nível de uma música
    keyFinder.ts           em que tom está uma lista de acordes
    fretboard.ts           gerador de posições no cavaquinho
    positionOverrides.ts   posições escolhidas à mão (têm prioridade)
  training/              lógica dos treinos: pura, sem UI, coberta por testes
    cliches.ts             lista de clichês por nível
    sequences.ts           sequências de quatro acordes (clichês + gramática funcional)
    flash.ts               perguntas do M-A
    degreesExercise.ts     montagem e correção do M-B (graus, função, clichês)
    keyExercise.ts         M-C: cadência sintetizada, correção e tipo de erro
    songKey.ts             música real: quais músicas entram, em que ordem, e a terceira parte do Treino do dia
    songSequence.ts        M-D: paleta, correção casa a casa e por alinhamento, tentativas
    sequenceAnswer.ts      a fileira de casas que o usuário vai preenchendo
    firstTry.ts            “tirar primeiro, conferir depois”: compara com a cifra; rascunho
    feedback.ts            texto de feedback e tipo de erro
    weights.ts             pesos do sorteio: o que foi mais errado aparece mais
    daily.ts               roteiro do Treino do dia
  songs/                 músicas reais
    link.ts                link colado → videoId
    song.ts                estado da música, trecho do treino, disponibilidade no player
    chordText.ts           cifra colada → acordes por parte → graus (descarta a letra)
    useChordSheet.ts       o campo de cifra, como hook do React
    pack.ts                formato de pacote: leitura (só os campos do modelo) e exportação
    appPacks.ts            pacotes que vêm com o app
    youtube.ts             carregamento da IFrame Player API e leitura dos erros
    usePlayer.ts           o player de uma gravação, como hook do React
    usePlayerWindow.ts     tocar, parar ou repetir só um pedaço da gravação
  stats/                 estatísticas, todas derivadas do registro de tentativas
    stats.ts               acerto por grau, tom, treino e nível; pares trocados; tempos; semanas; sequência de dias
    advance.ts             regra para sugerir o nível seguinte
  audio/                 motor de áudio (Web Audio API, sem biblioteca)
    pluck.ts               timbre de corda pinçada, calculado por nota
    plan.ts                sequência de acordes → notas com tempo (baixo + batida)
    engine.ts              agenda as notas no relógio do áudio
  data/                  dados no aparelho (IndexedDB)
    types.ts               modelo: tentativa, música, ajustes
    db.ts                  banco e operações; validação dos ajustes
    store.ts               estado em memória usado pelas telas; exportar, importar e limpar
    backup.ts              formato do arquivo de backup e a leitura dele
    sessions.ts            resumo de sessões a partir das tentativas
  app/                   casca: navegação, tema, estado do PWA, ícones
  screens/               Início, Treinar, Músicas, Evolução, Ajustes e os exercícios
  components/            peças reutilizadas pelas telas
    charts/                gráfico por semana e lista de medidores do painel
  styles/                tokens de design e CSS
```

## Posições dos acordes

As digitações usadas no app ficam em [src/theory/positionOverrides.ts](src/theory/positionOverrides.ts), no formato `Am: '2212'` (casas da 4ª para a 1ª corda). Para trocar uma digitação, edite a linha. Acordes fora da lista usam o gerador, que prefere posições baixas com as quatro cordas soando.

## Clichês

As sequências prontas do Treino de graus ficam em [src/training/cliches.ts](src/training/cliches.ts), uma linha por clichê. Para acrescentar um, inclua a linha no nível em que todos os acordes dele já existem.

## Músicas

Cada música guarda o link (só o `videoId`), título, artista e o gabarito: tom da gravação, trecho do treino e, quando houver, seções com graus. **Letra nunca é guardada**: um campo de letra num arquivo de fora é descartado na leitura.

O som vem do player incorporado do YouTube, que fica sempre visível. O app só manda tocar, pausar e mudar de ponto, e lê o tempo e o estado; não baixa nem analisa o áudio. Se o dono do vídeo não deixa tocar fora do YouTube, a música aparece como “Indisponível no player”, com a opção de trocar o link por outra versão. Essa marca vale por 30 dias e depois o app tenta de novo.

### Partes e acordes

Cada parte da música (“Refrão”, “Parte A”) guarda os acordes como graus e, se marcados, o começo e o fim em segundos. Há três jeitos de uma parte entrar:

- **Tirar de ouvido:** o usuário marca o tom e os acordes, depois cola a cifra. O app compara, grava as respostas e guarda a versão da cifra. Sem cifra, guarda a do usuário, e nada conta como resposta.
- **Colar a cifra direto**, na página da música. Os acordes ficam escondidos.
- **Pacote**, com o campo `sections`.

A cifra pode ser colada com letra, tablatura e várias partes: só os nomes dos acordes são lidos, e o texto não é guardado em lugar nenhum. O tom da cifra é sugerido pelos acordes e confirmado pelo usuário. Se ela estiver em outro tom, vale o da gravação; os graus são os mesmos. Acorde repetido em seguida conta uma vez, e extensões e baixo invertido são ignorados.

Mudar o gabarito, o tom ou o link volta a música para “Não conferida”.

### Pacotes

Um pacote é um JSON com várias músicas:

```json
{
  "pack": "pacote-01",
  "songs": [{
    "id": "exemplo",
    "title": "Título",
    "artist": "Artista",
    "videoId": "XXXXXXXXXXX",
    "key": { "tonic": 2, "mode": "major" },
    "excerpt": { "start": 45 },
    "verified": false,
    "source": "cifra",
    "sections": [{ "id": "refrao", "name": "Refrão", "chords": [{ "degree": "I" }, { "degree": "V7" }] }]
  }]
}
```

`tonic` vai de 0 (Dó) a 11 (Si). Só `title` e `videoId` são obrigatórios; `videoId` também aceita o link. O tom tem de ser o da gravação, que pode ser diferente do da cifra. Importar não mexe na música que já está na biblioteca com o mesmo `id`.

Para um pacote vir junto com o app, ponha o arquivo em `public/songs/` e uma linha em `public/songs/index.json`: `{ "file": "pacote-01.json", "title": "Nome na tela", "songs": 8 }`. Os testes conferem os dois.

## Dados

Tentativas, músicas e ajustes ficam só no aparelho, em IndexedDB. O registro de tentativas é só de inclusão: cada resposta é gravada na hora e nunca é alterada. Cada endereço (origem) tem o seu próprio banco, então trocar de endereço começa um histórico novo.

Todas as estatísticas do painel são calculadas na hora a partir das tentativas; nenhuma é gravada.

### Backup

Em Ajustes → Backup:

- **Exportar** baixa `de-ouvido-backup-AAAA-MM-DD.json`, com todas as tentativas, as músicas e os ajustes.
- **Importar** lê um arquivo desses. As tentativas se somam às que já existem (as repetidas são ignoradas, então importar duas vezes não duplica); a música que já existe passa a ser a do arquivo; e os ajustes também. Backups do M2, sem músicas, continuam entrando. Entradas ilegíveis são puladas e contadas; ajuste inválido volta ao valor de fábrica.
- **Limpar tudo** apaga as tentativas e as músicas e volta os ajustes de fábrica, depois de uma confirmação. É a única operação que remove tentativas.

O formato do arquivo está em [src/data/backup.ts](src/data/backup.ts).

## Regras de treino que dá para ajustar

- **Sorteio ponderado** ([src/training/weights.ts](src/training/weights.ts)): peso de um item = 1 + 3 × taxa de erro nas últimas 20 tentativas dele; item que nunca apareceu entra com peso 2. Vale para tons, graus e clichês.
- **Avanço de nível** ([src/stats/advance.ts](src/stats/advance.ts)): o app sugere o nível seguinte com 80% de acerto nas últimas 30 respostas do nível, em 3 dias diferentes. Em “Qual é o tom?”, só contam as respostas com som sintetizado; em “Tirar o trecho”, contam também as partes mais difíceis que o nível escolhido. O acerto exigido muda em Ajustes (70, 80 ou 90%). O app só sugere; quem troca o nível é você.
- **Treino do dia** ([src/training/daily.ts](src/training/daily.ts)): 2 min de relâmpago, 4 de graus e 4 de “Qual é o tom?”. Com internet e músicas com o tom cadastrado, a terceira parte é de música real: o tom e, se a música tem partes com acordes, uma delas. Sem isso, de cadências.

## Publicação

O app fica no GitHub Pages. O workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) roda a cada push na `main`: lint, testes, build e publicação do `dist/`. O caminho base (`/deouvido/`, o nome do repositório) é detectado pelo próprio workflow.

No repositório, em Settings → Pages, a fonte (Source) precisa estar em "GitHub Actions".

Quando sai uma versão nova, o app instalado mostra o aviso "Versão nova disponível" na próxima abertura com rede.

## Testar no celular

Service worker e instalação só funcionam em HTTPS ou em `localhost`. Use o endereço publicado. Abrir `http://192.168.x.x:4173` pela rede local mostra o app, mas não instala nem funciona offline.

## Outra hospedagem

Qualquer hospedagem estática com HTTPS serve: publique o conteúdo de `dist/`. Se o app ficar em uma subpasta, gere o build com o caminho:

```bash
BASE_PATH=/deouvido/ npm run build
```

O servidor não pode enviar `Referrer-Policy: no-referrer`, porque o player do YouTube precisa do cabeçalho Referer (sem ele, erro 153).
