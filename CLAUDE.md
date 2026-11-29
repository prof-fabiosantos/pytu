# CLAUDE.md — PYTU

Piloto de comunicação ambiental para Manaus (https://pytu.ia.br): mapa de sensores PurpleAir, estação FioAres/MonitorAr, detecções de fogo do INPE, PM2,5 regional do CAMS, Foto do dia (Sentinel-3) e conversa com o Agente Amazônia. O README.md é a referência completa para usuários; este arquivo reúne o que é preciso para trabalhar no código e operar a produção.

## Comandos

- `npm test`: roda `node --test tests/*.test.mjs`. É também o `buildCommand` da Vercel: **teste quebrado bloqueia o deploy**. Os testes não precisam de chaves.
- `npm start`: servidor local em http://127.0.0.1:8766 (prepara `data/` antes). Usa `.env` via `--env-file-if-exists` (Node ≥22, recomendado 24).
- `npm run init:cloud`: cria os documentos de controle numa nova implantação. Não precisa rodar na produção existente.
- No PowerShell, se `npm.ps1` for bloqueado, use `npm.cmd`.

## Arquitetura

- **Sem framework e sem build.** ES modules puros na raiz; a única dependência é `@vercel/blob`. O frontend estático fica em `dist/` (HTML/JS/CSS + Leaflet em `dist/vendor/`).
- **Dois pontos de entrada com as mesmas rotas:**
  - `api/index.mjs`: função serverless da Vercel. `vercel.json` reescreve `/api/:route` para `/api/index?route=:route`.
  - `server.mjs`: servidor local, ligado só a `127.0.0.1`, com dados em `data/` (fora do Git), coletas por `setInterval` e uma única instância por diretório.
  - Ao mudar uma rota, **atualize os dois**.
- **Persistência na nuvem:** `cloud.mjs` + `document-store.mjs` (documentos JSON com escrita condicional por ETag, que lança `DocumentConflict`) e `media-store.mjs` (imagens). O backend é Vercel Blob privado, ou Supabase com `PYTU_STORAGE=supabase` (`supabase/schema.sql`).
- **Coleta no acesso:** na Vercel não há processo contínuo. A coleta acontece no primeiro acesso depois do intervalo, com uma "reserva" (lease) gravada por ETag antes de consultar as fontes, mais um cron diário. `read-cache.mjs` agrega leituras simultâneas e guarda cache de 5 min por instância.
- **Módulos:** `sources.mjs` (CAMS/Open-Meteo e INPE), `purpleair.mjs`, `classification.mjs` (faixas Jev/TypeSafe conferidas por regra numérica), `monitorar*.mjs`, `history*.mjs` (arquivo diário e CSV), `chat-llm.mjs` (Groq) + `agent-instructions.mjs`, `foto-do-dia.mjs`, `locations.mjs`.

## Princípios do projeto (não violar)

- **Nunca inventar dados.** Sem dados de exemplo, valores sintéticos, interpolação de lacunas ou preenchimento retroativo. Falha de fonte ou armazenamento aparece como erro, nunca como "zero" ou "vazio".
- **IA nunca é fonte de número.** O Gemini (Foto do dia) responde só categorias fechadas, validadas no servidor. As faixas do Jev são conferidas por regra numérica. O agente responde apenas com as EVIDÊNCIAS que o servidor lhe passa.
- **Linguagem cautelosa:** a imagem de satélite não mede o ar respirado; detecções do INPE não são incêndios únicos; as faixas não são IQAr oficial; nada de atribuir causa ou origem da fumaça.
- **Segredos só no servidor:** `CDSE_*`, `MONITORAR_ENDPOINT`, `SUPABASE_SECRET_KEY`, `CRON_SECRET` e chaves de IA nunca vão para `dist/`, logs ou documentação. Os logs usam o prefixo `PYTU:` e não imprimem mensagens de erro com dados.
- Textos de interface, comentários e mensagens de commit em **português**.

## Estilo de código

- Compacto: funções curtas e densas, muitas vezes numa linha só; 1 espaço de indentação nos módulos da raiz. Siga o estilo do arquivo que estiver editando.
- Funções puras exportadas para teste (por exemplo, `collectionDue`, `fotoView`, `validateClassification`). Efeitos colaterais ficam injetados (`createFotoCollector({read,write,request,now,env})`).
- Os testes usam respostas reais arquivadas em `tests/fixtures/`. Os arquivos de teste nunca alimentam a produção.

## Fluxo de git

- Cada mudança vai num branch `feat/…` ou `fix/…` com PR para `main`. O merge é feito pelo autor no GitHub, e a Vercel publica a partir de `main`.
- Mensagem de commit: uma linha descritiva em português (por exemplo, "Mapa começa no zoom 12, centrado na área urbana de Manaus").

## Foto do dia (Sentinel-3): operação

Código em `foto-do-dia.mjs`. Na nuvem, ela é conectada em `cloud.mjs` (`cloudFoto`, `cloudFotoView`).

### Quando atualiza

| Gatilho | Regra | Onde |
| --- | --- | --- |
| Crons Vercel | `30 17 * * *` e `30 19 * * *` = **13h30 e 15h30 em Manaus** → `GET /api/foto-collect` com `Authorization: Bearer $CRON_SECRET`. Com `force`, só exige 10 min desde a última verificação. | `vercel.json` |
| Acesso ao site | `GET /api/foto-do-dia` coleta se passaram **≥3 h desde `lastCheck`** e já é **≥12h em Manaus**. Espera no máximo ~55 s; se passar disso, responde com a última foto salva. | `collectionDue`, `CHECK_INTERVAL`, `ON_ACCESS_BUDGET` |
| Local | Ao iniciar e a cada hora (mesmas regras); força com `POST /api/foto-collect`. | `server.mjs` |

- A janela de busca vai de **11:00 UTC do dia até agora** (`collectionWindow`). A imagem só é trocada se a passagem mais nova terminar depois da atual (`isNewPass`, que compara `pass.end`). Sem passagem nova, nada é refeito e o Gemini não é chamado.
- Foto com mais de 36 h é marcada como `stale`.

### Passagens e latência (observado em 28–29/11/2026)

- Cada satélite (S3A, S3B) passa uma vez por manhã, mas a faixa (~1270 km) se desloca de um dia para o outro. Exemplos de duas faixas que cobriram quase todo o Amazonas:
  - 28/11: S3A às 13:32–13:35 UTC (lon −65 a −49) + S3B às 14:34–14:37 UTC (lon −80 a −64).
  - 29/11: às 12h07 em Manaus, o catálogo só tinha o S3A das 13:06–13:09 UTC (lon −58 a −42, extremo leste). A foto ficou quase toda cinza. **Isso é esperado, não é bug**: o S3B ainda não tinha sido publicado.
- O produto quase em tempo real leva **~3 h** para aparecer no catálogo da Copernicus. Uma passagem do S3B por volta das 14:30 UTC só fica disponível perto das 17:30 UTC, bem no limite do primeiro cron. Por isso existe o segundo cron às 19:30 UTC (15h30 em Manaus), que pega o S3B quando ele atrasa. Como `isNewPass` compara `pass.end`, o segundo cron só refaz a imagem (e chama o Gemini) se houver passagem nova.

### Diagnóstico

1. **Estado público:** `curl -s https://pytu.ia.br/api/foto-do-dia` e conferir `available`, `error`, `lastCheck`, `pass.start/end`, `stale` e `ageHours`.
2. **Hora real:** use o cabeçalho `Date` do servidor (`curl -sI https://pytu.ia.br`), não o relógio da máquina local. Em 29/11/2026, o relógio local estava ~48 min atrasado.
3. **Passagens disponíveis no catálogo:** usar `TOKEN_URL`, `CATALOG_URL`, `collectionWindow` e `catalogBody` exportados de `foto-do-dia.mjs`, com `CDSE_CLIENT_ID` e `CDSE_CLIENT_SECRET` do `.env`. Um script descartável (fora do repositório) que lê o `.env`, obtém o token e lista `properties.datetime`, `id` (S3A/S3B) e `bbox` de cada cena basta. Uma faixa cinza com o catálogo também sem a cena significa que ainda não foi publicada; com a cena no catálogo, é preciso investigar a coleta.
4. **Erros** aparecem em `error` com frases fixas (`ERRORS` em `foto-do-dia.mjs`): catálogo, sem passagens, processamento, credenciais, armazenamento.
5. **Forçar coleta em produção:** `curl -H "Authorization: Bearer <CRON_SECRET>" https://pytu.ia.br/api/foto-collect`. O segredo fica na Vercel e não está no `.env` local. Não adianta forçar se a cena ainda não existe no catálogo.

## Outras rotinas de produção

- Cron `0 8 * * *` → `/api/collect`: evidências (CAMS, INPE, PurpleAir, Jev) e arquivo histórico. Nas demais horas, as evidências atualizam no primeiro acesso depois de 1 h. **Sem acesso, não há coleta horária.**
- MonitorAr: no máximo uma tentativa por hora, com reserva persistente compartilhada entre o cron e os acessos.
- Chat: orçamento compartilhado de 100 perguntas por dia UTC e 6 por minuto (`reserveChat`).
- Os crons estão sujeitos à tolerância de horário do plano da Vercel.
