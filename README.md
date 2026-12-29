# De Ouvido

App de treino de ouvido para cavaquinho: achar o tom e conduzir o resto pelo campo harmônico. PWA instalável, sem backend, com tudo guardado no aparelho. A especificação completa está em [SPEC.md](SPEC.md).

**Estado:** marco M1. Funcionam o Campo harmônico relâmpago (M-A) e o Treino de graus (M-B), com som sintetizado, diagramas de acorde e registro de tentativas no aparelho.

**No ar:** https://italo-imsoftware.github.io/deouvido/

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências |
| `npm run dev` | Servidor de desenvolvimento em `http://localhost:5173` (sem service worker) |
| `npm test` | Testes do motor de teoria (tabelas 5.3 e 5.4 da spec), dos treinos, do áudio e do registro de tentativas |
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
    fretboard.ts           gerador de posições no cavaquinho
    positionOverrides.ts   posições escolhidas à mão (têm prioridade)
  training/              lógica dos treinos: pura, sem UI, coberta por testes
    cliches.ts             lista de clichês por nível
    sequences.ts           sequências de quatro acordes (clichês + gramática funcional)
    flash.ts               perguntas do M-A
    degreesExercise.ts     montagem e correção do M-B (graus, função, clichês)
    feedback.ts            texto de feedback e tipo de erro
  audio/                 motor de áudio (Web Audio API, sem biblioteca)
    pluck.ts               timbre de corda pinçada, calculado por nota
    plan.ts                sequência de acordes → notas com tempo (baixo + batida)
    engine.ts              agenda as notas no relógio do áudio
  data/                  dados no aparelho (IndexedDB)
    types.ts               modelo: tentativa, ajustes
    db.ts                  banco e operações
    store.ts               estado em memória usado pelas telas
    sessions.ts            resumo de sessões a partir das tentativas
  app/                   casca: navegação, tema, estado do PWA, ícones
  screens/               Início, Treinar, Músicas, Evolução, Ajustes e os exercícios
  components/            peças reutilizadas pelas telas
  styles/                tokens de design e CSS
```

As pastas dos próximos marcos entram quando forem necessárias: `src/stats/` no M2, `src/songs/` e `public/songs/` no M3.

## Posições dos acordes

As digitações usadas no app ficam em [src/theory/positionOverrides.ts](src/theory/positionOverrides.ts), no formato `Am: '2212'` (casas da 4ª para a 1ª corda). Para trocar uma digitação, edite a linha. Acordes fora da lista usam o gerador, que prefere posições baixas com as quatro cordas soando.

## Clichês

As sequências prontas do Treino de graus ficam em [src/training/cliches.ts](src/training/cliches.ts), uma linha por clichê. Para acrescentar um, inclua a linha no nível em que todos os acordes dele já existem.

## Dados

Tentativas e ajustes ficam só no aparelho, em IndexedDB. O registro de tentativas é só de inclusão: cada resposta é gravada na hora e nunca é alterada. Cada endereço (origem) tem o seu próprio banco, então trocar de endereço começa um histórico novo.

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

O servidor não pode enviar `Referrer-Policy: no-referrer`, porque o player do YouTube (marco M3) precisa do cabeçalho Referer.
