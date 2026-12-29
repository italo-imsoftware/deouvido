# De Ouvido — app de treino de ouvido para cavaquinho

Spec para implementação no Claude Code. Nome provisório. Versão de 28/12/2026.

**Prompt inicial sugerido para a sessão do Code:** "Leia o SPEC.md inteiro. Proponha a estrutura do projeto e implemente o marco M0. Pare ao fim de cada marco para eu validar no celular."

---

## 1. Contexto e objetivo

O usuário toca cavaquinho há anos, por hobby, em roda com a família. Tem pouco tempo para estudar (10 a 15 minutos por dia). Quer aprender a tirar músicas de ouvido por um caminho específico: **achar o tom e conduzir o resto pelo campo harmônico**.

O app existe para duas coisas:

1. **Treinar** esse caminho em sessões curtas, com som sintetizado e com músicas reais tocadas pelo YouTube.
2. **Medir a evolução**: o que ele acerta, o que confunde e quanto tempo leva.

Não é um app de teoria musical completa, nem de leitura de partitura, nem de transcrição automática.

**Condição de uso que orienta a interface:** o usuário está com o instrumento na mão. Botões grandes, nada de digitação durante o exercício, respostas com um toque.

## 2. Princípios pedagógicos

Todo exercício treina um ou mais destes pilares. Os textos de feedback devem usar este vocabulário.

| # | Pilar | O que o usuário faz |
|---|---|---|
| P1 | Achar a "casa" | Canta a nota em que a música repousa, acha no instrumento, decide maior ou menor |
| P2 | Pensar em graus | Trata acordes como I, IIm, IV, V7, VIm, e não como nomes fixos |
| P3 | Ouvir o baixo | Usa a nota mais grave para achar a fundamental do acorde |
| P4 | Sentir a função | Antes do acorde exato, decide: repouso (T), afastamento (SD) ou tensão (D) |
| P5 | Reconhecer clichês | Ouve sequências prontas (I–VIm–IIm–V7) como um bloco |

Progressão de vocabulário (níveis):

| Nível | Acordes disponíveis |
|---|---|
| N1 | I, IV, V7 |
| N2 | N1 + VIm, IIm |
| N3 | N2 + IIIm e dominantes secundários: I7, II7, III7, VI7 |
| N4 | N3 + VII7, IVm, bVII, #IVº, VIIm7(b5); tons menores: Im, IIm7(b5), bIII, IVm, V7, bVI, bVII |

Regra de avanço (ajustável em configurações): acerto ≥ 80% nas últimas 30 tentativas do nível, em pelo menos 3 dias diferentes. O usuário também pode trocar de nível à mão.

## 3. Escopo

**v1 (marcos M0 a M4):** PWA instalável, cinco módulos de treino, biblioteca de músicas com player do YouTube, painel de evolução, tudo local no aparelho.

**Logo depois (M5):** modo "próximo acorde" com pausa automática, que depende de marcar os tempos das trocas.

**Fora de escopo por enquanto:** login, backend, sincronização entre aparelhos, importar a biblioteca do YouTube Music automaticamente, responder tocando (microfone), detecção automática de tom ou acordes a partir do áudio.

## 4. Plataforma e stack

- **PWA** (web app instalável). Alvo principal: Chrome no Android, incluindo telas grandes e dobráveis. Também deve funcionar bem no desktop.
- **Sem backend.** Hospedagem estática com HTTPS.
- **Offline:** tudo que não depende do YouTube funciona sem rede.

Stack sugerida (pode trocar, desde que mantenha TypeScript, PWA e ausência de backend):

| Camada | Sugestão |
|---|---|
| Build | Vite + TypeScript |
| UI | React |
| PWA | plugin de PWA do Vite (manifest + service worker) |
| Dados locais | IndexedDB com uma camada fina (Dexie ou idb) |
| Áudio | Web Audio API, sem biblioteca |
| Testes | Vitest para o motor de teoria |
| Gráficos | SVG próprio ou biblioteca leve |

Convenções: interface em pt-BR; código e identificadores em inglês. Pergunte antes de adicionar dependência pesada.

## 5. Motor de teoria

Módulo puro, sem UI, coberto por testes. Tudo o mais depende dele.

### 5.1 Regras

- 12 classes de altura (C = 0). Grafia das notas conforme a armadura do tom (Si bemol maior usa Bb e Eb, não A# e D#).
- Cifra brasileira: `C`, `Cm`, `C7`, `C7M`, `Cm7(b5)`, `Cº`.
- **Graus sempre relativos à escala maior da tônica**, inclusive em tom menor. Em Lá menor: Am = Im, C = bIII, F = bVI, G = bVII.
- Campo maior: I, IIm, IIIm, IV, V7, VIm, VIIm7(b5).
- Campo menor (com V7 da menor harmônica): Im, IIm7(b5), bIII, IVm, V7, bVI, bVII.
- Funções: T = I, VIm, IIIm · SD = IV, IIm · D = V7, VIIm7(b5).
- Família do acorde para correção: `maj | min | dom | dim | hdim`. Extensões (7M, 6, 9, sus) são ignoradas. Baixo invertido (`C/E`) é ignorado na v1.
- No grau V, tríade maior e V7 contam como o mesmo item. No grau I, `I` e `I7` são itens diferentes.
- Dominante secundário: acorde `dom` fora do grau V. O dado guarda o grau puro (`VI7`); o rótulo analítico (`V7/II`) é derivado para exibição quando o acorde seguinte está uma quinta abaixo.

### 5.2 Funções mínimas

- `harmonicField(key)` → lista de acordes com grau, nome e função.
- `degreeToChord(key, degreeLabel)` e `chordToDegree(key, chordName)`.
- `parseChordName("F#m7(b5)/A")` → fundamental + família.
- `parseDegreeLabel("bVII")` e `formatDegree(...)`.
- `relativeKey`, `parallelKey`, `transpose`.
- `classifyKeyError(expected, answered)` → `relative | parallel | dominant | subdominant | other`.
- `songLevel(chords)` → menor nível cujo vocabulário cobre a música.

### 5.3 Fixtures de teste (conferidas por cálculo)

Campo maior:

| Tom | I | IIm | IIIm | IV | V7 | VIm | VIIm7(b5) |
|---|---|---|---|---|---|---|---|
| C | C | Dm | Em | F | G7 | Am | Bm7(b5) |
| D | D | Em | F#m | G | A7 | Bm | C#m7(b5) |
| E | E | F#m | G#m | A | B7 | C#m | D#m7(b5) |
| F | F | Gm | Am | Bb | C7 | Dm | Em7(b5) |
| G | G | Am | Bm | C | D7 | Em | F#m7(b5) |
| A | A | Bm | C#m | D | E7 | F#m | G#m7(b5) |
| Bb | Bb | Cm | Dm | Eb | F7 | Gm | Am7(b5) |
| Eb | Eb | Fm | Gm | Ab | Bb7 | Cm | Dm7(b5) |

Campo menor:

| Tom | Im | IIm7(b5) | bIII | IVm | V7 | bVI | bVII |
|---|---|---|---|---|---|---|---|
| Am | Am | Bm7(b5) | C | Dm | E7 | F | G |
| Dm | Dm | Em7(b5) | F | Gm | A7 | Bb | C |
| Em | Em | F#m7(b5) | G | Am | B7 | C | D |
| Bm | Bm | C#m7(b5) | D | Em | F#7 | G | A |

Dominantes secundários:

| Tom | VI7 → IIm | VII7 → IIIm | I7 → IV | II7 → V7 | III7 → VIm |
|---|---|---|---|---|---|
| C | A7 → Dm | B7 → Em | C7 → F | D7 → G7 | E7 → Am |
| D | B7 → Em | C#7 → F#m | D7 → G | E7 → A7 | F#7 → Bm |
| G | E7 → Am | F#7 → Bm | G7 → C | A7 → D7 | B7 → Em |
| A | F#7 → Bm | G#7 → C#m | A7 → D | B7 → E7 | C#7 → F#m |

### 5.4 Acordes no cavaquinho

Afinação assumida: **Ré–Sol–Si–Ré** (D4, G4, B4, D5; MIDI 62, 67, 71, 74). Deixar a afinação configurável.

Implementar um gerador de posições (dadas a afinação e as notas do acorde, achar digitações com as quatro cordas soando, em até 4 casas de abertura, preferindo posições baixas) mais um arquivo de sobreposições manuais, que tem prioridade.

Posições iniciais para o arquivo de sobreposições. Notação: casas da 4ª para a 1ª corda. As notas foram conferidas por cálculo; a escolha da digitação mais usual fica para o usuário ajustar.

| Acorde | Posição | Acorde | Posição | Acorde | Posição |
|---|---|---|---|---|---|
| G | 0000 | Am | 2212 | G7 | 0003 |
| C | 2012 | Em | 2002 | D7 | 0214 |
| D | 0234 | Dm | 0233 | E7 | 2100 |
| A | 2222 | Bm | 4434 | A7 | 2225 |
| E | 2102 | F#m | 4224 | C7 | 2312 |
| F | 3213 | | | B7 | 1201 |

## 6. Motor de áudio

- Web Audio API. Destravar o `AudioContext` no primeiro toque do usuário.
- Timbre de corda pinçada (Karplus-Strong pré-renderizado em `AudioBuffer`, ou osciladores com envelope curto). Não precisa ser realista; precisa ser claro.
- Cada acorde soa como **baixo + cavaquinho**: fundamental em região grave (entre E2 e E3) e o acorde na posição do cavaquinho, com as cordas defasadas em 15 a 25 ms para soar como batida.
- O baixo é parte do método (P3). Controles: volume do baixo, "só o baixo" (dica), "sem baixo" (dificuldade extra).
- Andamento padrão de 70 a 90 bpm, compasso 2/4, com opção "mais devagar".
- Agendar notas pelo relógio do `AudioContext`, não por `setTimeout`.

## 7. Módulos de treino

### M-A. Campo harmônico relâmpago (P2)

Rodadas de 60 segundos, sem áudio. Objetivo: achado o tom, a mão já saber os acordes.

- Tipos de pergunta: tom + grau → acorde ("Em Lá maior, qual é o VIm?"); tom + acorde → grau ("Em Ré, o Bm é que grau?"); a partir do N3, "Em Dó, que acorde prepara o Dm?".
- Quatro alternativas, um toque. Ao revelar, mostrar o diagrama do acorde no cavaquinho.
- Tons sorteados entre os "tons preferidos" do usuário (padrão: C, D, E, F, G, A, Am, Dm, Em, Bm), com peso maior nos que ele mais erra.
- Métricas: acertos por minuto, acerto por tom e por grau.

### M-B. Treino de graus (P2, P3, P4, P5)

Som sintetizado. O app toca uma sequência de 4 acordes em tom sorteado.

- O app anuncia o tom e toca o acorde I como referência. Opção avançada "tom oculto": o usuário acha o tom antes.
- O usuário marca o grau de cada acorde em uma paleta com o vocabulário do nível.
- Ações: ouvir de novo, mais devagar, só o baixo (conta como dica), revelar.
- Subexercício "função": responder só T, SD ou D.
- Subexercício "clichês": identificar qual sequência conhecida tocou.
- As sequências vêm de uma lista de clichês por nível mais um gerador por gramática funcional (T → SD → D → T, com atalhos), nunca de sorteio puro, para soarem como música.

Sementes de clichês:

| Nível | Sequências |
|---|---|
| N1 | I–IV–V7–I · I–V7–I–IV · I–IV–I–V7 |
| N2 | I–VIm–IIm–V7 · I–IIm–V7–I · VIm–IIm–V7–I · I–VIm–IV–V7 |
| N3 | I–VI7–IIm–V7 · I–I7–IV–V7 · I–II7–V7–I · IIIm–VI7–IIm–V7 |
| N4 | I–I7–IV–IVm · Im–IVm–V7–Im · Im–bVII–bVI–V7 |

### M-C. Qual é o tom? (P1)

- **Música real:** toca um trecho (padrão: 40 segundos a partir de `excerpt.start`). O usuário procura no instrumento e responde tônica (12 botões) + maior ou menor.
- **Sintetizado:** o app toca uma cadência em tom sorteado. Serve offline e quando não há músicas cadastradas.
- Classificar o erro: relativa (respondeu Am para C), homônima (tônica certa, modo errado), dominante ou subdominante (respondeu o V ou o IV como tom). Esses são os erros típicos e viram estatística.
- Depois da resposta: revelar, mostrar o campo harmônico do tom com os diagramas e deixar a música tocando para ele acompanhar.
- Métricas: acerto, tipo de erro, tempo até responder, número de repetições.

### M-D. Tirar o trecho (P2 a P5, música real)

O exercício central com músicas reais. **Não depende de marcação de tempo.**

- O app mostra uma seção da música (por exemplo, "Refrão") como uma fileira de casas vazias, uma por acorde.
- O usuário ouve à vontade (tocar, voltar 5 s, repetir a seção se ela tiver início e fim) e preenche cada casa com um grau da paleta.
- Ao conferir: acerto casa a casa, com feedback por função (seção 10.3).
- Alternar exibição entre graus e nomes reais no tom da gravação.
- Nível avançado: sem mostrar o número de casas; correção por alinhamento (distância de edição).

**Fluxo "tirar primeiro, conferir depois"** para música ainda sem gabarito: o usuário registra a tentativa dele (tom + sequência), depois informa a sequência correta colando os nomes dos acordes da cifra (`C Am Dm G7`), que o app converte para graus. O app compara, registra as tentativas e salva a versão corrigida como gabarito da música.

### M-E. Próximo acorde (P4, P5, música real) — marco M5

- Exige gabarito com tempos (`t` em cada acorde).
- A música toca e pausa cerca de 0,35 s antes de cada troca. O app pergunta "qual vem agora?", com 4 a 6 alternativas do nível.
- Depois da resposta, a música segue e o acorde é revelado.
- Uma sessão cobre uma seção.

### Treino do dia

Botão principal da tela inicial. Sessão guiada de 10 minutos: 2 min de M-A, 4 min de M-B, 4 min de música real (M-C e M-D na mesma música). Sem músicas cadastradas, a última parte usa M-C sintetizado.

## 8. Músicas reais e YouTube

### 8.1 O que foi verificado (dezembro de 2026)

- Não foi encontrada API oficial do YouTube Music na documentação do Google para desenvolvedores. Existe uma biblioteca não oficial (`ytmusicapi`), que **não deve ser usada**.
- Toda faixa do YouTube Music é um vídeo do YouTube. Um link `music.youtube.com/watch?v=ID` fornece o `videoId`.
- O caminho oficial para tocar é o player incorporado (IFrame Player API), controlado por JavaScript.
- Ler playlists do usuário exige a YouTube Data API, com chave de API ou OAuth. Fica para depois.

**Antes de implementar, releia a documentação oficial (seção 15).** Os detalhes abaixo podem ter mudado.

### 8.2 Regras de implementação

- Carregar `https://www.youtube.com/iframe_api` e criar `YT.Player` com `playerVars` incluindo `playsinline: 1` e `origin: location.origin`.
- Usar `playVideo`, `pauseVideo`, `seekTo`, `getCurrentTime`, `getDuration`, `getPlayerState` e os eventos `onReady`, `onStateChange`, `onError`, `onAutoplayBlocked`.
- **A página precisa ser servida por http(s)**, porque o player exige identificação pelo cabeçalho Referer (erro 153 quando falta). `localhost` em desenvolvimento, HTTPS em produção. Não usar `referrerpolicy="no-referrer"` nem configurar o host com essa política.
- O player fica **visível**, com pelo menos 200×200 px, sem nada por cima. Não separar o áudio do vídeo.
- **Não extrair, baixar nem analisar o áudio.** O iframe é de outra origem e os termos proíbem.
- No celular, a reprodução começa só a partir de um toque do usuário. Todo exercício abre com um botão "Tocar".
- Tratar erros: 100 (vídeo indisponível), 101 e 150 (incorporação desativada pelo dono), 153 (Referer). Nos três primeiros, marcar a música como "indisponível no player", oferecer link para abrir no YouTube Music e permitir trocar o `videoId` por outra versão.
- Podem aparecer anúncios. Toda lógica de tempo deve ler `getCurrentTime()` e o estado do player, nunca um relógio próprio.
- Pedir Screen Wake Lock durante os exercícios, para a tela não apagar e interromper a música.

### 8.3 Biblioteca de músicas

- Adicionar música: colar link (aceitar `music.youtube.com/watch?v=`, `youtube.com/watch?v=`, `youtu.be/`), informar título e artista.
- Estados: sem gabarito → com tom → com sequência → com tempos.
- Importar e exportar pacotes em JSON. Pacotes versionados no repositório ficam em `public/songs/`.
- **Nunca armazenar letras.** O gabarito contém só tom, nomes de seção e graus.

### 8.4 De onde vem o gabarito

O app não consegue ouvir a música, e um modelo de linguagem também não. Por isso:

| Parte do gabarito | Origem |
|---|---|
| Tom e sequência de acordes | (a) Pacote JSON preparado a partir de cifra, importado sem o usuário olhar, para o exercício ser "às cegas"; ou (b) o fluxo "tirar primeiro, conferir depois" |
| Tempos das trocas | Sempre marcados pelo usuário no modo de marcação (abaixo) |

Todo gabarito vindo de cifra entra com `verified: false`. Cifras da internet variam e podem estar em tom diferente da gravação; o tom do gabarito tem de ser o da gravação do `videoId`. O usuário confirma tocando junto e marca como verificado.

**Modo de marcação de tempos (M5):** a música toca e o usuário bate em um botão grande a cada troca de acorde. O app atribui os tempos, em ordem, aos acordes já cadastrados. Compensação de latência configurável (padrão −150 ms) e ajuste fino de ±0,1 s por marca.

## 9. Modelo de dados

```ts
type Mode = 'major' | 'minor';
interface Key { tonic: number; mode: Mode }        // tonic: 0–11, C = 0

interface Song {
  id: string;
  title: string;
  artist?: string;
  videoId: string;                                  // 11 caracteres
  key?: Key;                                        // tom da gravação
  excerpt?: { start: number; end?: number };        // trecho para "Qual é o tom?"
  sections: Section[];
  verified: boolean;
  source?: string;                                  // ex.: "cifra", "tirada por mim"
  playable: 'ok' | 'blocked' | 'unknown';
}

interface Section {
  id: string;
  name: string;                                     // "Introdução", "Parte A", "Refrão"
  key?: Key;                                        // só se a seção modula
  start?: number; end?: number;                     // segundos
  chords: ChordEvent[];
}

interface ChordEvent {
  degree: string;                                   // "I", "IIm", "V7", "VI7", "bVII", "IVm"
  t?: number;                                       // segundo em que o acorde entra (opcional)
}

interface Attempt {
  id: string;
  at: string;                                       // ISO 8601
  sessionId: string;
  module: 'flash' | 'degrees' | 'key' | 'sequence' | 'next';
  source: 'synth' | 'song';
  songId?: string; sectionId?: string;
  key: Key;
  level: 1 | 2 | 3 | 4;
  expected: string;                                 // rótulo de grau, ou tom ("D:major")
  answered: string | null;
  correct: boolean;
  errorKind?: 'relative' | 'parallel' | 'dominant' | 'subdominant' | 'same-function' | 'other';
  responseMs: number;
  replays: number;
  hints: number;
}

interface Settings {
  level: Record<Attempt['module'], 1 | 2 | 3 | 4>;
  preferredKeys: Key[];
  tuning: number[];                                 // MIDI das cordas, 4ª → 1ª
  showAs: 'degrees' | 'names';
  bassVolume: number;
  tapLatencyMs: number;
}
```

Exemplo de pacote (valores ilustrativos, substituir):

```json
{
  "pack": "pacote-01",
  "songs": [{
    "id": "exemplo",
    "title": "TÍTULO",
    "artist": "ARTISTA",
    "videoId": "XXXXXXXXXXX",
    "key": { "tonic": 2, "mode": "major" },
    "excerpt": { "start": 45 },
    "verified": false,
    "source": "cifra",
    "playable": "unknown",
    "sections": [{
      "id": "refrao",
      "name": "Refrão",
      "chords": [
        { "degree": "I" }, { "degree": "VIm" }, { "degree": "IIm" }, { "degree": "V7" }
      ]
    }]
  }]
}
```

O registro de tentativas é só de inclusão. Todas as estatísticas são derivadas dele.

## 10. Medição e evolução

### 10.1 Métricas

- Acerto por grau, por tom, por módulo e por nível (janela móvel de 30 tentativas).
- Matriz de confusão (esperado × respondido), com destaque para os três pares mais trocados.
- Tempo mediano de resposta; em M-C, tempo para achar o tom.
- Repetições e dicas usadas por tentativa.
- Minutos praticados, dias praticados e sequência de dias.
- Comparação com a semana anterior.

### 10.2 Seleção de exercícios

Amostragem ponderada: itens com mais erro recente aparecem mais. Peso sugerido: `1 + 3 × taxa de erro nas últimas 20 tentativas do item`. Item novo entra com peso 2.

### 10.3 Feedback por tipo de erro

| Esperado × respondido | Mensagem |
|---|---|
| IV × IIm | Mesma função: saiu de casa. Ouça o baixo: no IV ele está no 4º grau; no IIm, no 2º. |
| I × VIm | Mesma função: repouso. O VIm soa mais escuro e o baixo desce uma terça. |
| V7 × IV | O V7 pede a volta para casa; o IV só se afasta. Cante a tônica por cima: no V7 ela incomoda. |
| VI7 × VIm | Mesmo baixo. O VI7 é maior e empurra para o IIm. |
| Tom: relativa | Você achou a relativa. Veja onde a música termina: esse acorde costuma ser o tom. |
| Tom: dominante | Você parou no V. Se o acorde pede para continuar, ainda não é a casa. |

### 10.4 Painel

Resumo da semana, gráfico de acerto por semana, acerto por grau, pares mais confundidos, tempo para achar o tom ao longo do tempo, músicas trabalhadas.

### 10.5 Backup

Exportar e importar tudo (tentativas, músicas, configurações) em um arquivo JSON. Pedir armazenamento persistente (`navigator.storage.persist()`).

## 11. Telas

- **Início:** Treino do dia, sequência de dias, resumo da semana, atalhos.
- **Treinar:** os módulos, cada um com nível atual e última sessão.
- **Músicas:** biblioteca, adicionar, importar e exportar pacote, estado de cada música.
- **Evolução:** painel.
- **Ajustes:** níveis, tons preferidos, afinação, exibição em graus ou nomes, volume do baixo, latência do toque, backup.

## 12. Requisitos não funcionais

- Mobile-first, alvos de toque de pelo menos 48 px, uso com uma mão.
- Layout que aproveita telas largas (player e exercício lado a lado).
- Tema claro e escuro.
- Atalhos de teclado no desktop (números para graus, espaço para tocar e pausar).
- Carregamento rápido e funcionamento offline dos módulos sem YouTube.
- Sem analytics, sem coleta de dados, sem chamadas a serviços além do YouTube.

## 13. Marcos e critérios de aceite

| Marco | Entrega | Aceite |
|---|---|---|
| M0 | Projeto, PWA, motor de teoria, layout base | Testes passam com as fixtures da seção 5.3 e 5.4; app instala pelo Chrome no Android; abre offline |
| M1 | M-A e M-B, motor de áudio, diagramas de acorde, registro de tentativas | Uma sessão de cada módulo roda no celular sem rede; as tentativas ficam gravadas após fechar o app |
| M2 | Painel de evolução, amostragem ponderada, Treino do dia, backup | Painel reflete as tentativas; exportar, limpar e importar restaura tudo |
| M3 | Biblioteca, player do YouTube, M-C, importação de pacote | Colar um link do YouTube Music toca no app; vídeo bloqueado mostra aviso e alternativa; M-C registra tipo de erro |
| M4 | M-D e fluxo "tirar primeiro, conferir depois", conversão de cifra para graus | Uma música nova vai de link colado a gabarito verificado sem sair do app |
| M5 | Modo de marcação de tempos e M-E | A música pausa antes de cada troca marcada, com erro de no máximo 0,3 s |

Ao fim de cada marco: rodar os testes, conferir a lista de aceite e parar para validação no celular.

Depois de M5, em ordem sugerida: importar playlists pela YouTube Data API; responder tocando, pelo microfone; levadas de samba no sintetizador; sincronização entre aparelhos.

## 14. Decisões em aberto

1. Nome do app.
2. Afinação do cavaquinho do usuário (assumida: Ré–Sol–Si–Ré).
3. Framework de UI e hospedagem, se houver preferência diferente da sugestão.
4. Primeiro pacote de músicas (5 a 10 títulos) e o repertório predominante, que orienta os tons preferidos e os clichês.
5. Se as posições de acordes da seção 5.4 são as que o usuário usa.

## 15. Referências

- IFrame Player API: https://developers.google.com/youtube/iframe_api_reference
- Histórico de mudanças da IFrame API (erro 153, `onAutoplayBlocked`): https://developers.google.com/youtube/iframe_api_revision_history
- Parâmetros do player: https://developers.google.com/youtube/player_parameters
- Requisitos mínimos para players incorporados: https://developers.google.com/youtube/terms/required-minimum-functionality
- Políticas para desenvolvedores: https://developers.google.com/youtube/terms/developer-policies
- YouTube Data API v3 (para a fase de playlists): https://developers.google.com/youtube/v3/docs
