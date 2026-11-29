# PYTU — Inteligência ambiental para a Amazônia

Piloto de comunicação ambiental para Manaus: mapa de sensores, detecções de fogo, estimativa regional de PM2,5 e conversa em linguagem simples com o Agente Amazônia.

**Aplicação:** https://pytu.ia.br · **Autor:** Prof. Dr. Fabio Santos · **Afiliação:** EST/UEA e LSI · **Contato:** fssilva@uea.edu.br

## Instalação e execução local

### 1. Pré-requisitos

- Git para clonar o repositório.
- **Node.js 24** e npm. Esta é a versão usada na verificação da aplicação; o projeto declara Node.js >=22, mas versões antigas dessa linha podem não reconhecer a opção `--env-file-if-exists`.
- Acesso à internet para consultar fontes ambientais e serviços de IA.
- Chaves das APIs para os recursos que deseja habilitar (veja a tabela abaixo).

Confira as ferramentas no terminal:

```sh
node --version
npm --version
git --version
```

### 2. Baixar o projeto e instalar as dependências

```sh
git clone https://github.com/prof-fabiosantos/pytu.git
cd pytu
npm ci
```

Execute os próximos comandos nessa pasta, onde está o arquivo `package.json`. Não é necessário instalar Python, banco de dados ou Vercel CLI para rodar localmente.

### 3. Configurar as chaves

Crie o arquivo `.env` a partir do exemplo **apenas na primeira instalação**, para não sobrescrever sua configuração.

**Windows / PowerShell:**

```powershell
Copy-Item .env.example .env
notepad .env
```

**Linux / macOS:**

```sh
cp .env.example .env
```

Abra `.env` em um editor e preencha os valores depois de `=`. Não coloque chaves no código nem envie esse arquivo para o GitHub.

| Variável | Configuração local | Finalidade |
| --- | --- | --- |
| `GROQ_API_KEY` | Necessária para o agente | Conversa com Qwen3.8 27B pela Groq (`chat-llm.mjs`) |
| `GEMINI_API_KEY` | Necessária para a Foto do dia | Classificação das imagens com Gemini 2.5 Flash |
| `PURPLEAIR_API_KEY` | Necessária para sensores | Chave de leitura da API PurpleAir |
| `TYPESAFE_API_KEY` | Necessária para as faixas indicativas | Classificação Jev / TypeSafe, conferida por regras numéricas |
| `PORT` | `8766` no exemplo | Porta HTTP local |
| `BLOB_READ_WRITE_TOKEN` | Deixe vazio para uso local | Persistência privada na Vercel |
| `CRON_SECRET` | Deixe vazio para uso local | Autorização da coleta agendada na Vercel |
| `CDSE_CLIENT_ID` | Opcional, para a Foto do dia | Cliente OAuth do Copernicus Data Space (Sentinel Hub) |
| `CDSE_CLIENT_SECRET` | Opcional, para a Foto do dia | Segredo do cliente OAuth do Copernicus Data Space; mantenha somente no servidor |

Sem `CDSE_CLIENT_ID` e `CDSE_CLIENT_SECRET`, a Foto do dia fica "não configurada": o cartão e a camada não aparecem e o resto do site funciona igual. A classificação da foto usa a mesma `GEMINI_API_KEY`.

CAMS/Open-Meteo e os arquivos INPE utilizados pelo projeto não exigem chave nesta integração. Sem uma chave de IA ou PurpleAir, o respectivo recurso fica indisponível; o sistema não cria dados de exemplo. Chamadas às APIs podem consumir créditos ou gerar cobrança. O projeto não consulta saldo nem garante duração de créditos gratuitos.

### 4. Iniciar o PYTU

```sh
npm start
```

Aguarde o terminal mostrar o endereço do servidor. A primeira inicialização pode demorar enquanto consulta as fontes. Abra:

- **Mapa e agente:** http://127.0.0.1:8766/
- **Dashboard histórico:** http://127.0.0.1:8766/historico.html

Mantenha o terminal aberto. Para encerrar, pressione **Ctrl+C**. Após alterar as chaves no `.env`, reinicie o servidor. Se mudar `PORT`, use a nova porta no endereço.

`npm start` executa automaticamente a preparação de `data/`, preservando caches existentes. O cadastro inicial contém apenas identificadores, nomes e coordenadas públicas de 13 sensores, sem leituras ambientais antigas. As coletas usam fontes reais.

O servidor fica vinculado a `127.0.0.1`, para acesso no próprio computador. Abrir o HTML diretamente ou hospedar somente `dist/` não disponibiliza a API, o agente nem o histórico.

### 5. Conferir a instalação

```sh
npm test
```

Os testes usam recortes reais arquivados e verificações locais; não precisam das chaves de API. Na interface, confira os horários das fontes e teste uma pergunta ao agente. O histórico começa com as coletas disponíveis e pode inicialmente mostrar apenas um ponto.

Para verificar a API pelo PowerShell, com o servidor em execução:

```powershell
Invoke-RestMethod http://127.0.0.1:8766/api/evidence
```

### Comandos disponíveis

| Comando | O que faz |
| --- | --- |
| `npm ci` | Instala as versões de dependências do lockfile |
| `npm start` | Prepara os arquivos locais e inicia o servidor |
| `npm run setup` | Prepara o cadastro de sensores sem iniciar o servidor |
| `npm test` | Executa a suíte de testes |
| `npm run init:cloud` | Inicializa um Blob privado para uma nova implantação Vercel; não é necessário localmente |

### Uso e persistência

- Escolha um bairro ou clique em **Usar minha localização**. A identificação ocorre no navegador; as coordenadas não são armazenadas nem enviadas ao agente. A permissão pode ser recusada e a seleção manual continua disponível.
- Abra **Histórico** para consultar até 31 dias por vez, filtrar bairro/sensor ou município e baixar CSV por dia ou período.
- Localmente, caches e histórico ficam em `data/`; faça backup dessa pasta se quiser preservar a série. Use somente uma instância do servidor por diretório de dados.
- O histórico local e o histórico da Vercel são independentes: rodar o projeto no computador não baixa automaticamente o arquivo de produção.

### Problemas comuns

| Sintoma | O que conferir |
| --- | --- |
| `node` ou `npm` não encontrado | Instale Node.js e reabra o terminal |
| Opção `--env-file-if-exists` desconhecida | Atualize para Node.js 24 |
| PowerShell bloqueia `npm.ps1` | Use `npm.cmd ci`, `npm.cmd start` ou `npm.cmd test` |
| Porta em uso / `EADDRINUSE` | Encerre a outra instância ou altere `PORT` no `.env` |
| Agente indisponível | Confira `GEMINI_API_KEY`, acesso à API e cota do provedor |
| Sensores ou classificação indisponíveis | Confira as chaves PurpleAir/TypeSafe, cotas, horários e mensagens das fontes |
| Histórico vazio | Aguarde uma coleta válida; não há preenchimento retroativo automático |
| Localização recusada ou imprecisa | Escolha o bairro manualmente; em hospedagem, use HTTPS |

## Fontes e limites

- **PurpleAir:** 13 sensores externos no cadastro inicial; consultas posteriores com `show_only`, `location_type=0` e campos `pm2.5_10minute,humidity,last_seen`. Uma tentativa por hora. Média de dez minutos sem correção EPA, calibração local ou comparação dos canais A/B. Um ponto não representa todo um bairro. Último contato não é o horário exato da janela de medição.
- **CAMS Global / Open-Meteo:** referência regional próxima de Manaus, resolução aproximada de 45 km, produto nativo de três horas disponibilizado em série horária. A mesma série é usada para todos os bairros; não há estimativa independente por bairro. Horário de emissão não disponível no conector.
- **INPE:** arquivos diários do dia corrente e anterior, filtrados para Amazonas e janela móvel de 24 horas UTC. Remove IDs duplicados; agrega detecções de todos os satélites. Não são incêndios únicos, área queimada ou contribuição para a fumaça. Arquivo corrente parcial.
- **GeoManaus / Prefeitura de Manaus / IMPLURB:** polígonos de 64 bairros, utilizados para associação geográfica dos sensores.
- **OMS:** referência para orientações gerais sobre fumaça e saúde. O agente não substitui aconselhamento individual ou alertas oficiais.

### Foto do dia (Sentinel-3)

Imagem diária em cor verdadeira do sensor OLCI dos satélites Sentinel-3A e 3B (Copernicus), gerada pelo Sentinel Hub do Copernicus Data Space Ecosystem com o mosaico das passagens da manhã mais recente (desde as 11:00 UTC daquele dia). Dois recortes em Web Mercator (EPSG:3857), alinhados ao mapa: Amazonas com cerca de 0,6° de margem ao redor do estado (~1450 px de largura, cerca de 1,5 km por pixel, perto do limite de 1,5 km por pixel aceito pelo Sentinel Hub para o OLCI) e Manaus, com o município inteiro e margem (lon −61,5 a −58,5, lat −4,0 a −1,4; ~1000 px, cerca de 330 m por pixel, perto da resolução nativa). Avisos de interpretação:

- **Resolução e horário:** pixel nativo de ~300 m. Cada satélite passa uma vez por dia, por volta das 10h em Manaus. A imagem mostra aquele instante, não o dia inteiro; o produto quase em tempo real pode levar até ~3 horas para sair.
- **Cobertura:** entre as faixas das passagens pode haver lacunas, pintadas de cinza médio uniforme e explicadas na atribuição abaixo da imagem. A janela usa só a manhã mais recente (das 11:00 UTC até a coleta), para que a imagem mostre um único momento, sem emendas entre dias; por isso, em muitos dias uma faixa do estado fica sem imagem. Cada pixel usa a passagem válida mais recente dessa manhã (mosaico por órbita); podem restar linhas finas de 1 pixel nas bordas entre cenas de uma mesma passagem. Partes da imagem podem vir dos dois satélites, com cerca de uma hora de diferença; a legenda informa o intervalo.
- **Referência geográfica:** no cartão, os contornos do Amazonas (amarelo) e do município de Manaus (branco), das malhas do IBGE, e um ponto na cidade de Manaus são desenhados por cima da imagem, apenas como referência visual. O arquivo da imagem e o botão de baixar não incluem esses desenhos.
- **Nuvens escondem fumaça**, e fumaça pode ser confundida com nuvem fina, neblina ou reflexo na água.
- **A imagem não mede o ar que se respira.** Fumaça vista de cima pode estar em altitude e não chegar à superfície, e ar ruim perto do chão pode não aparecer. Para o ar respirado, use os sensores e a estação.
- **Classificação por IA com categorias fechadas:** o Gemini 2.5 Flash recebe as duas imagens e responde só categorias (`densa`, `moderada`, `leve`, `nao_visivel`, `indeterminado`; nuvens `poucas`, `parciais`, `muitas`; confiança `alta`, `media`, `baixa`). Valores fora da lista viram `indeterminado`. A legenda tem só duas frases fixas: o horário da passagem e o aviso de que a imagem não mede o ar respirado. As categorias não aparecem na legenda; ficam disponíveis para o agente e para a conferência com o CAMS. A descrição livre do modelo é filtrada (sem números, termos de saúde, recomendação ou causa, até 280 caracteres, confiança não baixa) e guardada, mas não aparece na legenda. Há no máximo uma consulta por passagem nova. Não há validação da acurácia dessa classificação.
- **Conferência com o CAMS:** a profundidade óptica de aerossóis (AOD) do CAMS (Open-Meteo, mesmo ponto da série de PM2,5) na hora da passagem sobre Manaus é comparada à categoria de Manaus. Fumaça densa ou moderada com AOD < 0,15, ou fumaça não visível sem muitas nuvens com AOD > 0,8, marca "discordância" e a categoria de Manaus passa a `indeterminado`. Com Manaus `indeterminado`, ou "não visível" sob muitas nuvens, a conferência é "não aplicável": o AOD não confirma nem contradiz a imagem. **Os limiares são heurísticos e ainda não foram calibrados**; o CAMS é um modelo regional de ~45 km.
- **Sem atribuição de origem:** a imagem não identifica quem ou o que produziu a fumaça.
- Imagens com mais de 36 horas são marcadas como desatualizadas.

Atribuição exibida junto da imagem: "Contém dados Copernicus Sentinel modificados [ano], processados pelo Sentinel Hub (CDSE)."

Não há integração operacional com SELVA, previsão própria, dados de vento, atribuição causal da fumaça ou previsão de queimadas. PM2,5 total não confirma origem em queimadas. Dados ausentes não são substituídos por valores sintéticos. Os arquivos reais de teste nunca alimentam a produção.

### Atualidade e faixas indicativas

Após duas horas, dados sem atualização são sinalizados como desatualizados. Sensores também dependem da idade de último contato. Uma divergência entre relógio local e PurpleAir gera aviso; a idade considera o horário da resposta e o tempo decorrido localmente. Horários originais são preservados.

O Jev (`jev-latest`) sugere classes: Boa 0–25; Moderada >25–50; Ruim >50–75; Muito ruim >75–125; Péssima >125 µg/m³. Uma regra numérica confere cada resposta. Divergências são rejeitadas e o cache fica vinculado ao valor e horário exatos. Sem resultado válido, não se inventa classe substituta.

**Essas faixas não são IQAr oficial nem declaração de conformidade regulatória.** A escala histórica de referência pressupõe 24 horas; os sensores aqui fornecem dez minutos e o modelo fornece pontos horários. Nenhuma classe libera a prática de exercícios ou determina a segurança individual. A versão retornada pelo Jev fica registrada; o alias pode mudar.

A comparação temporal CAMS usa diferença de seis horas e limiar descritivo `max(2 µg/m³, 10%)`. Não é tendência observada, limiar médico ou teste estatístico. Consultas horárias de uma média de dez minutos não produzem média horária ou diária.

## Implantação na Vercel

O arquivo `vercel.json` configura funções Node.js, frontend estático, testes no build e uma tarefa diária às 08:00 UTC (sujeita à tolerância do plano). Importe este repositório na Vercel e configure as variáveis da tabela. Conecte um armazenamento Vercel Blob **privado**.

Para uma nova instalação, configure o token do Blob correspondente no ambiente local e execute uma vez:

```sh
npm run init:cloud
```

O comando cria `pytu/evidence.json` e `pytu/chat-budget.json` somente se não existirem. Não sobrescreve dados ou contadores existentes, não copia caches locais e não publica leituras antigas. Depois, publique o projeto. A primeira consulta a `/api/evidence` buscará as fontes reais.

Na produção existente esses documentos já estão configurados. A atualização ocorre no primeiro acesso após uma hora, com cache compartilhado e escritas condicionais por ETag. **Sem acesso, não há promessa de coleta horária contínua.** O cron diário complementa esse mecanismo.

**Foto do dia:** dois crons diários chamam `/api/foto-collect` (17:30 UTC = 13:30 em Manaus e 19:30 UTC = 15:30 em Manaus, sujeitos à tolerância do plano) e buscam as passagens do dia; a rota exige `CRON_SECRET`. O segundo existe porque a passagem do Sentinel-3B (~10h30 em Manaus) leva cerca de 3 horas para ser publicada e às vezes ainda não está disponível às 13:30. Na leitura de `/api/foto-do-dia` também há tentativa no primeiro acesso depois de três horas desde a última verificação, só depois das 12h em Manaus, com reserva por ETag e no máximo ~55 s de espera (se passar disso, a resposta usa a última foto salva). Se a passagem mais recente já foi processada, nada é refeito. O documento fica em `pytu/foto-do-dia.json` e as imagens em `pytu/foto-do-dia/amazonas.jpg` e `manaus.jpg`: no Blob privado, ou, com `PYTU_STORAGE=supabase`, no bucket privado `pytu-media` do Supabase Storage (crie com `supabase/schema.sql`). As imagens são entregues por `/api/foto-imagem?recorte=amazonas|manaus`, com cache público curto.

Rotas: `GET /api/evidence`, `GET /api/history`, `POST /api/chat`, `GET /api/foto-do-dia`, `GET /api/foto-imagem?recorte=amazonas|manaus`; protegidas por `CRON_SECRET`: `GET /api/collect` (08:00 UTC) e `GET /api/foto-collect` (17:30 e 19:30 UTC). O chat possui orçamento compartilhado de 100 tentativas por dia UTC e seis por minuto. A rota de coleta exige `CRON_SECRET`.

Localmente, a Foto do dia usa `data/foto-do-dia/` (estado e imagens), verifica a cada hora com as mesmas regras e pode ser forçada com `POST /api/foto-collect` no próprio computador.

O servidor local utiliza arquivos em `data/` e deve ter somente uma instância sobre esse diretório. Ele coleta enquanto está ligado. Hospedar apenas `dist/` não disponibiliza a conversa nem a coleta de dados.

## Estrutura

```text
api/index.mjs          rotas serverless
server.mjs             servidor HTTP local
sources.mjs            CAMS/Open-Meteo e INPE
purpleair.mjs          sensores, validade e associação a bairros
classification.mjs     integração Jev e conferência numérica
agent-instructions.mjs instruções de fundamentação do agente
cloud.mjs              persistência Blob e limites compartilhados
locations.mjs          resolução de bairros
history.mjs            registros, deduplicação, datas e CSV
history-cloud.mjs      arquivo diário no Blob privado
history-local.mjs      arquivo diário local em data/history/
foto-do-dia.mjs        Foto do dia: Sentinel-3, validação, conferência CAMS e legenda
media-store.mjs        imagens no Blob privado ou no Supabase Storage privado
config/sensors.json    metadados públicos iniciais, sem leituras
scripts/               preparação local e inicialização de novo Blob
dist/                  interface, cartografia e Leaflet
tests/                 testes automatizados e respostas reais arquivadas
```

`.env*` (exceto o exemplo vazio), caches, dependências instaladas e metadados locais dos provedores ficam fora do Git. Conversas não são gravadas pelo servidor; conteúdo enviado à Groq (chat) e ao Gemini (imagens da Foto do dia) está sujeito às políticas de cada provedor. A interface inclui Vercel Web Analytics, cuja ativação depende do painel da hospedagem.

## Verificação

```sh
npm test
```

Os testes cobrem valores e horários reais, ausências, validade temporal, janela e duplicatas INPE, classes de concentração, rejeição de respostas Jev, controle de tentativas e ETag, além da Foto do dia (categorias fechadas, descrição filtrada, conferência com o CAMS, legenda, EPSG:3857, passagem nova e rota de imagem). Não comprovam acurácia ambiental, fidelidade de todas as respostas da IA nem benefício aos usuários. Estudos com especialistas e moradores ainda são necessários.

## Referências e atribuições

- [CAMS / Open-Meteo](https://open-meteo.com/en/docs/air-quality-api)
- [PurpleAir](https://community.purpleair.com/t/api-fields-descriptions/4652)
- [INPE — arquivos diários](https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/diario/Brasil/)
- [GeoManaus — bairros](https://pmm.manaus.am.gov.br/arcgis/rest/services/TESTES/GeoManaus_Consulta/FeatureServer/0)
- [OMS — incêndios e saúde](https://www.who.int/news-room/fact-sheets/detail/wildfires-and-health)
- [TypeSafe](https://docs.typesafe.ai/introduction/quickstart)
- [IBGE — API de malhas territoriais](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3): contornos do Amazonas (`dist/amazonas-contorno.json`, qualidade mínima) e do município de Manaus (`dist/manaus-contorno.json`, qualidade intermediária), consultados em 28/11/2026.
- [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/) e [Sentinel Hub — exemplos Sentinel-3 OLCI](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process/Examples/S3OLCI.html). Contém dados Copernicus Sentinel modificados, processados pelo Sentinel Hub (CDSE).
- [CETESB — referência histórica de 24 horas](https://datageo.ambiente.sp.gov.br/geoportal/catalog/search/resource/details.page?uuid=%7B6E506423-23E9-4944-928E-BB3D7079224A%7D)
- Cartografia © colaboradores OpenStreetMap; biblioteca Leaflet 1.9.4, com licença própria.

As fontes e serviços possuem condições de uso próprias; disponibilidade pública não elimina essas condições. Este repositório não atribui uma nova licença aos dados de terceiros.

## Histórico ambiental

Acesse `/historico.html` pelo menu Histórico. A aplicação arquiva as coletas reais em documentos diários no fuso America/Manaus e gera CSV separados para ar e fogo. Na Vercel, os arquivos ficam no Blob privado em `pytu/history/v1/AAAA-MM-DD.json`, `AAAA-MM-DD-air.csv` e `AAAA-MM-DD-fire.csv`; localmente ficam em `data/history/`. O JSON é a fonte canônica; os CSV podem ser regenerados pela API.

`GET /api/history?start=AAAA-MM-DD&end=AAAA-MM-DD` retorna até 31 dias. Acrescente `&csv=air` ou `&csv=fire` para download de todas as observações do período (os filtros visuais não restringem o CSV).

A gravação acompanha a coleta já existente: primeiro acesso após uma hora, além da verificação diária configurada. Não há garantia de coleta horária sem acessos. O recurso não recupera automaticamente dados anteriores à ativação. Dados reais presentes no cache inicial, inclusive detecções do dia anterior, podem entrar na primeira gravação.

As observações são deduplicadas por fonte, sensor e horário; detecções usam identidade, coordenadas, horário e satélite. A primeira observação é preservada. Apenas o ponto corrente do CAMS é arquivado; previsões futuras não são registradas como observações passadas. Falhas de arquivo são sinalizadas em `evidence.history.error` e no mapa.

O gráfico de ar mostra a média aritmética das amostras disponíveis de um único sensor ou do CAMS, sem misturar as fontes. Isso não é uma média contínua de 24 horas nem IQAr oficial. PurpleAir usa último contato como referência temporal, não garantia do horário exato da média de 10 minutos. O CSV preserva avisos de divergência dos relógios. Contagens INPE têm cobertura parcial e não equivalem a incêndios únicos. Lacunas não são convertidas em zero.


## Controle de leituras do armazenamento

A página consulta evidências a cada cinco minutos, somente quando a aba está visível. As respostas JSON de evidências e histórico têm cache de cinco minutos na CDN da Vercel; respostas de erro e chat não são compartilhadas. Cada instância mantém também um cache de leitura de cinco minutos, agrega chamadas simultâneas e aguarda um minuto antes de repetir uma leitura que falhou. Downloads CSV reutilizam o cache de documentos diários. A coleta autenticada ignora o cache de evidências, mas preserva o intervalo de coleta e a reserva condicional no armazenamento.

As leituras usadas para reservar coleta, limitar o chat e mesclar arquivos continuam diretas e condicionais: não se usa um valor em cache para autorizar gravações concorrentes. O cache é temporário e não substitui backup. Instâncias diferentes e reinicializações podem gerar novas operações; não há garantia de ficar dentro da cota gratuita. Dados podem demorar alguns minutos adicionais para aparecer.

Se o Blob estiver suspenso por cota, estas otimizações não o desbloqueiam. Preserve o store e os arquivos existentes. Não inicialize o histórico com valores fictícios nem considere falha de armazenamento como ausência de medições. Uma migração exige armazenamento de destino configurado e recuperação dos arquivos originais quando o acesso for restabelecido.

## Supabase como armazenamento alternativo

1. No SQL Editor do projeto Supabase, execute `supabase/schema.sql`. A tabela `pytu_documents` tem RLS ativada e não permite acesso direto por usuários anônimos ou autenticados.
2. Configure somente no servidor: `PYTU_STORAGE=supabase`, `SUPABASE_URL` (URL do projeto) e `SUPABASE_SECRET_KEY` (Secret key, não Publishable key). Não exponha a chave em `dist/` nem no Git.
3. Execute `npm run init:cloud` com essas variáveis. O comando cria somente os documentos de controle ausentes; não sobrescreve dados existentes nem inventa medições.
4. Na Vercel, configure as mesmas três variáveis no ambiente de produção e publique o código atualizado. Preserve as demais chaves das fontes e o `CRON_SECRET`.
5. Verifique `/api/evidence` e `/api/history` depois da primeira coleta. No Supabase, os documentos diários são armazenados como JSONB. Os CSV são gerados pela API a partir deles, sem duplicar arquivos no armazenamento.

A atualização de documentos usa revisão condicional para evitar perda de registros e manter a reserva de coleta e os limites do agente. Falhas no banco não são convertidas em histórico vazio. O armazenamento local usado por `npm start` continua independente.

Durante a migração, os arquivos antigos do Blob devem ser preservados. O novo banco não recupera automaticamente os dias anteriores: a recuperação depende de exportar os JSON originais quando o acesso ao Blob for liberado e mesclá-los sem descartar as novas observações. Não apague o store antigo.


## FioAres / MonitorAr

Integração autorizada para a estação FIOTEC–Amazonas (178586). Configure `MONITORAR_ENDPOINT` exclusivamente no servidor com o endereço fornecido diretamente pela equipe. Não publique o valor em código, logs, documentação ou frontend. A atribuição pública é **FioAres / MonitorAr**, com link para https://monitorar.mma.gov.br.

Uma reserva persistente é gravada antes da consulta: no máximo uma tentativa por hora, inclusive após falha, reinício ou acessos simultâneos. Na Vercel usa documento separado no armazenamento configurado; o cron e os acessos compartilham a reserva. Não há garantia de consultas horárias sem acessos. Localmente, quando `PYTU_STORAGE=supabase`, reutiliza o mesmo controle; caso contrário usa `data/monitorar.json`, com uma única instância. Não execute instalações independentes com o mesmo endpoint, pois suas reservas não seriam compartilhadas.

O IQAr é recebido da fonte com a classificação original e média de 24 horas de MP2,5; não passa pelo Jev e não é concentração. O horário sem fuso recebido é interpretado como Brasília (UTC−3) e convertido para UTC; a interface exibe Manaus (UTC−4). Medição ou coleta com mais de duas horas, ou medição no futuro além da tolerância de cinco minutos, não é apresentada como atual. Valores ausentes e formatos inesperados são recusados, preservando a última leitura com aviso. A estação é mostrada separadamente no mapa e no contexto do agente, sem representar toda a cidade ou um bairro.

Nesta etapa guarda-se apenas o último resultado para cache e operação. O IQAr não é incluído no histórico de concentrações nem nos CSV; a ampliação do arquivo e redistribuição histórica aguarda confirmação da equipe. Nenhum dado de visitante é enviado ao MonitorAr.


### Gráfico de IQAr FIOTEC
A seção independente no Histórico exibe barras por horário de medição, em Manaus, com classificação original, detalhes e tabela acessível. Os períodos de 24 horas e 7 dias são independentes dos filtros de PM2,5. Não mistura IQAr com concentrações nem interpola lacunas.

`MONITORAR_HISTORY_ENABLED=false` é o padrão. Nesse modo, apenas a última leitura do cache pode aparecer, claramente identificada como observação isolada. Após esclarecer o armazenamento com o provedor, configure `MONITORAR_HISTORY_ENABLED=true` no servidor e reinicie/publique. O coletor passa a guardar uma janela móvel de sete dias no mesmo documento da coleta, sem novas requisições à fonte ou escritas adicionais. Não é um arquivo permanente: observações mais antigas saem da janela. Duplicatas por estação e horário são descartadas, preservando a primeira observação. Falhas não criam novas amostras; horários futuros e valores inválidos são recusados. Não há recuperação retroativa, exportação CSV de IQAr ou garantia de amostras em todas as horas. A ativação não altera a reserva de uma tentativa por hora.
