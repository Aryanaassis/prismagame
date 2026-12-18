# Diário técnico (append-only)

## 2026-12-06 — Bootstrap do Gaunlet

- Auditoria inicial do projeto sob o Gaunlet: 3 achados críticos de segurança, 9 arquivos acima de 700 linhas (S5), suíte com 5 falhas no último registro (2025-10-23). Detalhes em `AGENTS.md` §6.
- Criados: `AGENTS.md`, `CLAUDE.md`, `.gaunlet` (junção), `ferramentas/`, `.specify/`, `.mom/`; scripts no `package.json`. Decisões DEC-00 a DEC-03.
- Pendente: Node.js ausente na máquina — gauntlet, validate, jest e baseline ainda não executados.
- Corrigidos 19 links quebrados (caminho errado; destino existia). Restam 8 apontando para documentos nunca versionados — aguardam decisão do PO.

## 2026-12-06 — Servidor autoritativo: identidade, API, eventos, conteúdo, movimento

- Entregues T-106, T-107, T-201, T-202, T-301, T-303, T-304, T-401; parciais T-302/T-305 (Redis e Docker só verificáveis na CI — sem Docker nesta máquina).
- Evidência medida (servidor): 25 suítes, 240 testes verdes (19 pulados = PostgreSQL real, só na CI); cobertura 98,8% linhas / 93,9% ramos; `tsc` estrito 0 erros; Gauntlet `--tudo` PASS (0 regressões, 73 de dívida); `npm audit --omit=dev`: 0 vulnerabilidades.
- Smoke ponta a ponta contra o processo compilado (composição dev): registro → login → WS → personagem → coleta (5438 ms, fórmula: 5454) → BUSY → ACTION_COMPLETED → estado → viewport (19 hex) → movimento. 0 erros no log.
- Achados de primeira classe corrigidos: (1) nada marcava `is_online` — toda coleta real seria cancelada; (2) personagem criado com o jogador já conectado nascia offline; (3) `?radius=` recusado por falta de coerção — validação por padrão estrito; (4) conteúdo divergia do canônico (Fibra/Colinas → Frutas/Montanha); (5) S3 barrou aninhamento 6 — refatorado.
- Desvio de processo declarado: `accounts.ts` escrito antes dos testes (TDD invertido).
- Decisões DEC-11 (movimento como job), DEC-12 (presença), DEC-13 (stack HTTP/WS/fila).

## 2026-12-06 — Integração pelo proxy, trilha WORM, endurecimento

- Smoke ponta a ponta **através do Next** (`/v1/*` reescrito para :8080; WS direto): catálogo → registro → login → WS → personagem → coleta (5444 ms) → BUSY → ACTION_COMPLETED → estado → viewport → movimento. 0 erros; `/play` 200. O smoke passou a falhar com mensagem clara quando a resposta não é JSON (antes: exceção crua).
- T-203/T-402/T-403 concluídas. Cadeia SHA-256 na auditoria (migração 005, fail-fast se houver registros sem hash), `GET /v1/admin/audit/verify`; teste prova detecção mesmo com o trigger desligado. DEC-14, DEC-15, DEC-16.
- Limite global por IP (20 req/s, `Retry-After`) em todas as rotas; cabeçalhos de segurança nas páginas do Next (nosniff, DENY, referrer, permissions). CSP estrita fica pendente (exige nonces).
- Acessibilidade medida, não presumida: o contorno amarelo de seleção dava 1,80:1 sobre Planície → contorno duplo (pior caso 3,72:1, WCAG 1.4.11) e inicial do terreno no hexágono (1.4.1).
- Evidência: servidor 30 suítes, 291 verdes (19 pulados = PG real na CI), 99,1% linhas / 94,5% ramos, tsc 0; cliente 45 suítes/271; ratchet 66/66; Gauntlet PASS (0 regressões, 73 dívida); validate PASS.
- **Achado aberto (não mascarado):** 1 falha intermitente do contrato GameStore sobre PGlite em 6 execuções completas; não reproduziu nas 5 seguintes nem nesta. Hipótese: cache frio do ts-jest sob carga paralela (timeout). Proibido retry automático; investigar com `--runInBand` repetido na CI.
- M360 da Fase I: 180 células (6 módulos × 30 POVs), 171 🟢 / 9 🟡 / 0 🔴, C = 95,0% — PASS **no limiar**, sem rebaixar alertas. Alertas: CI nunca executada, PG real/flaky, sem backup/RTO, LGPD sem exclusão/exportação, WS sem fan-out multi-instância, sem teste de carga, sem regra de duas pessoas, sem CSP estrita, chaves a trocar (PO). Ressalva: auditor = autor → T-502 obrigatório.
- Teto de 5 conexões WS por jogador (429) e guias Pixellab corrigidos para `PIXELLAB_API_KEY` (só servidor).

## 2026-12-07 — Causa da instabilidade dos testes do servidor

- Capturado: 2 falhas eram **timeout de 5 s** (não asserção) no 1º teste das suítes de rede real (`ws-gateway`, `http-api`): carregamento a frio de Fastify/ajv/ws sob CPU disputada (suítes PGlite/WASM em ~138 s, Next + servidor dev no ar). Correção: orçamento explícito de 20 s nas suítes de rede (as de PG já têm 60 s) e esperas fixas (`tick`, `wait(120)`) trocadas por `eventually(condição, prazo)` — sem retry, regressão real continua falhando.
- Validado no pior caso (Next + servidor dev ativos): 3/3 execuções completas com cobertura verdes, 292 testes.
- **Achado aberto:** "worker failed to exit gracefully" em toda execução paralela completa; nenhuma suíte vaza isolada com `--detectOpenHandles` (handle provável de PGlite/WASM, invisível à ferramenta). Não silenciado; investigar com `--runInBand` por grupos.

## 2026-12-07 — LGPD: exportação e eliminação da conta

- Entregue T-505 (DEC-17). Achado de primeira classe durante o projeto: apagar personagem com evento pendente no outbox faria o relay em memória **lançar exceção em todo lote** (`requireCharacter`), parando os eventos de todos os jogadores; no PostgreSQL o JOIN deixaria eventos presos. A eliminação apaga os eventos e há teste de contrato provando que o relay segue.
- Evidência: contratos LGPD verdes em memória **e** PGlite; servidor 31 suítes/305 verdes (20 pulados = PG real), 99,0% linhas / 94,1% ramos; cliente 45/275, 100% no módulo `/play`; smoke compilado em porta isolada (:8081) cobre exportação, senha errada (403), exclusão (204), sessão e login mortos; ratchet, Gauntlet (0 regressões) e validate PASS.
- M360 revisado: 172/8/0, C = 95,6%, por entrega com evidência (nenhuma reclassificação). Gerador do dossiê movido do temporário para `docs/auditoria/` (reprodutível).
- Desvio de processo declarado: o caso de uso `privacy.ts` foi escrito no mesmo passo do seu teste (vermelho não observado em separado; nos contratos foi).
- Firebase CLI 15.38.1 instalada no Node portátil para a "arqueologia" das tentativas anteriores; aguarda `firebase login` do PO (nenhuma conta autorizada na máquina).

## 2026-12-07 — Teste de carga e capacidade

- `server/scripts/load.mjs`: N jogadores virtuais com o ciclo real do cliente (coletar → evento WS → reconsultar → mover se recusado), IP por jogador via XFF de proxy confiável; orçamentos: p95 HTTP de jogo ≤ 250 ms, atraso de evento p95 ≤ 1 s, 0 5xx, 0 jobs sem evento.
- Medido na composição **dev** (memória), porta isolada: 50 jogadores/45 s → 1518 req, p95 135 ms, evento p95 227 ms, 459 jobs todos com evento, 0 erros — **OK**. 200 jogadores/60 s → ~92 req/s, p95 1,8 s, evento p95 2,5 s, ainda 0 perdas e 0 erros — **satura**.
- Diagnóstico por perfil de CPU (`--cpu-prof`), não por suposição: processo ~55% ocioso na janela de jogo; único custo relevante `structuredClone` (15%). Gargalo = fila única de transações do adaptador em memória clonando o mundo (só dev). O caminho de produção (PG com travas por linha + BullMQ) **não foi medido** (sem Docker; PGlite também é serial).
- Capacidade de autenticação é limitada por projeto: scrypt N=2^17 ≈ 128 MiB e ~0,1 s por hash, 4 em paralelo (pool libuv) → rajada de 200 cadastros+logins levou ~38 s. Mitigações possíveis (decisão do PO): `UV_THREADPOOL_SIZE` (custa RAM: threads × 128 MiB), instâncias de autenticação separadas.
- CI: passo de carga (50 jogadores, 30 s) no job `system` contra PostgreSQL+Redis reais, com override `docker-compose.load.yml` (TRUST_PROXY da bridge, só CI). M360 M05 × POV 19 segue 🟡 com evidência medida.
- Backup: runbook `docs/runbooks/backup-e-restauracao.md` e ensaio `server/scripts/backup-drill.sh` no job `system` (para o servidor, dump, restaura em banco novo, compara contagens e trigger da auditoria). Riscos registrados: restaurar ressuscita sessões revogadas (procedimento revoga todas) e eliminações LGPD posteriores ao backup (falta registro externo de eliminações). Ensaio ainda não executado: depende da CI.

## 2026-12-07 — CSP estrita no /play e uma regressão de build introduzida e corrigida

- CSP com nonce por requisição (`src/middleware.ts`, política pura em `src/lib/security/csp.ts`, 100% testada), só em `/play` (DEC-18). Verificada **no navegador** em dev e num build de produção servido à parte: handlers inline injetados bloqueados; `eval` bloqueado em produção (`EvalError` + violação `script-src`); `connect-src` libera só o WS do jogo e bloqueia o resto; 0 scripts inline sem nonce.
- Armadilhas de medição evitadas: (1) `curl` não executa JS — prova exige navegador; (2) o `eval` avaliado pela extensão via DevTools passa por `allowUnsafeEvalBlockedByCSP` — o teste válido roda o `eval` num tique posterior, dentro de script da página.
- Achado: `upgrade-insecure-requests` reescreveu `ws://` → `wss://` (violação observada) — quebraria os eventos num deploy http. Removido; https passa a ser imposto por HSTS (sem includeSubDomains/preload: decisão do PO).
- **Regressão que eu introduzi e capturei:** para o middleware compilar, tirei o `babel.config.js` da raiz (ele desligava o SWC). O build de produção passou a falhar em `/game/faction`. Prova por bisseção: a versão commitada (Babel) construía. Causa raiz: `GameProvider.tsx` usava `placeBuildingAtTile` no array de dependências de um hook 800 linhas antes de declará-lo — sob Babel ES5 virava `undefined` em silêncio (memo desatualizado); sob SWC, `ReferenceError`. Corrigido declarando antes de usar (bloco movido, sem mudança de lógica; tamanho do arquivo igual ao baseline S5). Varredura de todo o `src/` por dependências de hook usadas antes da declaração: nenhum outro caso.
- Lição de processo: nenhum portão rodava `next build`. Adicionado ao job `gates` da CI.
- Erro operacional meu: um build com `NEXT_DIST_DIR` (variável inexistente no Next) escreveu no `.next` do site de dev em uso; o site foi reiniciado com cache limpo. Pastas temporárias `D:/prismma-baseline-tmp` e `D:/prismma-swc-tmp` ficaram no disco (remoção barrada pela verificação de segurança; junções para `node_modules` desfeitas antes) — apagar manualmente.
- Evidência: cliente 48 suítes/281 testes; ratchet, Gauntlet (0 regressões, 73 dívida) e validate PASS; M360 173/7/0, C = 96,1%.

## 2026-12-07 — `npm run ci` nunca tinha passado nesta máquina (orquestrador, não os portões)

- Achado ao retomar: `npm run ci` dava BLOCKED em Gauntlet e Validator, embora os dois passassem isolados. Causa: `ferramentas/ci.mjs` (1) usa `shell: true` no Windows sem pôr aspas nos argumentos e (2) faz `.split(' ')` no caminho padrão do validador; com a raiz em `D:\Prismma Game 2`, o Node recebia `D:\Prismma` (`Cannot find module`). As evidências anteriores vinham dos portões rodados um a um, não do orquestrador.
- Correção local em `ferramentas/ci.mjs`: aspas nos argumentos com espaço quando há shell; o caminho padrão do validador deixa de ser dividido. **Desvio declarado:** a cópia deixa de ser idêntica a `.gaunlet/03-gauntlet/ci.mjs`. Pendente reportar e corrigir no repositório do Gaunlet.
- Evidência: `npm run ci` → Gauntlet PASS (0 regressões, 73 dívida), Validator PASS, Jest 48 suítes/281 testes, VEREDITO PASS. Catraca de tipagem: 64 erros (baseline 66), PASS.

## 2026-12-07 — Arqueologia 01: workspace "Prismma Game" do Firebase Studio

- 9 workspaces encontrados no Firebase Studio (todos arquivados; o Studio será desligado em 22/03/2027). Escavado o primeiro: "Prismma Game" (`studio-1098550524`, projeto `prismma-online-legacy-forger`), desarquivado com autorização do PO.
- Empacotado no próprio workspace (com `.git`, sem `node_modules`/`.next`); o PO extraiu em `Firebase_Arqueologia/`, agora no `.gitignore` (tem `.git` e `.env` próprios). SHA-256 conferido; `git fsck` limpo; 278 commits.
- Achados: persistência em JSON no disco (sem Firestore); terminou com 404 sem solução; 38% dos prompts eram "continue". Inspirações: geração de itens em camadas (sem IA, peso em gramas), culling/LoD do mapa, gerador de mundo semeado com 14 biomas. Estudo: `docs/study/arqueologia-01-prismma-game.md`.
- Falha de ferramenta: "Zip & Download" do Studio abriu uma aba de autenticação que não respondia à automação; o download foi concluído pelo PO.
- Estudo aprofundado por camada (mesmo dia): mundo, motor de eventos, itens/loot, conteúdo, renderização, interface, admin, IA, difusão MMO. Achados: o código define 30 biomas, mas o gerador (semente 1338) só produz 14, e 16 são código morto; o gerador de itens nunca foi escrito (placeholders); preço de compra e venda vinha do cliente; o "redutor puro" usava `Math.random` e mutava o estado. Matriz de aproveitamento e 6 perguntas ao PO em `docs/study/arqueologia-01-prismma-game.md`. DEC-19 (itens em camadas) e DEC-20 (14 biomas) registradas por ordem do PO.
- `D:\PRISMMA`, `D:\PRISMMA_DEF`, `D:\PRISMMA_FIREBASE`: outro projeto, por indicação do PO; fora da arqueologia.
- Respostas do PO à arqueologia: 30 biomas (DEC-21), sistema de embarcações para água (DEC-22), moeda no loot adiada para estudo após biomas e criaturas (DEC-23), arte de IA como placeholder (DEC-24), fim da escavação no Firebase (DEC-25). Em aberto: semântica do `modifierBudget` e escolha de raridade e requisito de item.
- PO concorda com as recomendações (DEC-26: `modifierBudget` como faixa de rolagem; DEC-27: raridade por tabela de peso da fonte, qualidade e raridade em eixos separados, sem nível de item).
- Leitura integral dos 23 documentos da arqueologia (blueprint, 4 planos, 18 specs): visão consolidada em `docs/study/arqueologia-01-prismma-game.md` §3.10. Novas perguntas ao PO: (7) reposição de recursos dos hexes; (8) tempo de movimento por bioma.

## 2026-12-07 — Spec 002 (Mundo: 30 biomas e gerador procedural) concluída

- Gerador puro no domínio (`world-noise.ts`, `world-gen.ts`): ruído semeado, FBM com máscara de ilha, campos normalizados por posto, clima ranqueado só na terra, classificação por regras de conteúdo com validação (inclusive regra inalcançável). Semente 1338, raio 42: 5.419 hexes em 230 ms, 30/30 biomas, água 38,0%.
- `world_meta` + `world_audit` (migração 007): o loader recusa mundo divergente ou legado; a troca só acontece por `npm run regenerate-world -- --confirm --operator <quem>`, numa transação (cancela jobs ativos, realoca quem fica fora do mundo ou na água, audita).
- Movimento para Mar ou Arquipélago → `REQUIRES_VESSEL` até a spec de embarcações (DEC-22).
- Cliente: tabela de 30 biomas (nome, cor, sigla única de 2 letras, arte para 7), contraste medido; arte de IA em `public/biomes/`.
- `tsconfig.json` passa a excluir `Firebase_Arqueologia/` (a pasta inflava a catraca de 66 para 452 erros). `dev.ts` aceita `CONTENT_FILE` para testar cenários ao vivo.
- Evidência: servidor 355 verdes e 20 pulados, cobertura 99,25% linhas / 93,81% ramos; `npm run ci` PASS; catraca 64 (base 66); smoke OK; prova ao vivo `REQUIRES_VESSEL`. Detalhes por tarefa em `.specify/specs/002-mundo-30-biomas/tasks.md`.

## 2026-12-07 — Respostas do PO: ecologia, movimento por bioma, commits em main

- DEC-28: reposição de recursos por um sistema ecológico autossustentável. Estudo em `docs/study/17-ecologia-autossustentavel.md`: crescimento logístico avaliado sob demanda (sem relógio global), rendimento máximo sustentável, sucessão de bioma com histerese, fauna por região (Rosenzweig–MacArthur) com refúgios. Cinco perguntas ao PO antes da spec.
- DEC-29: spec 003 concluída. Cada bioma tem `moveCost` (provisório, base no estudo 13); passo = `round(moveTimeMs × custo do destino)`; o catálogo publica os biomas e o cliente mostra "Mover para cá · 4,8 s" e desabilita a água. Evidência: servidor 363 verdes, cobertura 99,25% / 93,9%; `npm run ci` PASS; catraca 64; ao vivo PLAINS 3.051 ms × MOUNTAIN 4.848 ms.
- DEC-30: commits em `main`, assinados com o e-mail da conta do PO. Primeiro commit do trabalho acumulado: `4b4051c` (precedido de `64669f5`, `.gitignore`). `download.zip` (pacote do Firebase com `.env`) e `Downloads/` (arte de terceiros sem licença verificada) ficaram fora. O push exige login interativo no GitHub, feito pelo PO.

## 2026-12-07 — Respostas do PO ao estudo 17 e estudo 18 (tempo de recuperação)

- DEC-31 (minério: prospecção decrescente até acabar, renovação extremamente lenta), DEC-32 (recolonização pelos vizinhos), DEC-33 (extinção permitida, com criação, preservação, zoológicos e agropecuária de clãs como contrapeso), DEC-34 (sucessão sim; terraformar de propósito, muito lento e caro). Registradas no estudo 17 §8.
- Estudo 18 (`docs/study/18-tempo-de-recuperacao.md`) com o simulador `server/scripts/ecology-balance.mjs`. Achados: com o conteúdo atual o mundo sustenta ~1,3 coletor de madeira a 72 h; sem coleta dependente da densidade todo renovável colapsa com qualquer tempo; com ela, o tempo vira distância até o recurso; 5 cidades rendem 65–70% a mais que 1; renovação por jogadores online piora servidores pequenos e só imita capacidade nos grandes. Recomendação: tempo fixo por recurso, capacidade calibrada pela população de projeto, válvula global lenta e anunciada.
- Defeito encontrado e corrigido no próprio simulador: a recolonização a partir de 2% de K criava estoque do nada a cada esvaziamento; os números publicados são da versão corrigida, com balanço de massa conferido.

## 2026-12-07 — Respostas do PO ao estudo 18 e calibração automática

- DEC-35 (T90 por recurso), DEC-36 (coleta dependente da densidade), DEC-37 (servidor se calibra automática e dinamicamente), DEC-38 (nenhuma cidade inicial; conflita com Manifesto Cap. IV §1.4 Regra 3 — emenda pendente), DEC-39 (válvula global lenta e anunciada).
- Estudo 18 §9: simulador ganhou população variável (`--ramp`) e controladores de capacidade (`--timeline`). Com população crescendo 20×, a calibração por demanda medida mantém 600–900 madeiras/h e 6–12 hexes de distância; sem calibração não existe capacidade fixa que sirva a 50 e a 1.000 jogadores. Perguntas Q6–Q8 ao PO.

## 2026-12-07 — Calibração aprovada e emenda do Santuário

- DEC-40 (calibração pela demanda medida, pressão 0,6, +25% / −5% ao dia), DEC-41 (capacidade cresce como hexes mais ricos e como terras novas), DEC-42 (mundo sem lei até existirem cidades de jogadores; emenda ao Manifesto Cap. IV 1.4 Regra 3, registrada no `AGENTS.md`).

## 2026-12-07 — Portão da Alfa: evidências do MVP

- Meta do PO: atingir o MVP (Manifesto Cap. VI Art. 1). Conferidos os componentes do Art. 1 e os critérios de saída da Fase I contra a spec 001.
- SC-005 medido pela primeira vez: `npm run test:latency` (PGlite, 300 jobs em rajada) p99 666 ms; carga ao vivo p95 do evento 153 ms. A medição só vale isolada: dentro da suíte paralela ela media a CPU (p99 6,8 s), por isso tem passo próprio na CI.
- Rito tático 01 (persona Mobile/Performance, `docs/auditoria/rito-tatico-01-alfa.md`): achado MAIOR — a composição dev regrediu com o mundo de 5.419 hexes (p95 HTTP 500 ms > 250 ms), porque cada transação em memória copiava o estado inteiro (16 ms). Corrigido com hexes compartilhados (sempre substituídos, nunca mutados) e viewport por raio: p95 152 ms, CARGA OK.
- Spec 001: SC-001 a SC-005 e os 5 casos de borda marcados com evidência. T-501 e T-502 parciais: CI do GitHub depende do push; rito feito pelo próprio autor (independência pendente).
- Achado aberto, não mascarado: 1 falha intermitente da suíte do servidor em 7 execuções, sem reprodução.
- DEC-43: PO aprovou Q1–Q9 da spec 001 como regra do MVP; spec 001 passa a APPROVED e T-504 concluída. Rito independente (auditor ≠ autor): agente separado, persona Segurança/Hacker, em andamento.

## 2026-12-08 — Rito de segurança independente, editores e CI do GitHub verde: spec 001 concluída

- Rito tático 02, persona Segurança/Hacker, com auditor separado (auditor ≠ autor): 5 rodadas, **aprovado**. Relatório em `docs/auditoria/rito-tatico-02-seguranca.md`.
  - RT01–RT04 (`257ba68`), S-01 a S-13: quadro WS malformado não derruba o processo; falhas de login contadas por conta+IP e reservadas antes do scrypt; proxy Pixellab desligado em produção; até 3 personagens por conta (DEC-44); personagem alheio responde 404; logout, eliminação e expiração fecham os WebSockets; heartbeat de 30 s; nome único por chave NFKC + caixa (DEC-45, migração 008).
  - RT05 (`6420f28`), S-14 a S-21: dobra de caixa completa, letras invisíveis e latim fonético recusados, esqueleto visual único no mundo (migração 009), alfabeto por Script_Extensions, upgrade WS sob limite por IP e tetos de conexão, eliminação fecha o rol de personagens (DEC-46). Conta admin de dev por `DEV_ADMIN_EMAIL`.
  - S-22 a S-24 (menores) ficam no backlog do rito.
- T-406 (`806e6e1`): `/editor` com Editor Cartográfico, Editor de Itens e trilha de auditoria, exigido pelo Manifesto Cap. VI Art. 2. Cliente 51 suítes/310 testes; servidor 430 testes; smoke ponta a ponta pelo proxy do Next.
- Achado do Gauntlet: em JSX, `} />` seguido de `</Tag>` na mesma linha confunde o S1 (lê regex). Registrado como limitação 3 no `AGENTS.md` §3.
- Primeiro push para `Aryanaassis/prismagame`. O 1º run da CI falhou em dois jobs. A causa não estava no produto: o `validate.mjs` exigia links para a junção `.gaunlet` (fora do git) e o build Docker do servidor pedia `@types/jest` (`e156148`). Corrigido e reproduzido num clone limpo. O 2º run falhou na carga: o teto de 20 conexões WS por IP (RT05) e o `clientIp` do upgrade, que só aceitava IP exato enquanto o HTTP aceitava CIDR em `TRUST_PROXY`. Corrigido com `net.BlockList` e `X-Forwarded-For` também no WS do `load.mjs` (`58fff7e`).
- CI do GitHub **verde nos 3 jobs** ([run 48161239433](https://github.com/Aryanaassis/prismagame/actions/runs/48161239433)): T-105 (PostgreSQL real), T-302 (Redis/BullMQ real), T-305 (imagem e Compose) e T-501 cumpridas (`fe626c6`).
- **Spec 001 concluída**: tasks e plano em DONE. Os 4 critérios de saída da Fase I (Manifesto Cap. VI) têm evidência; a aceitação formal da Alfa é do PO. Única pendência: T-006 (trocar as chaves Pixellab e Brave e renomear a variável), ação do PO.
- Em observação: falha intermitente da suíte do servidor (RT01-3), sem reprodução desde então, inclusive na CI. Pendente reportar ao repositório do Gaunlet: as aspas do `ci.mjs` e as limitações do A1/S1.

## 2026-12-08 — Arqueologia ao vivo: causa do 404 e estudo 19 (interface)

- O servidor do workspace "Prismma Game" foi ligado: `npm ci` em `Firebase_Arqueologia/` e `next dev` em `:9003`, que reproduz o 404 histórico.
- **Causa do 404:** a pasta `app/` criada na raiz em 04/10/2025 tem prioridade sobre `src/app/` no Next e não tem `page.tsx`. Os commits do erro ("PageNotFoundError…", "Aparentemente a pagina inicial sumiu") são os mesmos que a criaram. Uma cópia sem ela (`Firebase_Arqueologia/_vivo/`, fora do git) serve o jogo em `:9004`.
- **Estudo 19** (`docs/study/19-interface-arqueologia-ao-vivo.md`), a pedido do PO: leitura de ~2.500 linhas de interface e visita ao vivo em desktop e a 390 px. São 18 achados, entre eles:
  - arrastar sobre os hexes não move o mapa;
  - a roda faz zoom e rola a página ao mesmo tempo;
  - o tempo prometido mentia (126 s × 50 s), porque o cliente e o servidor usavam fórmulas diferentes;
  - o mapa vem por último no celular, numa página de 2.329 px.
  Propostas P1–P13 contra o Manifesto Cap. III, sugestão de spec 004 ("Cockpit do `/play`") e 4 perguntas ao PO, entre elas a orientação dos hexes (*flat-top*, cânone antigo, × *pointy-top*, no `/play`).
- Precaução: o `.env` da cópia (chave Gemini) foi desligado antes da visita, porque cada ação do jogo antigo chama o Gemini duas vezes.
- Correção minha antes de publicar: eu tinha escrito que a regra `body { background: #0b1020 }` sobrepunha o tema do `/play`. É falso: a classe `bg-background` do `<body>` vence pela especificidade, e a regra é só resto morto.

## 2026-12-08 — Estudo 20: jogabilidade, funções e conteúdo da arqueologia

- A pedido do PO, aprofundamento do estudo 19: leitura integral do motor (`events.ts`), da ação de servidor, do gerador, do loot, dos diálogos e do admin; análise por script de todo o conteúdo e do mapa salvo; cada ação jogada ao vivo na cópia `_vivo`, com o resultado conferido no JSON. O personagem foi posicionado pelo JSON da cópia, restaurado ao fim.
- Achados principais:
  - das 8 ações, só viajar e criar item funcionam como prometem; caçar e explorar não fazem nada; coletar não sobe skill;
  - o mapa tem 0 criaturas, então a única quest é impossível;
  - 2 de 3 receitas são inalcançáveis, porque a skill exigida só sobe com a própria receita;
  - vender ao NPC cria moeda (medido: +10 na massa monetária);
  - o servidor não valida nada.
- Propostas: três regras de engenharia para as specs da Fase II (alcançabilidade verificada, conservação de moeda, mundo vivo); matriz de aproveitamento de formatos (criatura, loot, POI, quest, receita, mercador, inspeção); 4 perguntas ao PO, com a recomendação de começar a Fase II pela Forja.
- Respostas do PO ao estudo 20: Forja primeiro (DEC-47); três regras de engenharia para conteúdo (DEC-48); quests e POIs na Fase II (DEC-49); conteúdo antigo reaproveitado (DEC-50). Servidores arqueológicos (`:9003` e `:9004`) desligados.
- Respostas do PO ao estudo 19: hexágono deitado (DEC-51), destaque âmbar (DEC-52), Playfair Display + PT Sans (DEC-53), spec 004 antes da Forja (DEC-54).

## 2026-12-08 — Spec 004 (Cockpit do `/play`): aberta, incremento 1 concluído

- Spec, plano e tarefas em `.specify/specs/004-cockpit-do-play/`: 17 requisitos em 6 incrementos (hexágono deitado; tema e fontes; câmera; Ações Ativas e notificações; anatomia mobile first; Inventário, Skills e Jornada Inaugural). Quatro questões com valor provisório: raio de visão 12, zoom de 0,5× a 2,5×, diário de 50 entradas com notificação de 4 s, diário só da sessão.
- Incremento 1 (DEC-51): `hex-layout.ts` passa a ser *flat-top*, com `pixelToAxial` (arredondamento cúbico), que a câmera vai usar. Feito em TDD (vermelho com 5 falhas, depois verde). Os mapas do `/play` e do `/editor` mudaram sem tocar nos componentes.
- Evidência: `npm run ci` PASS (51 suítes e 313 testes); catraca 64; prova ao vivo nos dois mapas.
- Achado: o retângulo de foco do navegador em volta do hexágono clicado (já existia) vai para a T-302.
- Ferramenta: a captura de tela do Chrome travou depois de algumas navegações e voltou depois de um clique na página. A verificação usou o DOM quando a imagem falhou.

## 2026-12-08 — Spec 004, incremento 2 (tema e fontes) concluído

- Tema escuro do Cap. III 1.2 com valores exatos, conferidos por teste contra `MANIFESTO_PALETTE`. O teste achou dois desvios antigos: o painel era #292929 (não #2a2a2a) e o "âmbar" `38 98% 63%` não era #ffae42. O primário deixou de ser o "dusty teal" e virou âmbar (DEC-52).
- Os restos `--ui-*` e a regra `body` morta saíram (o erro do estudo 19 sobre essa regra já tinha sido corrigido).
- Mapas: o fundo azul-marinho (`bg-slate-900`), o rejunte e o anel de seleção amarelo vieram do tema antigo; agora usam as constantes do tema, e o anel âmbar passa 3:1 contra todos os terrenos.
- Fontes (DEC-53): Playfair Display nos títulos e PT Sans no texto, por `next/font`; ao vivo, nenhum recurso de outra origem. `lang="pt-BR"`.
- Evidência: `npm run ci` PASS (52 suítes e 318 testes); catraca 64. `next build` fica para a verificação final.

## 2026-12-08 — Spec 004, incremento 3 (câmera) concluído

- Câmera `{x, y, k}` e gestos em funções puras (`camera.ts`, `gesture.ts`); `MapViewport` e `useMapCamera` em `src/components/map/` são usados pelo `/play` e pelo `/editor`. O mapa deixou de encaixar tudo no `viewBox`: agora tem arrasto com limiar de 5 px, pinça, roda não passiva, teclado, botões + / − e "Centrar em mim", culling, LoD e tooltip. O tooltip sai da câmera (tela → mundo → hex), sem ouvinte por célula.
- Raio de visão do cliente passou de 6 para 12 (Q1, provisório).
- Bug achado ao vivo e reproduzido em teste: depois de zoom pela roda, o botão + caía em 1,4999… e o nível "perto" não ligava. Corrigido.
- Duas leituras falsas descartadas: o arrasto "de 80%" era só a leitura do DOM antes da renderização; a "roda que rola a página" era a ferramenta de rolagem do navegador, que não gera evento `wheel` (o evento real despachado é impedido e dá zoom).
- O Gauntlet barrou o primeiro corte (função de 173 linhas, complexidade 38). Foi dividido em hooks e componentes, sem declarar dívida.
- FR-006 revisado: não há arte de ícone de bioma para o mapa (Q5); o zoom de perto mostra as coordenadas.
- Evidência: `npm run ci` PASS; catraca 64; prova ao vivo no `/play` e no `/editor`. A pinça ficou provada só no jsdom.

## 2026-12-08 — Spec 004, incremento 4 (Ações Ativas e notificações) concluído

- Servidor: `activeJob.startedAt` (do `createdAt` do job) na memória e no PostgreSQL, pelo contrato. 431 testes; 98,94% das linhas e 93,67% dos ramos.
- Cliente: painel de Ações Ativas com barra e tempo restante; `journal.ts` traduz eventos do WebSocket em texto; notificações discretas (4 s, região viva educada) na conclusão e no cancelamento; diário da sessão com até 50 entradas.
- Achados: (1) o wrapper `ui/progress.tsx` engolia `value`, e nenhuma barra do site informava o valor ao leitor de tela. Corrigido. (2) Erro meu: o diário mostrava "woodcutting +1", porque supus que o id da skill era o nome e esqueci os décimos. Corrigido com teste; o mapa de nomes virou `skillLabel`. (3) O painel mais alto esticava o mapa quadrado e criava rolagem horizontal. Contido até o incremento 5.
- Prova ao vivo depois de reiniciar o servidor de dev: barra a 25%, notificação "+1 Madeira · Lenhador +0,1", diário com 6 entradas, sem rolagem horizontal.
- Evidência: `npm run ci` PASS (57 suítes e 359 testes); catraca 64.

## 2026-12-08 — Spec 004, incremento 5 (anatomia mobile first) concluído

- Cockpit de altura fixa: barra de status (nome, local "Montanha · Q 0, R 0", conexão, botão Conta no celular), mapa e painéis, barra inferior com Mapa, Inventário, Skills, Clã e Social (os dois últimos "em breve"). No celular uma tela por vez; no desktop tudo lado a lado. As telas só mudam a visibilidade.
- `formatCoord` e `locationText` foram para o `view-model` (puro); o diário e os mapas usam o mesmo formato.
- Prova ao vivo: desktop sem rolagem de página, com os botões de zoom visíveis. Celular numa janela *popup* de 398 × 544, medida por JavaScript: o `iframe` usado na arqueologia não serve aqui porque o próprio site manda `X-Frame-Options: DENY` (fica assim). Não há captura nessa largura.
- Bug evitado antes de acontecer: com o mapa escondido, o `ResizeObserver` mede 0 e a câmera pularia; agora a medida 0 é ignorada (teste primeiro).
- Evidência: `npm run ci` PASS; catraca 64 (a tipagem dos ícones subiu para 69 no primeiro corte e foi corrigida com `LucideIcon`).

## 2026-12-08 — DEC-55 (tela única) e incremento 5b

- Diretriz do PO: "tudo deve caber numa única tela, evite rolagens, só aceitaremos as absolutamente necessárias". Registrada como DEC-55, regra derivada 5 do `AGENTS.md` e FR-018 e SC-007 da spec 004.
- `/play`: o painel do desktop mostra uma tela por vez, com a mesma barra de 5 ícones do celular; Diário e Conta passaram para a barra de status; painéis compactos. `/editor`: a página tem a altura da janela; no celular, formulário e mapa (ou lista) se alternam.
- Achados: (1) 2 px de rolagem vinham do arredondamento do `100dvh` somado aos elementos invisíveis do Next; a tela agora é `fixed inset-0`. (2) Com a página fixa, um painel alto demais ficaria inalcançável; os painéis ganharam `overflow-y-auto` como rede de segurança, que não chega a rolar nas medições.
- Prova: medição por script em todas as telas e fases, a 1266 × 544 e 398 × 544. Página sem rolagem, nada cortado, nenhuma rolagem interna ativa.
- Rolagens que continuam permitidas, só dentro de uma área fixa e só se o conteúdo crescer: lista de itens do inventário, diário, tabela de itens e lista de auditoria do editor.

## 2026-12-08 — Spec 004, incremento 6 (Inventário, Skills e Jornada Inaugural)

- Três módulos puros com testes antes: `inventory-view` (filtro, ordenação, detalhe), `skills-view` (total / 700,0, próximo ponto) e `journey` (primeiro olhar, piscar do Inventário e depois das Skills, estado por personagem).
- Telas novas cabem no painel de uma tela por vez (DEC-55); a lista de itens e a de skills são as rolagens permitidas, dentro da própria área.
- Achado nos testes: a jornada é salva no navegador, então um teste vazava estado para o seguinte; a suíte antiga passou a limpar o `localStorage`.
- Aberta a Q6: ações e descrição do item esperam rotas e dados do servidor.
- Prova ao vivo com uma coleta de verdade (o ciclo inteiro da Jornada) e medição de tela única refeita: zero rolagem.

## 2026-12-08 — Spec 004 concluída (T-701)

- Portões: `npm run ci` PASS (61 suítes, 385 testes), catraca 64, cobertura do `game-client` 100% / 98,3% e do servidor 98,94% / 93,67%, `next build` verde.
- Prova ao vivo final em desktop e 398 × 544: arrasto, zoom, centrar, coleta com barra e notificação, barra inferior, Editor *flat-top*, tudo sem rolagem.
- Ficam com o PO: Q5 (arte de ícone de bioma no mapa) e Q6 (ações e descrição de item), além de T-006 e S-22 a S-24.
- Casos de borda revistos no fechamento: a notificação com a aba escondida sumia sem ser vista (corrigido, com teste); os demais ganharam teste ou já tinham.

## 2026-12-09 — Spec 005 (Lei da Forja), rascunho

- Aberta a primeira spec da Fase II (DEC-47): criar ferramentas com madeira e pedra, qualidade pelo Delta de Skill, ferramenta melhor coleta mais rápido.
- Achado nas fontes: o Cap. IV guarda o princípio (Delta de Skill) e a Adição 2.1 (+5 / +15), mas o texto da equação se perdeu na origem (`docs/conversa_anterior.txt`, linha 549). Sucesso, escala e equação da qualidade ficam como Q1 e Q2, com valores provisórios marcados.
- Dez questões ao PO (Q1–Q10). Implementação só depois da aprovação.

## 2026-12-09 — Spec 005 aprovada (DEC-56); incremento 1; DEC-57

- PO: "aprovado" (valores provisórios de Q1–Q10 valem até calibrar) e "vamos seguir o manifesto" sobre o zoom: o hexágono é a menor unidade; aproximar mostra o conteúdo do hexágono, afastar agrega (DEC-57). O mapa interno do projeto antigo fica fora.
- Incremento 1: regras puras da Forja (`quality.ts`, `craft.ts`), com testes antes e propriedades de monotonia; 100% de cobertura nos dois.
- Incremento 2: receitas no conteúdo (`alpha-4`), validador e alcançabilidade (DEC-48 regra 1); conteúdo com receita inalcançável não carrega. Achado: a picareta precisava de uma "ferramenta que acelera" no recurso (FR-008 esclarecido).

## 2026-12-09 — Spec 005, incrementos 3 a 6

- Incremento 3: pilhas do inventário por (item, qualidade); a qualidade vale na coleta (melhor ferramenta da etiqueta).
- Incremento 4: ação CRAFT no servidor (job guarda a receita do início e os insumos retirados; falha consome; cancelamento devolve; Obra-Prima vai à auditoria). Teste de conservação de itens (SC-004) com resolução repetida e concorrente.
- Incremento 5: aba Criar no Inventário, qualidade em texto, diário da criação. Achado ao vivo: o andamento sumia da aba Criar (corrigido, teste antes).
- Incremento 6: Editor de Receitas no `/editor` com auditoria (migração 012), validação do carregador e recusa da edição que deixa receita inalcançável. Fechado o risco do incremento 4: o Editor de Itens recusa peso que impediria entregar ou devolver uma criação em andamento. Achados ao vivo: abas do editor saíam da tela no celular; mensagem "servidor.:".

## 2026-12-09 — Spec 005 concluída (T-701) e Q11

- Portões: servidor 534 testes, 99,05% linhas / 93,95% ramos; `npm run ci` PASS (417); catraca 64; `next build` verde.
- Prova ao vivo em 390 × 544: falha de criação consome insumos; Martelo Excelente; qualidade na lista e no detalhe.
- Q11, decidida pelo PO seguindo a recomendação: velocidade de coleta por item (`toolSpeed`, conteúdo editável) × fator de qualidade. Machado e Picareta de Pedra ×1,15 (provisório). Ao vivo: madeira 5455 ms com o Primitivo, 4743 ms com o Machado de Pedra Comum, mesma skill.
- Achado anterior à spec: o teste do gateway WebSocket (RT01, UTF-8 inválido) falhou 2 vezes sob carga; não reproduziu em 18 tentativas depois. O teste passou a exigir o código de fechamento, para dizer o motivo se voltar.

## 2026-12-09 — Spec 006 (Lei da Espada), rascunho

- Próxima frente pela DEC-47 e pelo Cap. VI (Fase II: caçadas PvE por *timer*). Escolhida pelo agente, a pedido do PO ("sigo suas recomendações").
- Caçar é uma ação por *timer* no hexágono; o servidor simula os *ticks* com as fórmulas do Cap. IV 1.1 (acerto, dano, mitigação) e entrega material, skill e a vida que sobrou. Laço novo: criar arma → caçar → material → criar armadura.
- Achado: atributos e vida existem no esquema desde a migração 001, mas nenhuma regra os usa.
- Treze questões ao PO (Q1–Q13), com valores provisórios conferidos por conta (com 20 *ticks* a caçada inicial quase sempre terminaria em fuga; proposto 30). Implementação só depois da aprovação.

## 2026-12-09 — Spec 006, verificação (T-701), quase fechada

- Portões: servidor 643 testes, 99,08% linhas / 94,69% ramos; `npm run ci` PASS (435); Gauntlet 0 regressões; `next build` verde.
- Regressão da catraca: a contagem real era 64, mas o teto era 66, e duas fixtures de teste da spec 006 ficaram parciais sem ninguém ver. Fixtures completadas e teto baixado para 64.
- Defeito achado ao vivo e corrigido: a vida na barra ficava parada até a próxima leitura (depois de uma derrota, "Vida 1/100" por minutos) e a caça não reabria quando a vida voltava ao mínimo. Agora o servidor manda o ritmo (`msPerPoint`) e a hora em que dá para caçar de novo (`healthReadyAt`); o cliente deriva a vida e lê de novo nessa hora. Provado ao vivo: 31 → 35 em 24 s; caça reabriu sozinha com vida 30.
- Prova ao vivo no desktop: Martelo, Lança (Risco Alto → Baixo), vitórias, derrota, fuga, Gibão; com o Gibão o golpe do Javali cai de 6 para 5. Tela única: 0 px.
- Pendente: SC-005 em 390 px (a janela do Chrome nesta máquina não aceita redimensionar). Nova questão Q16 ao PO: o custo do primeiro laço (Lança 38%, Gibão 25% = 12 vitórias, cerca de 31 min de regeneração).

## 2026-12-09 — Spec 006 concluída (T-701): prova em 390 px

- Sem conseguir redimensionar a janela do Chrome, a prova em celular usou um Chrome separado com emulação de dispositivo (390×844 e 390×544) por depuração remota.
- Em 390×844: fluxo completo (caçar, relato, vida caindo e subindo sozinha, caça reaberta sozinha, Gibão, golpe do Javali de 6 para 5) e tela única medida em todos os estados.
- Achado com o PO: em 390×544 o mapa cai para 28 px durante a caçada e as notificações se empilham sobre o menu. Q16 reforçada: com a vida no mínimo (30), o Javali vence quase sempre.

## 2026-12-09 — Mapa em celular baixo corrigido

- Pedido do PO. No celular o painel do Mapa tinha a altura do conteúdo e o mapa ficava com o resto: em 390×544, 28 px durante a caçada. Agora o mapa guarda 45% da coluna e o painel rola por dentro.
- Medido com `ferramentas/celular.mjs` em seis aparelhos: 390×544 foi para 178 px; os aparelhos altos e o desktop ficaram como antes; nenhuma página rola.
- Fica com o PO: as notificações empilhadas cobrindo o menu no celular.

## 2026-12-09 — Spec 007: cockpit compacto e rpgístico

- Pedido do PO: interface mais compacta, minimalista e rpgística. A proposta foi para um canvas antes do código. O PO manteve Playfair Display (DEC-53), tirou as siglas dos hexágonos e pediu o mapa sem rejunte preto, contínuo, com textura (DEC-60).
- Não havia texturas de terreno autorizadas: as 7 da DEC-24 são pinturas de paisagem, e os sprites do protótipo ficam fora da IMM. Fiz texturas vetoriais próprias, uma por bioma, em coordenadas do mundo, para atravessarem os hexágonos sem emenda.
- Ações do hexágono viraram lista de comandos; o "já está ocupado" aparece uma vez só; Vida em barra fina; uma notificação por vez; inventário em espaços; `WEAPON` agora é "Arma".
- Em 390×844 o mapa foi de 394 para 421 px com o menu aberto, e de 328 para 352 caçando. Nenhuma página rola nos cinco tamanhos medidos.

## 2026-12-09 — Escala do mundo: 1 m por hexágono (DEC-61)

- O PO fixou a escala: cada hexágono mede 1 m, como a quadrícula de uma escavação; mundo de 1 × 1 km (~1,15 milhão de hexágonos), contínuo, com nível de detalhe pelo zoom; passo humano; camadas escaváveis; mundo persistente e alterável pelos jogadores.
- [Estudo 21](../../docs/study/21-mundo-de-1-metro.md): a superfície ainda cabe gravada inteira no PostgreSQL; as camadas nascem da semente e só o que muda é gravado. Nove perguntas ao PO e cinco specs propostas (008 a 012).
- Revisão no mesmo dia (DEC-62): em vez de estratos de 10 cm, duas camadas como mecânica de gênero inspirada no Necesse: chão + um objeto por hexágono, e dois níveis do mundo, superfície e caverna. O estudo 21 foi reescrito: os dois níveis cabem gravados inteiros (~2,3 milhões de hexágonos), e as specs propostas passam a ser 008 a 013.
- PO aprovou o estudo 21 com as propostas de Q1 a Q9 (DEC-63). Spec 008 (mundo de 1 m, chão + objeto, superfície + caverna) proposta. Medido: o gerador atual faz o raio 620 (1.155.061 hexágonos) em 14 s, com ~590 MB a mais de memória.

- Spec 008 aprovada (DEC-64) e concluída: mundo de raio 620 em dois níveis (2.310.122 hexágonos), objetos por bioma, caverna, passo de 714 ms, bloqueio por objeto sólido, coleta com alcance de 1 m. Carga em 103,5 s e viewport em 35 ms (PGlite). Ciclo da Alfa provado ao vivo, incluindo 122 m a pé até a Floresta. Corrigida a lentidão do adaptador em memória (cópia sob escrita dos hexágonos). Dois achados para o PO: nascimento longe da caça e texturas que parecem objetos.

- DEC-65: specs 009 a 013 seguem sem parada; as recomendações viram decisões provisórias. DEC-66: nascimento numa clareira de Floresta, (21, −122); fecha a Q14 da spec 006.

## 2026-12-09 — Spec 009 concluída: andar até um destino e descer à caverna

- Caminhada de até 40 m num único `move`: A* no servidor nos dois níveis, um job `MOVE` rearmado a cada passo, `ACTION_PROGRESS` por passo, mudar de destino a partir do passo em curso, `PATH_BLOCKED` quando um sólido aparece. 61 entradas de caverna (60 sorteadas + a mais próxima do nascimento); `characters.level` (migração 017).
- SC-001: A* de 40 m com mediana de 3,8 ms (máx. 14,7) no PGlite; a leitura da área leva 63 ms à parte.
- Prova ao vivo: 30 m em um `move` (32 passos, 8 árvores contornadas, nenhum passo em sólido); descer, coleta recusada com `WRONG_LEVEL`, andar na caverna e subir, pela API e pela tela em 390 × 844.
- Achados ao vivo, corrigidos com teste antes: a tela ficava com 404 px em 390 na caverna (coluna da grade sem mínimo 0); a faixa de andamento da caminhada media só até o fim do passo e dizia "concluindo…" no primeiro passo. Selo "Caverna" no mapa (FR-012).

## 2026-12-10 — Anotado do PO: portais vagantes (DEC-69)

- Entradas de dungeons, esconderijos e pontos de interesse como portais vagantes, só em regiões selvagens e sem influência dos jogadores. Região degradada, povoada ou industrializada perde os portais; restaurada ou terraformada, eles voltam.
- Depende da célula de Região (spec 012), da degradação por uso (DEC-34) e das construções (spec 011). Vira spec própria depois da 013.

## 2026-12-10 — Spec 010 concluída: coleta por objeto e renascimento

- A coleta lê o hexágono no nível do personagem: na caverna, minera-se a rocha ao lado e o hexágono abre. O domínio decide o objeto depois da coleta (Árvore → Toco, Arbusto → Arbusto colhido, Pedra, Rocha e Veio somem); a loja só confere o estoque e grava.
- Renascimento por processo do servidor a cada 10 s, em lotes de 500 com índice parcial (`hex_tiles.regrows_at`, migração 018); adiado se a árvore prenderia alguém. Toco volta a Árvore em 24 h; Arbusto colhido, em 8 h (DEC-35). Pedra e minério esperam a spec de prospecção (DEC-31).
- Verbo no conteúdo (Cortar, Colher, Quebrar, Minerar), no menu e no diário ("Cortou Árvore: +1 Madeira"); "Rebrota em ~N h" no menu; o editor recalcula a hora ao trocar o objeto.
- Achados: lote de 500 a 216 ms com um UPDATE por hexágono (agora 20 ms, num comando só); o mapa não via o renascimento (agora relê na hora); o verbo não aparecia no grupo do menu.

## 2026-12-10 — Spec 011 concluída: construir

- Ação `BUILD` pelo Fluxo de Ação (migração 019): os materiais saem no início, o job guarda a construção e o nível, e a conclusão confere o lugar de novo; se deixou de servir, cancela com `TARGET_BLOCKED` e devolve o material.
- Parede de madeira (sólida), Bancada (criação ×1,25 a até 1 m), Piso de madeira (troca o chão; custo 0,8) e Passagem (cava a rocha de baixo e liga os níveis). Parede e bancada se desmontam pela coleta da spec 010 (verbo "Desmontar"). Sem dono nem permissão até haver cidade (DEC-38, DEC-70).
- Cliente: grupo "Construir" recolhido no menu do hexágono, com materiais e tempo; desenhos de paliçada, bancada e passagem; textura de tábuas; diário e Ações Ativas.
- Achado: num hexágono que não aceita construção, o grupo mostrava quatro linhas desabilitadas e o menu rolava; agora some.

## 2026-12-10 — Spec 012 concluída: zoom Região e Continente

- Células de Região (raio 5) e Continente (raio 50) num ladrilhamento exato (fórmula de Sander Evers), no domínio e em SQL (`lod_cell`).
- `lod_counts` (migração 020): quantos hexágonos de cada chão e objetos de cada tipo por célula e nível, mantidos por gatilhos de instrução em `hex_tiles`. A carga do mundo com os gatilhos leva 1,4× a sem eles; os contadores batem com a recontagem do zero.
- `GET /v1/characters/:id/map?scale=region|continent`: as 217 células em volta, em 21 ms (Região) e 35 ms (Continente) de mediana no PGlite.
- Cliente: seletor Local, Região e Continente sobre o mapa; célula com a cor do chão predominante, o objeto mais comum e o ícone de entrada; o resumo ao tocar.
- Achados: tabelas de transição só no EXECUTE da própria função do gatilho; função SQL com subconsulta não é embutida (carga de 20 min); faixa de célula para usar a chave; cache por célula no adaptador de memória.

## 2026-12-10 — Spec 013 concluída: caça por área

- A área de caça é a célula de Região do personagem, no nível dele: a criatura está quando os biomas dela cobrem 10% da célula. Clareira na floresta mantém o lobo; mancha pequena não tem.
- A caverna ganhou o Morcego da Caverna (carne crua; cai até a socos) e a Aranha da Caverna (seda de aranha). Conteúdo `alpha-7`.
- O menu de caça diz a área ("Área: Floresta 70% · Colinas 23%"). Opções de caça em 6,3 ms de mediana.
- Fecha a sequência 008 a 013 do estudo 21.

## 2026-12-10 — Spec 014 concluída: portais vagantes

- Pedido do PO (DEC-69): entradas que vagueiam como luzes pelas regiões selvagens e somem quando a região é degradada; voltam quando ela se recupera. Mecânica de gênero, sem conteúdo de outro jogo.
- Nada guardado: o lugar de portal (6% das células de Região) e o tipo saem de um hash da célula; a posição sai da hora, andando entre pontos sorteados em trechos de 5 min. A célula é selvagem com até 4 marcas de jogadores (tocos, arbustos colhidos, construções, piso) e 60% de terra.
- Ação `EXPLORE` pelo Fluxo de Ação (migração 021): 5 s, a até 1 hexágono, uma vez por personagem e portal a cada 24 h (`portal_visits`). A conclusão recalcula o portal; se sumiu, cancela (`NO_PORTAL`). Esconderijo dá materiais; Ruína, carne e peles. Conteúdo `alpha-8`.
- Mundo da Alfa: 756 lugares, 459 selvagens hoje; viewport com portais em 30 ms de mediana (raio 12).
- Cliente: luz azulada no mapa local e na Região, grupo "Explorar" no menu, diário e Ações Ativas; a tela relê o viewport quando o portal anda.

## 2026-12-10 — Spec 015 concluída: prospecção e minério

- Fecha a pendência da DEC-31 e da DEC-68. O Veio dá Minério de Cobre (com picareta) e pedra; esgotado, vira "Veio esgotado", que volta a Veio em 180 dias pelo processo de renascimento da spec 010. Conteúdo `alpha-9`.
- Ação `PROSPECT` (migração 022): numa Rocha da caverna, com picareta, 12 s. A chance é 25% × (1 − achados / 5.000), com o contador do mundo travado na conclusão: o 1º veio pede 4 prospecções em média; o 4.900º, quase 200; depois do 5.000º, nenhum.
- Cliente: grupo "Prospectar" no menu da Rocha, diário "Achou um Veio!" ou "nada achado"; botões de coleta com o recurso quando o objeto dá mais de um; rebrota longa em dias.
- Fica para depois: fundição e o uso do minério (metalurgia); outros minérios; rendimento por densidade (DEC-36, spec de flora).

## 2026-12-10 — Spec 016 concluída: flora, densidade e renovação parcial

- Fecha a pendência da DEC-36 (com simulação) e aplica a DEC-35 ao estoque parcial. Conteúdo `alpha-10`.
- Coleta: rendimento × estoque / cheio, com a fração sorteada. Árvore (T90 24 h) e Arbusto (T90 8 h) colhidos pela metade voltam uma unidade por vez pela curva logística, pelo mesmo processo da spec 010; esgotados, seguem a spec 010.
- Cliente: "Cresce +1 em ~N" no objeto parcial.
- Fica para depois: sucessão de biomas (DEC-34); estação.

## 2026-12-10 — Spec 017 concluída: terraformação intencional

- Fecha a pendência da DEC-34: a mudança de bioma por efeito já existia (piso da spec 011, degradação da spec 014); faltava a de propósito. Conteúdo `alpha-11`, migração 023.
- Ação `TERRAFORM` no próprio hexágono: Reflorestar (Planície, Estepe, Savana, Ermo, Badlands → Floresta), 10 Frutas e 10 min por passo, 1.000 passos somados por todos no contador do mundo do hexágono: ~167 h de trabalho e 10.000 frutas.
- Cliente: grupo "Terraformar" com o custo; diário com o progresso e o bioma novo.

## 2026-12-10 — PostgreSQL nativo medido nesta máquina

- Com autorização do PO, PostgreSQL 16.6 portátil (binários da EDB, sem instalação) na pasta temporária da sessão, porta 55432.
- Os 48 testes de integração que só rodavam na CI (`TEST_DATABASE_URL`) passaram no banco nativo.
- `measure-world.mjs` aceita `MEASURE_DATABASE_URL`: viewport de raio 20 em 7,5 ms (mediana; 35,5 ms no PGlite), área de 40 m em 16,5 ms, A* 3,2 ms, carga do mundo em 61,7 s (specs 008 e 009).
- Push dos 9 commits locais para `origin/main` feito com autorização do PO.

## 2026-12-10 — Spec 018 concluída: masmorras instanciáveis

- Decisão do PO (DEC-77): instanciáveis, não editáveis, tudo lá dentro temporário; o resto provisório (DEC-78). Conteúdo `alpha-12`, migração 024.
- Cada entrada pela Ruína abre um nível próprio (−100 para baixo), gerado pela semente do job: disco de raio 8, paredes, pilares, 3 baús com minério e seda, aranhas e morcegos. Sair pela saída ou vencer o prazo de 2 h devolve o personagem à entrada e apaga o nível; o inventário sai com ele.
- No PostgreSQL nativo, abrir leva 8,3 ms e fechar 5,9 ms.

## 2026-12-10 — Spec 020 concluída: moeda e mercador

- O PO pediu foco em terminar o jogo e otimizar depois; a spec 019 fica em andamento. Decisões provisórias na DEC-81. Conteúdo `alpha-13`, migração 025.
- Saldo por personagem com livro-razão só acrescentado: cada mudança tem fonte, destino, motivo e job, e o saldo é gravado no mesmo comando. Em 2.000 negociações sorteadas, o saldo bate com a soma do livro-razão e nunca fica negativo.
- O Mercador da Orla, ao lado do nascimento, compra troféus de caça (a fonte de moeda do cânone) e vende ferramentas e armas básicas com estoque por hora. A taxa de 5% vale em toda transação. O estoque usa um contador por item (período × 1024 + vendidos), então a tabela não cresce.
- Ao vivo, com a conta do PO: martelo e lança, 6 javalis, peles e carne vendidas, Machado de Pedra comprado.
- Corrigido junto: o rótulo da ação em curso dizia "Coletando" na terraformação e na masmorra. A intermitência da suíte do cliente foi achada: os testes do editor levam de 0,7 a 5,2 s conforme a carga da máquina e estouravam o limite de 5 s. O orçamento desses testes subiu, sem retry.

## 2026-12-10 — Spec 021 concluída no código; spec 022 (clãs como alianças) começou; menus flutuantes; sem viagem instantânea

- O PO pediu clãs no estilo das alianças dos clássicos de estratégia por navegador (DEC-83, spec 022). Incremento I1 entregue: até 10 ranks por clã, com nome livre e permissões finas num inteiro (um bit cada). A ordem da lista é a hierarquia, e só se age sobre quem está abaixo. Migração 027: os três ranks da spec 021 viraram ids 0, 1 e 2.
- Direção do PO para a interface: no PC, as ações abrem num menu flutuante junto do mouse. Entregue na lista de membros do clã e no menu do hexágono no desktop (≥1024 px); no celular, o menu continua no painel.
- Decisão do PO (DEC-84): nenhuma viagem instantânea (só a pé, montaria ou veículo), mercados locais e commodities regionais. Spec 023 em rascunho, com perguntas ao PO. Os portais vagantes da spec 014 não transportam ninguém.
- Achado na prova ao vivo: ação de personagem sem conexão em tempo real é cancelada com OFFLINE, como desenhado. Os scripts de prova agora abrem o WebSocket.

## 2026-12-10 — Spec 024 (geografia com lógica): clima por causa, rios que descem, mundo novo

- O PO pediu biomas com lógica para o comércio regional funcionar (spec 024; DEC-85 permite recriar o mundo). O gerador agora calcula causas em vez de sortear: a drenagem enche as depressões e todo hex de terra escoa até o mar; o vento de oeste ou de leste, conforme a latitude, carrega umidade do mar; a serra força a chuva e deixa sombra seca atrás; a altitude esfria; a beira do rio é mais úmida. As propriedades valem nas 20 sementes da prova.
- A pré-visualização (`server/scripts/world-preview.mjs`) desenha uma semente como PNG com as cores do cliente. Ela mostrou três defeitos que os testes não pegavam: faixas retas de clima onde o vento trocava de lado, rios em linha reta na planície e um anel de deserto na costa. As causas eram vento binário, desempate por índice e altitude esfriando em linha reta. As três foram corrigidas.
- Medido no mundo inteiro: 26,0 s / 542 MB → 15,3 s / 286 MB. O perfil apontou a normalização por posto, que ordenava com comparador. Os 30 biomas aparecem. O nascimento e o mercador foram para uma floresta nova em (−11, −220).

## 2026-12-10 — Spec 025 (placas tectônicas, deriva e relevo erodido): mundo novo

- O PO pediu, vendo as prévias: placas antes do continente e deriva continental; água a 50%; mais deriva e placas mais fragmentadas; os dois polos frios; montanhas recortadas como relevo dissecado; mais erosão; neve e biomas sem formas ovais de ruído; montanhas mais altas (DEC-86).
- O relevo nasce de uma simulação de placas numa grade grossa fixa (o mesmo mapa em qualquer raio). A deriva longa juntava tudo de novo: a crosta se perdia ou se empilhava na borda. Fechar a grade num toro e rodar a deriva em 4 fases (placas redesenhadas a cada fase) deu de 2 a 4 continentes em 5 de 6 sementes.
- Os rios escavam o relevo em 4 rodadas, nunca abaixo do mar (sem esse limite, cada vale virava fiorde). A neve segue o relevo porque a temperatura passou a vir do sol e da altitude; os biomas estranhos valem por sub-bacia. No posto, os empates se desfaziam pela ordem dos índices, e um limiar cortaria a bacia em linha reta: a bacia inteira fica com o posto da sua âncora.
- Geração do mundo inteiro: 15 s (spec 024) → ~25 s, só uma vez por mundo. O nascimento e o Mercador da Orla foram para a floresta em (20, 16) e (20, 18).

## 2026-12-10 — Spec 022 I2: recrutamento, página pública e texto interno

- Clã aberto ou fechado; candidatura (uma por personagem, recado de até 200 caracteres); quem tem "aceitar candidaturas" aceita ou recusa pelo menu flutuante; entrar por qualquer caminho apaga a candidatura (DEC-87).
- Página pública `GET /v1/clans/:id` e lista `GET /v1/clans?page=`; texto interno só para os membros; migração 028 aplicada no `prismma_live`.
- Portões: servidor 1.047 testes (99,69% linhas / 93,32% ramos, com PostgreSQL 16.6 nativo), cliente 519 testes, Gauntlet PASS, ratchet 64, `validate.mjs` PASS, `next build` sem erros. Prova ao vivo: migração 028 verificada no servidor ao vivo (porta 8080); fluxo completo de clã pendente da tarefa 2 (`grant-coins.ts`) para dar 100 moedas à conta de teste.

## 2026-12-10 — Tarefa 2: CLI `grant-coins` e prova ao vivo dos clãs

- Criado `server/src/main/grant-coins.ts` + `server/src/application/dev-coins.ts` + migração `029_dev_grant_coins.sql` (DEC-88): exige `--confirm` e `--operator`, credita moedas pelo livro-razão (`DEV_GRANT`) e audita em `admin_audit`.
- Prova ao vivo concluída em `prismma_live` (porta 8080) com duas contas de teste (`ClaProvaA` e `ClaProvaB`): crédito de 200 moedas, fundação do clã, abertura de recrutamento, texto interno, listagem pública, candidatura, aceite e limpeza final.

## 2026-12-10 — Spec 022 I3: circulares do clã

- Migração `030_clan_circulars.sql`: tabela `clan_circulars` com `author_name` preservado mesmo se o autor sair; podadas às 50 mais novas por clã.
- Comando `POST /v1/characters/:id/clan/circular` (permissão `CIRCULAR`, até 1.000 caracteres); gera evento `CLAN_CHANGED` (`CIRCULAR`) para todos os membros e aparece na aba **Circulares** da Tela de Clã.
- Portões: contrato memória + PGlite, casos de uso, HTTP, cliente, Gauntlet PASS e ratchet 64/64.

## 2026-12-10 — Spec 022 I4: tesouraria e manutenção semanal

- Migração `031_clan_treasury.sql`: colunas `clans.treasury`, `clans.arrears`, `clans.last_upkeep_week`, tabela `clan_treasury_ledger` e ação `CLAN_TREASURY` em `admin_audit`.
- Comandos `POST /v1/characters/:id/clan/deposit` e `withdraw-treasury` (permissão `TREASURY`) lançam no livro-razão e na trilha na mesma transação; manutenção semanal (20 moedas por membro, domingos 00:00 UTC) roda no processo periódico em `runtime.ts`, idempotente por semana. Sem saldo, o clã entra em atraso (`CLAN_IN_ARREARS`) e não pode convidar, aceitar candidaturas nem sacar até um depósito cobrir a dívida.
- SC-003 provado: em 2.000 movimentos sorteados (depósito, saque e manutenção), a soma dos saldos de personagens e tesouraria fecha exatamente com o livro-razão e o extrato. Aba **Tesouraria** adicionada na Tela de Clã.

## 2026-12-10 — Spec 022 I5: diplomacia e o clã no mapa

- Migração `032_clan_diplomacy.sql`: tabela `clan_relations` (par ordenado `clan_a < clan_b`) e ação `CLAN_DIPLOMACY` em `admin_audit`.
- Comandos `diplomacy` (propor Aliança/Pacto ou declarar Hostil unilateral), `diplomacy-accept` e `diplomacy-end` (permissão `DIPLOMACY`, teto de 10 alianças).
- Viewport (`GET /v1/characters/:id/viewport`) passa a devolver `characters` visíveis no raio com `clanTag` e `relation` (`OWN`, `ALLY`, `NAP`, `HOSTILE`, `NEUTRAL`), desenhados no `HexMap` nas cores da DEC-83. Aba **Diplomacia** adicionada na Tela de Clã.

## 2026-12-10 — Spec 022 concluída (I6: pontos e ranking; SC-004 medido)

- Migração `033_rankings.sql`: tabelas materializadas `character_rankings` e `clan_rankings` + `characters.buildings_count`; processo periódico em `runtime.ts` recalcula a cada 10 min em lote SQL.
- Rotas `GET /v1/rankings/clans?page=` e `GET /v1/rankings/characters?page=` + métodos no cliente `api.ts`.
- **SC-004 medido no PostgreSQL 16.6 nativo** (10.000 personagens com skills + 50 clãs): **492,8 ms** mediana (441,3 / 492,8 / 626,4 ms), abaixo do orçamento de 1.000 ms. Spec 022 fechada (I1–I6).

## 2026-12-10 — Spec 019 concluída: carga realista (100/200/400) e perfil CPU/memória

- Orçamentos por rota definidos em `server/load-budgets.json`, carga em degraus em `server/scripts/load.mjs` e resumo de perfil em `server/scripts/cpu-summary.mjs`.
- Medido no PostgreSQL 16.6 nativo (`serve-measure.mjs`): 100 jogadores (124,8 req/s, HTTP p95 1.188 ms), 200 (229,2 req/s, p95 1.424 ms), 400 (134,0 req/s, p95 9.111 ms). Pico de memória (incluindo carga inicial do mundo): RSS 825,3 MB, Heap 273,1 MB.
- Diagnóstico (DEC-79): Node ficou **79,8% ocioso** (event loop p95 13,9 ms); o gargalo é contenção do pool PG (espera p95 1.381 ms em 20 conexões) e `GET viewport` (p95 1.840 → 9.765 ms, com 2 consultas paralelas e sem índice espacial em `characters`). Tabela completa e top 10 funções em `.specify/specs/019-carga-realista/spec.md`.

## 2026-12-10 — Spec 023 concluída: commodities regionais e mercados locais (DEC-89)

- Respostas do PO registradas em `DEC-89`: 12 commodities específicas por bioma ligadas a armas, ferramentas, armaduras, poções e comidas; mercado de jogadores local por povoado; imposto de importação ajustável pelo prefeito.
- Domínio puro `server/src/domain/commodities.ts` (escassez por distância, reação ao volume com decaimento temporal, imposto de importação e validação FR-002); SC-001 provado (arbitragem positiva a 50 hexágonos que converge com o volume).
- Conteúdo `alpha.json` ampliado com as 12 commodities e o `Mercador da Serra` (50 hexes da Orla); rota `GET /v1/characters/:id/markets/:merchantId` exige presença no local (`NOT_AT_LOCATION`, SC-002); cliente `protocol.ts` e `api.ts` atualizados. Portões verdes (`tsc`, Gauntlet PASS, ratchet 64/64).


## 2026-12-10 — II-5: dívida declarada do cliente zerada (tipagem 64 → 0, firebase/genkit removidos)

- Removido `firebase` (não utilizado) de `package.json` e substituído o código morto de `genkit` em `src/ai/` por stubs locais usando `zod`.
- Corrigidos todos os 64 erros de TypeScript do cliente legado; catraca (`ferramentas/tsc-baseline.json`) reduzida de 64 para **0**; `typescript.ignoreBuildErrors: true` removido de `next.config.ts`.
- Evidência: `tsc-ratchet` PASS (0/0), Gauntlet PASS (0 regressões), `validate.mjs` PASS (265 `.md`), Jest cliente 77/77 suítes (522/522 testes), `next build` verde com checagem de tipos ativa.


## 2026-12-10 — Spec 026 concluída: lagos como bioma (`LAKE`, `geo-v6-lakes`)

- `drainage()` em `server/src/domain/world-climate.ts` passa a expor `lakeDepth: Float64Array` (profundidade preenchida pelo *priority-flood* em depressões interiores de terra) e `detectLakes()`.
- `server/src/domain/world-gen.ts` adiciona o campo `lake` e avança `GENERATOR_VERSION` para `geo-v6-lakes`.
- `server/content/alpha.json` inclui o 31º bioma de superfície `LAKE` (`Lago`, `traversal: 'WATER'`, `moveCost: 1.2`) com regra para depressões interiores (`elevation: [0.46, 0.88]`, `lake: [0.12, 1]`, `seaLevel: 0.46` mantendo a água total em 30–50%).
- Cliente (`src/lib/game-client/biomes.ts`) atualizado com `LAKE` (`#236f9e`, sigla `Lg`, contraste WCAG validado).
- Evidência: `game-content.test.ts` (117/117, incluindo geração do mundo real de raio 620 com 31 biomas), `world-climate.test.ts` + `world-gen.test.ts` verdes, `biomes.test.ts` (5/5), Gauntlet PASS, `validate.mjs` PASS (267 `.md`).


## 2026-12-10 — Spec 027 concluída: transporte com montarias e veículos (DEC-84, DEC-90)

- Domínio puro `server/src/domain/transport.ts`: `effectiveTransport()` (no máximo 1 montaria ativa + 1 veículo ativo, sem empilhar duplicatas), `travelStepMs()` (piso de 100 ms, nunca teleporte), `effectiveCarryCapacity()` e `transportErrors()`.
- Conteúdo `server/content/alpha.json`: `pack-mule` (Mula de Carga, `0.9×`, +50 kg), `riding-horse` (Cavalo de Montaria, `0.6×`, +20 kg) e `wooden-cart` (Carroça de Madeira, `0.85×`, +120 kg) à venda no `Mercador da Orla` e `Mercador da Serra`.
- Integrado em `start-move.ts` (tempo do passo), `trade.ts` / `resolve-job.ts` (capacidade de carga na compra), `character-routes.ts` e `runtime.ts`.
- Evidência: `transport.test.ts` (7/7, incluindo SC-001: 100 kg recusados a pé e aceitos com Carroça viajando mais rápido), `server/npm run build` OK, Gauntlet PASS (0 regressões), `validate.mjs` PASS (269 `.md`).


## 2026-12-10 — Mundo ao vivo em `geo-v6-lakes` e entregáveis finais da Fase II (II-7, II-8, II-10)

- Mundo ao vivo (`prismma_live`) regenerado para `geo-v6-lakes` (2.310.122 hexes, 0 personagens deslocados); servidor reiniciado na porta `8080` e janela visível mantida logada na conta de teste fixa `viajante@prismma.local` (`Viajante`).
- **II-7 e II-8:** criado `server/scripts/phase2-balance-report.mjs` e gerado `.specify/wiki/phase2-readiness-report.md` (0 violações de conteúdo, 100% receitas/criaturas alcançáveis, tabela de transporte e arbitragem regional, conservação de moeda íntegra com diferença 0).
- **II-10:** criado CLI operacional `server/src/main/reset-characters.ts` (`--confirm --operator [--dry-run]`) com testes unitários (`reset-characters.test.ts`), pronto para quando o PO autorizar o wipe de encerramento da Fase II.


## 2026-12-11 — Spec 028 concluída: cockpit desktop (mapa 100% + HUD flutuante medieval tátil, DEC-91)

- Entregues `src/lib/game-client/desktop-shortcuts.ts` (atalhos `I`, `K`, `G`, `J`, `Esc`, `?` ignorando inputs e modificadores), `src/components/play/DesktopHud.tsx` (placa superior com vida, peso/montaria, moedas e ação em curso; dock flutuante central; diário compacto no canto inferior esquerdo; modal de ajuda) e tooltip de hover em `HexMap.tsx`.
- Adaptados `PlayScreen.tsx` e `OverviewMap.tsx` para mapa 100% full-bleed no desktop (`lg:`) com janela flutuante à direita recolhível, preservando o layout móvel intacto.
- Corrigidos dois achados durante a verificação: (1) textura do bioma `LAKE` ausente em `terrain-textures.ts` (regressão da spec 026); (2) janela flutuante direita sobrepunha o seletor `Local / Região / Continente` em `top-20` → ajustada para `top-28`.
- Evidência: 33/33 suítes (`play` e `game-client`, 241 testes) verdes, Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS, `next build` verde, e prova visual ao vivo em `1280 × 800` (`rolagemDaPagina === 0`, mapa `1280 × 800`, atalhos e gaveta verificados).


## 2026-12-11 — Spec 029 concluída: PvP direto e Protocolo de Prioridade (Fase III-1; DEC-92)

- Migração `035_pvp_sanctuary.sql` aplicada no `prismma_live`: `hex_tiles.sanctuary` (padrão `FALSE`, emenda DEC-38/42), `characters.last_pvp_at` (tick de 2 s, Manifesto IV 1.2) e motivo `PVP_LOOT` em `coin_ledger`.
- Domínio puro `server/src/domain/pvp.ts` (13/13 testes TDD) + caso de uso `server/src/application/pvp.ts` (travamento determinístico sem deadlock, Protocolo de Prioridade Art. 1.4 Regras 1–2 devolvendo `floor(qty / 2)` dos insumos comprometidos, derrota com 1 de vida, retorno ao spawn e transferência de 10% das moedas pelo livro-razão) + rota `POST /v1/characters/:characterId/pvp/attack`.
- Cliente integrado (`protocol.ts`, `api.ts`, `useGame.ts`, `journal.ts`, `view-model.ts`, `SidePanels.tsx`, `PlayScreen.tsx`): grupo **Combate PvP** no menu do hexágono com bloqueio para mesmo clã, Aliados e distância > 1 m, além de narração no Diário.
- Evidência: `pvp.test.ts` (13/13), `pvp-flow.test.ts` (5/5), contrato Memória + PGlite (171/171), `http-api.test.ts` (50/50), cliente Jest (242+ testes), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS, `next build` verde, e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 030 concluída: posse de hexágono e imposto semanal (Fase III-2; DEC-93)

- Migração `036_hex_ownership.sql` aplicada no `prismma_live`: `hex_tiles.owner_character_id`, `owner_clan_id`, `claimed_at`, `last_tax_week` (com índices parciais enxutos) e motivos `LAND_CLAIM` e `LAND_TAX` em `coin_ledger`.
- Domínio puro `server/src/domain/territory.ts` (6/6 testes TDD: fórmula canônica do Imposto Semanal do Manifesto IV 3.2, limites 5/25, zona de nascimento, água/caverna e proteção `canModifyTile`).
- Casos de uso `server/src/application/territory.ts` (`claimHex`, `abandonHex`, `collectLandTax`), proteção `TERRITORY_PROTECTED` em `start-build.ts` e rotas `POST /v1/characters/:id/territory/claim` e `/abandon`.
- Cliente integrado (`api.ts`, `useGame.ts`, `view-model.ts`, `SidePanels.tsx`, `PlayScreen.tsx`) com grupo **Território** no menu do hexágono atual.
- Evidência: `territory.test.ts` (6/6), `territory-flow.test.ts` (4/4), contrato Memória + PGlite (173/173), `http-api.test.ts` (51/51), cliente Jest (34/34 suítes, 259 testes), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (276 docs), `next build` verde, e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 031 concluída: guerra de clãs e Torres de Controle (Fase III-3; DEC-94)

- Migração `037_clan_wars.sql` aplicada no `prismma_live`: tabelas `clan_wars`, `control_towers` e tipo `WAR` em `clan_treasury_ledger`.
- Domínio puro `server/src/domain/war.ts` (4/4 testes TDD) + adaptadores `memory-wars.ts` e `pg-war-store.ts` + casos de uso `server/src/application/war.ts` (`declareWar`, `buildControlTower`, `attackControlTower`, `concludeWar`, `listClanWars`) e rotas `/war`, `/war/declare`, `/war/tower` e `/war/attack-tower`.
- Cliente atualizado (`api.ts`, `view-model.ts`, `useGame.test.tsx`).
- Evidência: `war.test.ts` (4/4), `war-flow.test.ts` (ciclo completo 50k → torre → destruição → conclusão → trégua 30 d), contrato Memória + PGlite (175/175), `http-api.test.ts` (52/52), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (278 docs) e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 032 concluída: cidades, Prefeito, eleições e impostos (Fase III-4; DEC-95)

- Migração `038_cities_governance.sql` aplicada no `prismma_live`: tabelas `cities`, `city_candidates`, `city_votes` (chave `(city_id, election_cycle, player_id)` garantindo 1 voto por conta `Player` no banco) e motivos `CITY_FOUND` e `MAYOR_FEE` em `coin_ledger`.
- Domínio puro `server/src/domain/city.ts` (4/4 testes TDD) + adaptadores `memory-cities.ts` e `pg-city-store.ts` + casos de uso `server/src/application/cities.ts` (`foundCity`, `runForMayor`, `voteMayor`, `concludeElection`, `setCityPolicy`, `listCities`) e rotas em `city-routes.ts`.
- Cliente atualizado (`api.ts`, `view-model.ts`, `useGame.test.tsx`).
- Evidência: `city.test.ts` (4/4), `city-flow.test.ts` (ciclo completo fundação → candidatura 10k → bloqueio de voto duplo por conta → eleição → Santuário), contrato Memória + PGlite (177/177), `http-api.test.ts` (53/53), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (280 docs) e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 033 concluída: mercado entre jogadores local por cidade (Fase III-5; DEC-96)

- Migração `039_p2p_market.sql` aplicada no `prismma_live`: tabela `market_orders` (índice parcial em ordens `OPEN` por cidade) e motivo `P2P_TRADE` em `coin_ledger`.
- Domínio puro `server/src/domain/p2p-market.ts` (3/3 testes TDD) + porta `p2p-market-ports.ts` + adaptadores `memory-p2p-market.ts` e `pg-p2p-market-store.ts` + casos de uso `server/src/application/p2p-market.ts` (`postSellOrder`, `buyOrder`, `cancelOrder`, `listCityOrders`) e rotas em `city-routes.ts`.
- Presença obrigatória na cidade (sem teleporte, `DEC-84`/`DEC-89`), custódia de itens na ordem, validação de carga com transporte e conservação exata no livro-razão aplicando `city.marketTaxPct`.
- Evidência: `p2p-market.test.ts` (3/3), `p2p-market-flow.test.ts` (ciclo completo), contrato Memória + PGlite (179/179), `http-api.test.ts` (54/54), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (282 docs) e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 034 concluída: Social e Chat Regional/Clã (Fase III-6; DEC-97)

- Migração `040_social_chat.sql` aplicada no `prismma_live`: tabela `chat_messages` com índices em `(channel_key, id DESC)` e `(author_id, sent_at DESC)`.
- Domínio puro `server/src/domain/chat.ts` (3/3 testes TDD) + porta `chat-ports.ts` + adaptadores `memory-chat.ts` e `pg-chat-store.ts` (poda automática para 100 mensagens/canal) + casos de uso `server/src/application/chat.ts` e rotas `GET/POST /v1/characters/:id/chat` em `chat-routes.ts`.
- Cliente: criada `SocialScreen.tsx` e habilitada a aba **Social** em `Cockpit.tsx`, `DesktopHud.tsx` e `PlayScreen.tsx`.
- Evidência: `chat.test.ts` (3/3), `chat-flow.test.ts` (isolamento regional, anti-flood 2 s, canal de clã), contrato Memória + PGlite (181/181), `http-api.test.ts` (55/55), `PlayScreen.test.tsx` + `useGame.test.tsx`, Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (284 docs) e prova ao vivo em `prismma_live` (`:8080`).


## 2026-12-11 — Spec 035 concluída: Jornada Inaugural fluida (Fase III-7; DEC-98)

- Estendida a máquina de estados pura `src/lib/game-client/journey.ts` (retrocompatível com o `localStorage` anterior) para 5 marcos orgânicos guiados pelos eventos do servidor (1. Coletar → 2. Inventário/Skills → 3. Forjar → 4. Caçar ou Negociar → 5. Social/Clã), com `currentJourneyStep` e `dismissJourney`.
- Adicionado suporte a pulsos de atenção (`data-attention`) no `DesktopDock` e criada a placa discreta dispensável `JourneyGuide` em `DesktopHud.tsx`, ligada em `useJourney.ts` e `PlayScreen.tsx`.
- Evidência: cliente Jest 34/34 suítes (260/260 testes), Gauntlet PASS (0 regressões), `tsc-ratchet` PASS (0/0), `validate.mjs` PASS (286 docs), `next build` verde e `rolagemDaPagina === 0` em `1280 × 800`.
## 2026-12-11 — Spec 036 concluída: Telas de Mundo (Fase III-8; DEC-99)

- Tipos `CityData`, `MarketOrderData`, `ClanWarData` no protocolo e na API; leituras e comandos novos em `useGame.ts`.
- Painéis `CitiesPanel`, `P2pMarketPanel` e `WarPanel`; abas Chat | Cidades | Mercado no Social e aba Guerra no Clã (tela única, DEC-55).
- Evidência: cliente Jest 37/37 suítes (270/270), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde.

## 2026-12-11 — Spec 037 concluída: Escala do Servidor (Fase III-9; DEC-100)

- Implementado `CachedIdentityUnitOfWork` (teto 10.000 entradas, TTL configurável `SESSION_CACHE_TTL_MS`, invalidação imediata em logout/erase/setRole), `viewportSnapshot` unificado em 1 consulta SQL preparada com `LIMIT 100` antes das junções de clã, `PG_POOL_MAX` configurável e `ENROLL_BATCH` em `load.mjs`.
- Medição antes × depois no PostgreSQL 16.6 nativo (2,31M hexes): 200 jog. 253 → 364 req/s (+44%), viewport p50 881 → 226 ms (3,9×), espera no pool p50 66 → 20 ms (3,2×); 400 jog. 134 → 313 req/s (2,3×), HTTP p95 9.111 → 2.816 ms (3,2×), 0 erros 5xx (antes 17), heap pico 273 → 120 MB (-56%).

## 2026-12-11 — Spec 038 concluída: Servidor Universal Multi-Core e Multi-Servidor (DEC-101)

- Criados `ClusterBus` (`localClusterBus`, `ipcClusterBus` e `redisClusterBus`), `pgAdvisoryLock` (eleição de líder sem SPOF para laços periódicos), `CachedGameQueries` (cache de catálogo com invalidação distribuída), suporte a `DATABASE_READ_URL`, `SERVER_ROLE=all|api|worker`, `WORKERS=auto|N` e launcher `server/src/main/cluster.ts`.
- Medido em 4 workers paralelos no PostgreSQL 16.6 nativo: 100 jog. 227,5 req/s, HTTP p95 436 ms (-17% sobre 1 worker), `POST move` p95 174 ms, 2.295/2.295 eventos entregues entre processos com 0 timeouts e 0 erros 5xx.

## 2026-12-11 — Spec 039 concluída: Overhaul de Performance na Janela, Movimentos Fluidos, VFX e QoL (DEC-102)

- Performance na janela: memoização de `HexMap` e `HexCell`, `useNow` condicional (0 re-renders/s ocioso) e dedupe de `setTip` no `onPointerMove` em `useMapCamera.ts`.
- Fluidez e VFX: deslizamento GPU de `PlayerMarker` (com halo suave) e `OtherPlayerMarker`, `WalkTrail` até o destino, e camada `FloatingEffects` (`vfx.ts`) para coleta, forja, moedas, skill e PvP.
- QoL: atalho `C` para Social, rótulos em PT-BR no `ActiveJobPill`, `HexHoverPill` com recursos e jogadores no hex, seletores por nome em `P2pMarketPanel` (+ filtro) e `WarPanel`.
- Evidência: Jest cliente 38/38 suítes (273/273), `tsc-ratchet` 0/0, Gauntlet PASS, auditoria visual ao vivo 1280×800 e 390×844 com `rolagemDaPagina === 0` em todas as telas.

## 2026-12-11 — Spec 040 concluída: Motor de Mapa em Canvas 2D (60 FPS; DEC-103)

- Substituído o mapa SVG (~469 polígonos com pattern/filter) por motor HTML5 `<canvas>` 2D HiDPI (`canvas-terrain.ts`, `canvas-draw.ts`, `HexMap.tsx`) com camada estática pré-assada em offscreen canvas (1 `drawImage` por quadro), câmera em `ref` via `requestAnimationFrame` (0 re-renders React ao arrastar/dar zoom) e hit-test O(1) por `pixelToAxial`.
- Medido no Chrome (`1280×800`): 0 nós SVG, 100 movimentos de arrasto em `18,8 ms` (`0,188 ms/movimento`), visual verificado em `previas/audit-canvas-map.png`. Jest cliente 38/38 (273/273), `tsc-ratchet` 0/0, Gauntlet PASS, `validate.mjs` PASS.

## 2026-12-11 — Spec 041 concluída: Movimentação Contínua, Path Trace (HoMM) e Câmera Suave (DEC-104)

- Servidor (`movement.ts`, `ports.ts`, `pg-game-queries.ts`): exposto `walkPath` (passos restantes do A*) no `ActiveJob`.
- Cliente (`walk-motion.ts`, `canvas-draw.ts`, `HexMap.tsx`, `PlayScreen.tsx`): interpolação contínua linear passo a passo a 60 FPS (emendando sem salto nem freada), câmera com follow exponencial suave, Path Trace real hexágono a hexágono, clique direito/duplo clique para andar direto e cache do bitmap por assinatura de terreno.
- Evidência: servidor 36/36, cliente 32/32, Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde.


## 2026-12-12 — Spec 042 concluída: Fauna Viva (Bestiário, IA e Renderização 60 FPS no Canvas; DEC-105)

- Expandido `server/content/alpha.json` para 14 espécies (Tiers 1–6) com comportamentos (`NEUTRAL`, `ELUSIVE`, `AGGRESSIVE`, `DEFENSIVE`, `TERRITORIAL`), loots e 4 receitas de equipamento alcançáveis (`wolf-fang-dagger`, `wolf-leather-armor`, `chitin-armor`, `frost-hide-armor`), com balanceamento de `swamp-basilisk` e `frost-wolf` validado por `game-content.test.ts` (117/117).
- Domínio puro `server/src/domain/fauna.ts` + simulador em memória por região ativa `server/src/adapters/fauna/fauna-world.ts` (0 escritas no PostgreSQL por passo, hibernação em 30 s, respeito a Santuário e `leashRadius`) ligados em `runtime.ts` e `character-routes.ts` (`viewport.fauna`).
- Cliente Canvas 2D (`canvas-draw.ts`, `HexMap.tsx`, `PlayScreen.tsx`, `useGame.ts`) renderiza fauna interpolada a 60 FPS com anéis por comportamento e tooltip no hover.
- Evidência: servidor Jest verde (incluindo `game-content.test.ts` 117/117, `fauna.test.ts`, `fauna-world.test.ts`), cliente Jest 81/81 (536/536), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde, e prova visual ao vivo no Chrome `1280×800` (`previas/audit-fauna.png`, `rolagemDaPagina === 0`, 42 criaturas ativas no viewport).

## 2026-12-12 — Spec 043 concluída: Biomas Reais da Terra (Estudo 23; DEC-106)

- Estudo [23-biomas-reais-da-terra.md](../../docs/study/23-biomas-reais-da-terra.md) auditou os 31 biomas de superfície e substituiu 1-para-1 os 10 biomas fantásticos/exagerados (`FLOATING_ISLANDS`, `CRYSTAL_CAVES`, `MUSHROOM_FOREST`, `FAELANDS`, `BONEYARD`, `HAUNTED_WOODS`, `ASHLANDS`, `OBSIDIAN_FIELDS`, `PETRIFIED_FOREST`, `WASTELAND`) por 10 biomas reais da Terra (`ALPINE_MEADOW`, `KARST`, `CLOUD_FOREST`, `BAMBOO_FOREST`, `SALT_FLATS`, `REDWOOD_FOREST`, `MOORLAND`, `BASALT_PLAINS`, `CHAPARRAL`, `SHRUBLAND`) respeitando as faixas climáticas de `world.rules`.
- Atualizados `server/content/alpha.json` (`biomes`, `world.rules`, `cave.floorFrom`, `terraforming`, `creatures`, `economy.commodities`), `src/lib/game-client/biomes.ts` (paleta natural WCAG + siglas únicas) e `src/lib/game-client/terrain-textures.ts`.
- Evidência: `game-content.test.ts` (117/117), `biomes.test.ts` + `terrain-textures.test.ts` (10/10), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS (304 docs), `next build` verde, e prova visual ao vivo (`previas/audit-biomes-earth.png`) exibindo mapa natural sem blocos roxos/rosa.

## 2026-12-12 — Spec 044 concluída: Mapa Rasterizado em Pirâmide (Dynmap/Pl3xmap) e Zoom Infinito com LoD de 3 px (DEC-107)

- Servidor: domínio puro `server/src/domain/map-tiles.ts` (projeção flat-top idêntica a `axialToPixel`, relevo noroeste estilo `mundo-1338-final.png`, downsampling 2×2 e PNG sem dependências), cache em memória `world-tile-cache.ts` (0 escritas no banco; `1,44 ms` por tile após aquecimento) e rotas `GET /v1/world/tiles/meta` e `GET /v1/world/tiles/:z/:x/:y.png` em `tile-routes.ts`.
- Cliente: zoom infinito (`WORLD_ZOOM_MIN = 0.01`) em `camera.ts`, controlador de pirâmide `raster-tiles.ts` com limiar exato de 3 px/hex (hexes completos `>= 16 px` → hexes individuais simplificados `3..16 px` sobre fundo raster → pirâmide raster `z=3..0` abaixo de 3 px) e camada vetorial clicável (posição, mercadores, portais, hover e `CellPanel` sob demanda) em `canvas-draw.ts`, `HexMap.tsx` e `PlayScreen.tsx`.
- Evidência: `map-tiles.test.ts` (2/2), `raster-tiles.test.ts` + `camera.test.ts` + `PlayScreen.test.tsx` (43/43), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS (306 docs), `next build` verde, e provas ao vivo em `previas/audit-lod-region.png` e `previas/audit-lod-continent.png`.

## 2026-12-12 — Spec 045 concluída: Construção Modular por Sub-Hexágono (Pisos Parciais & Paredes por Face; DEC-108)

- Migração `041_modular_build.sql` (`floor_type`, `floor_mask`, `wall_type`, `wall_mask` em `hex_tiles`), domínio puro `server/src/domain/modular-build.ts` (bitmasks de 6 bits para todas as 63 combinações de setores/faces, rotação 60°, escala proporcional de materiais/tempo, interpolação de custo do piso e colisão direcional por aresta `isEdgeBlocked`).
- Integrado no A* (`walk.ts`, `start-move.ts`), construção aditiva (`build.ts`, `start-build.ts`, `complete-build.ts`), adaptadores Memória/PostgreSQL e `POST /v1/characters/:id/actions/build` com `mask?: 1..63`.
- Cliente: `HexShapePicker.tsx` interativo (presets Inteiro/Metade/1 Face/Canto/Corredor, girar 60° e clique livre em cada setor/face), integrado em `SidePanels.tsx` e renderização de pisos parciais e paredes chanfradas com pilares de canto no Canvas 2D (`canvas-draw.ts`).
- Evidência: servidor 107/107 (`modular-build`, `build`, `build-flow`, `http-api`), cliente 57/57 (`HexShapePicker`, `PlayScreen`, `build-view`, `useGame`), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS (308 docs) e `next build` verde.


## 2026-12-12 — Spec 046 (Sistema de Magias; DEC-110)

- Entregue o Sistema de Magias completo: início com 0 magias, 6 Grimórios por bioma montados com Fragmentos dropados por criaturas mágicas (`forest-sprite`, `owlbear`, `rock-golem`, `swamp-basilisk`, `dune-scorpion`, `frost-wolf`), 3 Tomos de Área, 2 Magias Supremas, skill individual por magia em `character_spells.skill_value` compartilhando o teto global de `7000` (IMM-003) e dreno vital/atributos (temporários e permanentes) com 3 contramedidas (`Elixir de Sifão`, `Cálice de Âmbar`, `Selo de Preservação`).
- Migração `042_magic_system.sql`, adaptadores Memória e PostgreSQL (`pg-magic-store.ts`), rotas `/v1/characters/:id/magic/*` e tela `MagicScreen.tsx` no HUD (`M`).
- Portões: `magic.test.ts` + `magic-flow.test.ts` + `game-content.test.ts` (121/121 verdes), `MagicScreen.test.tsx` + `desktop-shortcuts.test.ts` (5/5 verdes), Gauntlet PASS (0 regressões), `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde.


## 2026-12-12 — Lore Canônico (DEC-111)

- Registrado o mito fundador canônico em `docs/lore.md` e `DEC-111` (a fuga dos deuses há 10 mil anos, as guerras de extermínio, os sobreviventes sem memória em cápsulas do tempo mágicas e o despertar causado pelo retorno dos deuses que perturbou magias dormentes).


## 2026-12-12 — Spec 047 (Alinhamento Canônico ao Lore; DEC-112)

- Aplicadas todas as prioridades do Estudo 24 em `server/content/alpha.json`, `server/src/domain/magic.ts` e `src/components/play/CharacterPicker.tsx`:
  - Goblins, Ogros e Urso-Coruja substituídos por fauna real da Terra (*Hiena das Estepes*, *Enxame Silvestre*, *Urso Pardo*, *Puma da Serra*) e criaturas/construtos despertos (*Eco Silvestre*, *Construto de Rocha*, *Sombra das Profundezas* nas cavernas/masmorras dropando `grimoire-frag-depths`).
  - `fey-dust` renomeado para `arcane-ash` (*Cinza Arcana*); adicionadas receitas craftáveis para `siphon-elixir`, `amber-chalice`, `preservation-seal` e `bear-claw-spear`.
  - Mercadores recontextualizados como *Relicário da Orla* e *Relicário da Serra*; portais renomeados para *Cápsula Rompida* e *Ruína Antiga* com loot de relíquias.
  - Descrições de Tomos/Supremas e prólogo de despertar na tela de seleção de personagem alinhados ao mito dos 10 mil anos.


## 2026-12-12 — Spec 048 (Mundo em Escala Planetária da Terra, 50 m/hex; DEC-113)

- Escalado o mundo para `worldMacroScale = 400` sobre o atlas tectônico/climático de raio `620` (`playableRadius = 248.000` hexes, diâmetro `24.800 km`, área `~400 milhões de km²`, `~184,5 bilhões` de hexes) com `hexMeters = 50` m/hex.
- Implementado `PlanetaryAtlas` O(1) (`server/src/domain/planetary-world.ts`) com distorção orgânica determinística e armazenamento de delta esparso (`tileFallback` em `memory-state.ts`, `memory-store.ts`, `memory-queries.ts`, `seed-from-content.ts`), mantendo memória baixa (`DEC-80`).
- Pirâmide rasterizada (`map-tiles.ts`, `world-tile-cache.ts`, `raster-tiles.ts`) escalada para `worldHalf = 12.288.000` e `z = 0..15`, com zoom infinito contínuo do planeta inteiro até hexatiles de 50 m e distâncias exibidas em metros/km no cliente (`HexMap.tsx`).

## 2026-12-12 — Retomada: o nascimento volta a ser validado no mundo planetário (spec 048; DEC-114)

- Achado: a spec 048 trocou o mundo pré-alocado por `tileFallback` (delta esparso) em `memorySeedFromContent`, e com isso `validateWorld` deixou de rodar no caminho planetário — um nascimento na água ou sob objeto sólido passava em silêncio, enquanto o loader PostgreSQL continuava recusando. `validatePlanetarySpawn` agora amostra o hexe do nascimento e a vizinhança pelo `PlanetaryAtlas` e aplica a mesma `validateWorld`.
- Dois testes do gerador (`timer-scheduler.test.ts`) mediam o caminho errado depois da 048 (`tiles: []`): passaram a usar `CLASSIC_ALPHA` (miniatura de raio 42 com `worldMacroScale: 1`), com o motivo comentado no apoio.
- O teste "Ranks" do `ClanScreen.test.tsx` estourava o limite de 5 s quando a suíte do cliente rodava inteira nesta máquina; recebeu orçamento de 20 s (a intermitência por carga já estava registrada no diário de 2026-12-10).
- Portões depois da correção: servidor `tsc` 0 erros e 1.103 testes verdes (69 pulados: PostgreSQL real fora do ar); cliente 544/544; Gauntlet PASS (0 regressões, 73 itens de baseline); `tsc-ratchet` 0/0; `validate.mjs` PASS (317 docs).

## 2026-12-14 — Auditoria do trabalho recente e magia na caçada

- Auditoria dos commits de 10 a 12/12 (specs 028 a 048): portões verdes; modo admin e auto-login confirmados só no servidor de desenvolvimento.
- Corrigido: o custo vital da magia era devolvido ao fim da caçada (a simulação partia da vida antes da cobrança) e a remoção do fragmento exigia qualidade Comum. Três testes novos em `hunt-flow.test.ts`.
- DEC-115 registrada (estava citada no código sem registro); trabalho pendente commitado (scripts de carga e medição, orçamentos, catálogo).
- Pendente: rodar os 69 testes de PostgreSQL real; o PO confirmar os números de balanceamento da magia.

## 2026-12-14 — Spec 049: correções graves das construções (Estudo 25; DEC-116)

- Corrigidos os 5 P0 do Estudo 25 e o A-03:
  - C-01: o passo da caminhada confere a parede nas duas faces (`lockTilePair`, uma ida ao banco);
  - C-02: desmontar faces de parede e setores de piso (ação `BUILD` com `dismantle`), com botão no seletor de formato; o PostgreSQL apaga o tipo quando a máscara zera;
  - C-03: a obra modular segue as regras de lugar da obra inteira;
  - C-04: posse conferida uma vez no início, nos dois níveis da passagem e de novo na conclusão;
  - C-05: a fauna respeita paredes por face e o Santuário;
  - A-03: o piso inteiro não troca mais o bioma.
- Evidência: servidor 1.154 testes (71 de PostgreSQL real rodados à parte: 70 verdes, 1 pulado, com `--testTimeout=60000`); cliente 549 testes; Gauntlet PASS; `validate.mjs` PASS; prova ao vivo no `prismma_live`.
- Medição do passo: 0,56 → 0,64 ms p50 (+0,08 ms, o mínimo para a correção).
- Achados: o banco `prismma_live` não existia mais nesta máquina e foi recriado vazio (conta de teste `viajante@prismma.local` recriada); os testes de PostgreSQL real precisam de `--testTimeout=60000` nesta máquina (cada teste recria o esquema com 43 migrações); a barra de ação do cliente pode ficar presa quando ações terminam em sequência muito rápida (releituras que chegam fora de ordem).
- Pendente: o PO confirmar os valores provisórios do desmonte (spec 049 Q1).

## 2026-12-14 — Spec 050: defeitos de alta severidade das construções (Estudo 25, Fase 2; DEC-117)

- Retomada da auditoria: corrigidos A-01, A-02, A-04 e A-05.1 (A-03 e A-05.2 já tinham saído na 049).
  - A-02: a parede sem formato vale as 6 faces (`wallMask = 63`); nenhuma obra nova cria o objeto `WALL_WOOD`. Custo, tempo e devolução iguais aos da parede antiga;
  - A-01: o menu cota a obra modular pelo que falta; o seletor mostra custo, tempo e motivo de cada formato; no próprio hexágono a parede inteira aponta para o Formato. O botão Formato continua com o hexágono completo, porque é por ele que se desmonta;
  - A-04: a assinatura da camada assada inclui `floorType`/`wallType` (hash só quando há camada) e a parede usa a paleta do material;
  - A-05.1: andar até hexágono com `wallMask = 63` é recusado com `BLOCKED` antes do A*.
- Evidência: servidor 1.225 testes com PostgreSQL real; cliente 558; `tsc` 0; Gauntlet PASS; `validate.mjs` PASS; prova ao vivo no `prismma_live`.
- Achados: a prova ao vivo exige o personagem conectado por WebSocket (sem ele a obra cancela com `OFFLINE`), com origem permitida `http://localhost:9002`; rodar a suíte do servidor por `npx jest` sem `--experimental-vm-modules` derruba as 5 suítes de PGlite (use `npm test`).
- Pendente: Fase 3 do Estudo 25 (conteúdo P2: pedra, portão, prévia no mapa, menu nas masmorras); o PO revisar a DEC-117.
- PO, 2026-12-14: confirmou a Q1 da spec 049 (valores do desmonte; DEC-118), autorizou a Fase 3 e o push.

## 2026-12-14 — Spec 051: lacunas de conteúdo das construções (Estudo 25, Fase 3; DEC-119)

- Parede de pedra (6 pedras, 12 s) e piso de pedra (4 pedras, 8 s, `moveCost` 0,75), valores provisórios, sobre a obra modular já existente; o cliente ganhou nome, cor e textura do `FLOOR_STONE`.
- Prévia translúcida da obra no mapa com o seletor aberto: módulo `build-preview.ts` fora do React; o Canvas desenha por cima da camada assada, sem refazê-la, e só anima enquanto o seletor está aberto.
- Na masmorra, o menu não oferece piso nem passagem.
- Evidência: servidor 1.225 testes com PostgreSQL real; cliente 563; `tsc` 0; Gauntlet PASS; prova ao vivo da parede e do piso de pedra no `prismma_live`.
- Achado: desmontar poucos bits de uma obra barata devolve 0 pela regra da DEC-118 (1 setor do piso de pedra → 0 pedra).
- Pendente com o PO: Q1 a Q4 da spec 051 (portão, baú, forja, cerco) e a revisão das DEC-117 e DEC-119.
- PO, 2026-12-14: respondeu as Q1 a Q4 da spec 051 (DEC-120): portão para dono e clã, fechado na guerra; baú de dono e clã com limite de peso; forja libera receitas novas; cerco só na guerra, com ferramentas, e reparo com material.

## 2026-12-14 — Spec 052: portão (DEC-120 Q1; DEC-121)

- Portão por face numa camada própria (`gate_type`/`gate_mask`, migração 043), sem dividir face com a parede; só em hexágono com dono (`NEEDS_TERRITORY`).
- Passam o personagem dono, o clã dono e o clã do personagem dono; para os outros, a face é parede no A*, no passo em curso e na recusa O(1). Sem dono, o portão abre; para a fauna, é sempre parede.
- A chave de quem anda (o clã) só é lida quando há portão na área ou no passo, então o caminho comum não paga leitura a mais.
- Cliente: o portão no menu Construir com seletor, custo e prévia; o mapa desenha duas folhas com fresta e dobradiças.
- Evidência: testes de domínio, obra, caminhada, fauna e contrato; cliente 567; prova ao vivo (o dono entra pelo portão, o estranho recebe `BLOCKED`). Na prova, 300 moedas de desenvolvimento foram creditadas à conta de teste pelo `grant-coins` (DEC-88) para a posse; a posse foi abandonada no fim.
- Próximos (DEC-120): baú, forja, cerco.


## 2026-12-16 — Spec 053: baú (DEC-120 Q2; DEC-122)

- Baú de madeira (`CHEST_WOOD`, 6 de madeira, 10 s) só em hexágono com dono; usam o baú o dono, o clã dono e o clã do dono (`CHEST_LOCKED` para os outros; sem dono, abre para todos). Capacidade de 100 kg; guardar e retirar instantâneos, a até 1 hexágono, na mesma transação (migração 044, `chest_items`). Desmonte só vazio e com a chave, no início e na conclusão.
- Cliente: **Abrir baú** no menu do hexágono, com painel de conteúdo, inventário, peso usado e capacidade.
- Evidência: servidor 1.189 testes verdes (PGlite) e 72/72 no PostgreSQL real com `--testTimeout=60000`; cliente 571; `tsc` 0 nos dois; Gauntlet PASS; `validate.mjs` PASS. Prova ao vivo no `prismma_live`: o Viajante guardou 3 madeiras (peso −3 kg, baú com 3 kg) e retirou 1; uma conta estranha ao lado recebeu `CHEST_LOCKED` ao abrir, guardar, retirar e desmontar; o dono, com itens no baú, recebeu `CHEST_NOT_EMPTY`. Para a posse, 150 moedas de desenvolvimento foram creditadas pelo `grant-coins` (DEC-88); o baú e a posse em (9, 22) ficaram no mundo.
- Achado: com o personagem em cima do baú, o ícone do baú fica coberto no mapa.
- Próximos (DEC-120): forja, cerco.

## 2026-12-16 — Spec 054: forja e fogueira (DEC-120 Q3; DEC-123)

- A receita ganhou a **estação** (`station`, migração 045): o objeto tem de estar a até 1 hexágono, no início (`NEEDS_STATION`) e na conclusão (cancela e devolve os insumos). Uma leitura da área só, e só quando há bancada ou estação.
- Conteúdo: Forja (8 pedras, 2 de madeira, martelo) e Fogueira (3 pedras, 2 de madeira); lingote de cobre na forja e carne assada na fogueira; os mercadores compram os dois. A alcançabilidade exige uma obra alcançável que coloque a estação. O editor de receitas grava a estação.
- Cliente: o cartão da receita mostra "na Forja"/"na Fogueira" sempre, e "Precisa de Forja ao lado." quando falta; o mapa desenha os dois objetos.
- Evidência: servidor 1.194 testes e 72/72 no PostgreSQL real; cliente 575; `tsc` 0; Gauntlet PASS; `validate.mjs` PASS. Prova ao vivo com a conta descartável `Ferreiro`: coletou, fez martelo e picareta, recebeu `NEEDS_STATION` sem forja, ergueu a forja e fundiu um lingote de cobre; ergueu a fogueira. A árvore, a pedra e o veio de apoio foram postos pelo editor de mapa (admin) e restaurados no fim; a forja e a fogueira ficaram em (21, 16) e (20, 17), ao lado do nascimento.
- Achados (fora do escopo): o modo admin (DEC-109) dá 500 no PostgreSQL, porque soma 50 de cada recurso (1.238 kg) e viola a carga máxima; o `DELETE /v1/admin/tiles` apaga o hexágono em vez de devolvê-lo ao gerado (deixa buraco). Com a Artesania de um personagem novo, a fundição tem ~26% de chance e a falha consome o minério (3 falhas seguidas na prova).
- Próximo (DEC-120): cerco.

## 2026-12-16 — Spec 055: carga coerente (meta do PO: eliminar incoerências; DEC-124)

- Achado: a carga tinha duas regras. Mercador, baú e mercado somavam o transporte (spec 027); coleta, criação, caçada, exploração e o CHECK do PostgreSQL usavam a base; a memória não conferia nada. A compra de 100 kg com a carroça (cenário da spec 027) quebrava a resolução no PostgreSQL, e o modo admin dava 500. A spec 027 não tinha nenhum teste de aplicação com transporte.
- Correção: `application/carry.ts` (capacidade efetiva, versão preguiçosa para o caminho quente, recusa ao tirar o transporte de quem está carregado); migração 046 sem o CHECK da base; leitura do personagem com a capacidade efetiva; modo admin dentro da capacidade.
- Evidência: servidor 1.201 testes e 73/73 no PostgreSQL real; Gauntlet PASS. Prova ao vivo: o modo admin ligou (200 kg de 200 kg); vender a carroça com 192 kg deu `OVERWEIGHT`; a compra concluiu com 195 kg (base 30 kg).
- Achado maior, para a spec 056: memória e PostgreSQL rodam mundos diferentes. O `prismma_live` guarda o mundo antigo inteiro (1,15 milhão de hexágonos, raio 620), que discorda do atlas planetário em 89% dos hexágonos perto do nascimento; o viewport do PostgreSQL não consulta o atlas, e as gravações não materializam hexágonos que só existem no atlas.

## 2026-12-16 — Spec 056: mundo planetário completo no PostgreSQL (DEC-125)

- Achado: memória e PostgreSQL rodavam mundos diferentes. O `prismma_live` guardava o mundo antigo (2,3 milhões de hexágonos, raio 620), que discordava do atlas em 89% dos hexágonos perto do nascimento; o viewport do PostgreSQL não consultava o atlas; `readArea` só usava o atlas sem nenhuma linha na área; gravar num hexágono só do atlas quebrava; o hexágono do atlas vinha sem recursos; o editor não o abria e "apagar" abria buraco; o Santuário da cidade só cobria o gravado; `main/index.ts` nem passava o atlas.
- Correção: hexágono = linha gravada ou amostra do atlas, nos dois adaptadores; materialização ao travar para mudar e ao gravar; leituras juntam hexágono a hexágono; carga e regeneração planetárias não gravam o mundo antigo, com `TRUNCATE`; migração 047 (`world_meta` com 0 hexágonos); atlas ligado em produção, cluster e medição. Suíte de contrato planetária (6 cenários) na memória e no PGlite.
- Medido (mesmo código e máquina): área do A* raio 40 de 41,7 para 6,3 ms; raio 8 de 6,3 para 3,0 ms; viewport raio 12 de 6,7 para 2,1 ms; tabela de 277 MB para 64 kB. Achado no caminho: o `DELETE` de milhões de linhas deixava a tabela inchada e a área do A* a 300 ms; virou `TRUNCATE`.
- Ao vivo: `prismma_live` regenerado (2.310.122 → 0 hexágonos, ninguém realocado); viewport 127/127 igual ao atlas; coleta numa árvore do atlas (5 → 4 de madeira); a tabela guarda 5 linhas. As obras de teste (baú, forja, fogueira) sumiram com a regeneração.
- Evidência: servidor 1.215 testes e 73/73 no PostgreSQL real; Gauntlet PASS.

## 2026-12-16 — Incoerências restantes do mundo planetário: zoom e barra de ação (spec 056, DEC-125)

- Zoom de Região e Continente no PostgreSQL: os contadores por gatilho (`lod_counts`) não viam o atlas, e o `TRUNCATE` da regeneração não os zerava, então o zoom mostrava o mundo antigo. Agora a contagem é o atlas por célula (cache LRU de 2.048 células) mais a troca pelo que está gravado; a regeneração zera `lod_counts` junto. Teste de contrato planetário (memória e PGlite) e teste da regeneração.
- Cliente: duas releituras do mundo em voo podiam responder fora de ordem, e a antiga prendia a barra de ação numa ação já concluída. Só a releitura mais recente grava (teste em `useGame.test.tsx`).
- Medido ao vivo (`prismma_live`, 217 células): Região mediana 26 ms; Continente mediana 36 ms, mas a 1ª leitura fria de cada área leva ~700 ms (amostra do atlas). Pendência: pré-calcular ou reduzir a amostra do Continente.
- Evidência: servidor 1.217 testes verdes (PGlite) e 77/77 no PostgreSQL real; cliente `src/hooks` 24/24; `tsc` 0; Gauntlet PASS.

## 2026-12-16 — Incoerências do cliente: página inicial e objeto sob o personagem

- A página inicial mandava "Entrar no Mundo" para o protótipo single-player `/game` (regras antigas, estado local), não para o jogo `/play`. Agora o botão leva ao `/play`; o `/game` continua acessível como "Protótipo antigo" (DEC-16); o atalho "Admin" do protótipo sem autenticação virou "Editor" (`/editor`, API de admin do servidor); saíram os números de vitrine ("20+ sprites").
- Mapa: o disco do personagem cobria o objeto do hexágono onde ele está (o baú sumia, achado da spec 053). O objeto reaparece como selo no canto do hexágono, por cima do personagem; índice por lista de hexágonos (WeakMap, sem varredura por quadro).
- Evidência: cliente 582/582; `tsc` 0; Gauntlet PASS (dívida 73 → 72).

## 2026-12-16 — Spec 057: cerco (DEC-120 Q4; DEC-126)

- Incoerência: a guerra de clãs existia, mas paredes e portões eram indestrutíveis. Agora cada face tem vida (madeira 100, pedra 300, portão 150); o golpe (picareta 20, martelo 12; relógio de 2 s do PvP) só vale em guerra ativa contra o clã do dono; a face golpeada cai quando o dano da camada chega à vida da face. O dono e o clã reparam com martelo, com material proporcional ao dano. Migração 048 (`wall_damage`, `gate_damage`); o mapa mostra rachaduras e o menu do hexágono ganhou o grupo **Cerco**.
- Prova ao vivo (`prismma_live`, contas de teste `sitiante-…`/`defensor-…`, papel de admin só durante a prova): golpe no aviso prévio → `NO_ACTIVE_WAR`; com o início **só desta guerra de teste** adiantado no banco, 5 golpes derrubaram a face NW (máscara 9 → 1), o golpe imediato deu `PVP_COOLDOWN`, o estranho recebeu `NOT_ALLOWED` ao reparar, o dono reparou o portão com 1 madeira e o atacante entrou pela brecha.
- Evidência: servidor 1.236 testes verdes com o PostgreSQL real; cliente 594; `tsc` 0; Gauntlet PASS; `validate.mjs` PASS.
- Achado: a cobertura do servidor está em 93,5% linhas e 84,4% ramos (portão: 95/90), por código antigo das specs 032 a 048 sem teste (rotas de cidade, magia e hexágono; `world-tile-cache`; `cached-queries`). O código novo tem 92–100%. Próxima frente.

## 2026-12-16 — Spec 058: relógio do mundo, e incoerências achadas na auditoria da cobertura (DEC-127)

- Auditando o código sem teste (cobertura do servidor em 93,5/84,4, abaixo do portão 95/90), achei regras que nenhum processo rodava: **guerras nunca terminavam**, **eleições nunca fechavam** e **a terra nunca pagava imposto**. O laço periódico agora roda `runWorldClock` (lotes de 100, trava de líder). O imposto passou a valer uma vez por semana, para o personagem (moedas) e para o clã (tesouraria, migração 049), com a taxa do prefeito da cidade; pagar não reescreve mais a data da reivindicação.
- Ponto flutuante cobrando moeda a mais: o imposto da terra (`ceil(50 × 1,10)` = 56) errava em 32 combinações e o preço de compra das commodities (`ceil(25 × 1,12)` = 29) em 153 preços de 2 a 5.000. Arredondamento único em `domain/money.ts`.
- Exclusão de conta (LGPD): a memória não fazia o que o PostgreSQL faz em cascata (ordens à venda, posse, prefeito, candidaturas, masmorras), e no PostgreSQL os hexágonos da masmorra do personagem apagado ficavam órfãos, quebrando o nível quando reaproveitado. Os dois adaptadores agora concordam (contrato). O mercado P2P recusa a compra de ordem sem vendedor, em vez de cobrar o comprador.
- Prova ao vivo: com o fim da guerra de teste da spec 057 adiantado, o servidor a encerrou sozinho em menos de 10 s.
- Evidência: servidor 1.253 testes verdes com o PostgreSQL real; `tsc` 0; Gauntlet PASS. Cobertura: 93,7/84,9 (sobe; ainda abaixo do portão).

## 2026-12-16 — Magia na transação do jogo (spec 046; DEC-128)

- Achado ao vivo: montar um grimório gastava os 3 fragmentos e **não gravava nada no banco**. O servidor caía num armazém de magia em memória quando não recebia um (o cluster e o servidor de medição não passavam), então o feitiço sumia ao reiniciar e os outros processos não o viam. Em produção, o armazém PostgreSQL gravava em transações próprias, fora da que gasta os fragmentos.
- Correção: a magia virou sub-armazém da transação do jogo (`store.magic`), nos dois adaptadores; o que a transação que falha escreveu some com ela (contrato na memória e no PGlite). A exclusão de conta apaga o perfil mágico também na memória.
- Prova ao vivo: o grimório montado aparece em `character_grimoires` e os feitiços em `character_spells`, com os fragmentos gastos na mesma transação.
- Evidência: servidor 1.260 testes verdes; `tsc` 0; Gauntlet PASS.

## 2026-12-16 — Dono da terra visível (spec 030 FR-005; DEC-129)

- Incoerência: a spec 030 pedia o dono no menu do hexágono, mas o viewport não trazia dono. O menu oferecia **Reivindicar** e **Abandonar** sempre, o mapa não mostrava posse e o cerco oferecia golpear a própria parede.
- Correção: o hexágono com dono traz `owner` (ids e nome ou `[TAG]`) nos dois adaptadores, e o viewport traz o clã de quem olha. O menu diz "Sua terra", "Terra do seu clã [TAG]" ou "Terra de X"; reivindicar só na terra livre, abandonar só na sua ou do clã; golpear só a terra de outros, reparar só a sua ou do clã. O mapa desenha uma borda tracejada na terra com dono.
- Medido: viewport raio 12, de ponta a ponta, 29,4 → 29,0 ms (mediana). Ao vivo, o forte da prova de cerco aparece como do clã para o Defensor e de outro para o Sitiante.

## 2026-12-16 — Torre de Controle visível e atacável (spec 031; DEC-130)

- Incoerência: a torre era erguida pelo painel de guerra, mas não aparecia no mapa e o cliente não tinha como atacá-la. Como a guerra se vence por pontos de torre destruída, nenhuma guerra podia ser vencida jogando.
- Correção: o viewport traz a torre (clã e vida) nos dois adaptadores; o mapa desenha a torre com barra de vida; o menu do hexágono mostra a vida e oferece **Atacar Torre de Controle** contra a de outro clã, ao alcance.
- Prova ao vivo: o Defensor ergueu a torre no forte (500/500); em guerra (início adiantado só desta guerra de teste), o Sitiante a atacou e o viewport passou a mostrar 480/500.

## 2026-12-16 — Mercado regional de verdade (spec 023 FR-004; DEC-131)

- Incoerência: a cotação regional das commodities (distância até a origem e imposto de importação, DEC-89) era calculada numa consulta que o cliente nunca chamava, e a troca cobrava o preço fixo do conteúdo. O mercado regional só existia no papel.
- Correção: `regionalEconomy` aplica a cotação aos preços das commodities de cada mercador ao subir o servidor; a troca, o catálogo do cliente e a consulta usam o mesmo número. O cliente marca a commodity importada na compra e calcula a taxa com a mesma tolerância de arredondamento do servidor.
- Efeito no conteúdo atual: a Serra paga 28 (era 24) pela madeira nobre e 20 (era 18) pelo sal marinho; os outros preços já coincidiam. Conferido ao vivo no catálogo.
- Nota: a máquina ficou suspensa ~1 h 45 min durante a suíte (atraso do laço de eventos de 6.313.601 ms no log do servidor); a suíte foi rodada de novo: 1.266 verdes.

## 2026-12-16 — Números do cerco vindos do servidor (spec 057; DEC-126)

- O cliente repetia a vida das faces numa constante própria; se a DEC-126 mudasse, o menu mostraria um número e o servidor usaria outro. O catálogo agora traz `siege.faceHealth` e `siege.toolDamage`, e o menu usa esses números (a constante do cliente fica só para servidor anterior).
- Na mesma linha (DEC-132): seis custos estavam escritos à mão nos botões do cliente (terra 200, torre 500, cidade 10.000, candidatura 10.000, guerra 50.000, clã 100). O catálogo agora traz `costs`, e os botões mostram o que o servidor cobra.

## 2026-12-16 — Pirâmide do mapa sem congelar o servidor (DEC-133)

- Achado: a primeira imagem do mapa construía um **segundo** atlas planetário (24 s) e rasterizava o mundo (5 s) de forma síncrona: quem primeiro afastava o mapa parava o laço de eventos de todos os jogadores por ~29 s, e o atlas ficava duas vezes na memória.
- Correção: o cache de imagens recebe o atlas que o servidor já constrói (produção, cluster e medição) e monta a pirâmide na subida.
- Medido ao vivo: primeira imagem do planeta de 28,7 s para 16 ms; subida do servidor em 25 s.
- Pendências menores registradas: o indicador "Admin ON" vive na memória do processo (some ao reiniciar; ferramenta de desenvolvimento); o zoom de Continente leva ~0,7 s na primeira leitura de cada área.

## 2026-12-16 — Terra do clã pela tesouraria (DEC-134) e teste do runtime

- Incoerência: reivindicar terra para o clã exigia a permissão de tesouraria, mas cobrava os 200 das moedas do personagem; a torre e o imposto do clã já saem da tesouraria. Agora a terra do clã também sai dela (extrato `LAND_CLAIM`, migração 050).
- Teste novo: o runtime inteiro em memória, pela HTTP, cobre as rotas que só ele registra (magia, modo admin, mapa rasterizado), que estavam com 8% a 19% de cobertura.
- Clã desfeito (DEC-135): na memória, a terra ficava no nome de um clã inexistente e as torres e guerras dele continuavam; o PostgreSQL soltava e apagava em cascata. A memória agora faz o mesmo; a sucessão do líder apagado ganhou contrato nos dois adaptadores. Também: testes de recusa da guerra e do cerco.

## 2026-12-16 — Portão de cobertura do servidor

- Testes novos sobre regras sem teste (runtime pela HTTP, rotas de ação, cidade e mercado, guerra, cerco, território, baú, chat, PvP, magia, obra, caminhada com transporte e piso parcial, conteúdo quebrado, fauna, masmorra com nível reaproveitado, contratos de ordem e de chaves do portão). Cobertura subiu de 93,5/84,4 para ~96,8/90 (linhas/ramos).
- Pendência menor (ferramenta de desenvolvimento): o modo admin enche a carga com recursos pesados antes de chegar aos fragmentos de grimório, então não serve para testar magia.
- Modo sandbox (DEC-109): enchia 50 de cada recurso em ordem até a carga acabar, deixando os últimos de fora (os fragmentos de grimório; reordenar só trocava quem ficava de fora, a madeira). Agora dá a mesma quantidade de cada recurso, a maior que caiba, e todos entram.

## 2026-12-17 — Auditoria das tabelas dos estudos (pedido do PO)

- Estudo 24 (lore): as 6 tabelas ganharam a coluna "Hoje (2026-12-17)", conferida contra `alpha.json` e `magic.ts`. Corrigida a contagem de biomas de superfície (31, não 30). Achado: o couro grosso e a pele de puma não tinham uso; o Relicário da Orla passa a comprá-los e uma regra testada garante que todo loot serve para algo (`DEC-136`).
- Estudos 22 (fauna), 23 (biomas) e 25 (construções): coluna "Hoje (2026-12-17)" conferida contra o conteúdo e o código. No 22, os números reais das 15 espécies (a proposta tinha vida e dano maiores) e os campos propostos que não existem (`resistances`, `ability`, `attackSpeedMs`, `ecology`). No 23, cores, siglas, custos e faixas dos 10 biomas novos batem. No 25, os 10 defeitos estão corrigidos no código.
- Estudos 20 e 21: no 20 (arqueologia do protótipo), coluna "No `/play` hoje" em 6 tabelas: 9 de 10 achados J resolvidos; seguem sem existir quests, moderação e o "adicionar hex na direção". No 21, as contas conferem (0,866 m², raio 620, 1.261 hexágonos, 714 ms) e o tamanho do mundo foi superado pelo planetário (raio efetivo 248.000).
- Estudos 15, 17, 18, 19 e arqueologia 01: colunas "Hoje" conferidas. No 15, as somas dos tempos batem (a agricultura não existe). No 17, a ecologia foi implementada de outro jeito (renascimento por objeto e passo logístico); sucessão por uso, populações e painel não existem; a tabela citava `WASTELAND`, removido. No 18, a equação foi recalculada e confere; **a calibração automática da capacidade (`DEC-37`/`40`/`41`) e a válvula (`DEC-39`) não estão implementadas**. Na arqueologia 01, hash e inventário reconferidos na cópia local; os itens em camadas (`DEC-19`) e as embarcações (`DEC-22`) não existem.

## 2026-12-17 — Incoerências do jogo: zoom, recusas, eleição, ranking e commodities (DEC-137 a DEC-140, spec 059)

- Zoom de Continente: a primeira leitura de uma área parava o servidor para todos. Medido em 217 células frias (`server/scripts/measure-lod-planetary.mjs`): leitura de 863 para 187 ms; maior parada do laço de ~1.000 para ~7 ms.
- Dezenas de recusas do servidor caíam em "Algo deu errado"; agora todas têm texto, e um teste reprova recusa nova sem texto. Servidor fora do ar na abertura: o cliente tenta de novo sozinho.
- Eleição: a tela pedia o id interno do candidato; agora mostra o Prefeito, o prazo e a lista de candidatos por nome. Ranking e página pública do clã (spec 022) ganharam tela.
- Commodities: 10 das 12 não tinham fonte e nenhuma entrava em receita. Cada uma nasce nos biomas de origem, entra em receita e é comprada nos dois Relicários. `prismma_live` regenerado (só havia personagens de teste; 28 hexágonos).
- Evidência: servidor 1.306 verdes na suíte inteira, com os 11 retratos do conteúdo antigo atualizados e verdes em seguida; PostgreSQL real 81; cliente 611; `tsc` 0; Gauntlet e `validate.mjs` PASS. `next build` não foi rodado (o `next dev` estava no ar) nem a cobertura do servidor.
- **Aberto, com o PO:** a calibração da capacidade (`DEC-37`/`DEC-40`) e a válvula (`DEC-39`) foram estudadas num mundo pequeno. No mundo planetário a demanda total é quase zero perto da produção, e a regra ao pé da letra levaria a terra ao piso (×0,25). Precisa valer por região, ou ser substituída.

## 2026-12-17 — Incoerências do jogo, segunda leva: magia, terra do clã, mercado vivo e importação (specs 060 a 062, DEC-141 a DEC-143)

- Magia: o servidor aceitava magia na caçada e a tela não a oferecia; o dreno de atributo não valia no combate; caçar não dava maestria e treinar não gastava fragmento. Uma lei só agora (`application/spellcraft.ts`), com a escolha no grupo Caçar.
- Terra do clã: o botão só reivindicava para o personagem, então ninguém erguia Torre de Controle. Agora há os dois. O extrato do clã nomeia guerra, compra e imposto de terra (mostrava `undefined`).
- Mercado: a troca de commodity ignorava o volume (o Relicário era moeda sem fim depois da spec 059). Preço unidade a unidade, com meia-vida de 1 h, e a cotação viva no menu.
- Cidade: imposto de importação do Prefeito (migração 051). Mercado entre jogadores: de fora da cidade, a tela diz para onde ir. Guerra: prazo, nomes e só clãs alheios como alvo.
- Evidência: servidor 1.407 verdes com PostgreSQL real e cobertura 98,4/90,5 antes da spec 062; depois dela, os testes afetados. Cliente 616. Provas ao vivo nas specs 060 e 061.

## 2026-12-17 — Diretriz do estudo profundo e estudo 26

- Diretriz do PO registrada (DEC-144): toda dúvida gera um estudo profundo. Regra 7 do `AGENTS.md` §0.
- [Estudo 26](../../docs/study/26-capacidade-no-mundo-planetario.md): a calibração da capacidade no mundo planetário, com o simulador `simulate-regional-capacity.mjs`. Global: planeta a ×0,25 em 27 dias. Por região: cidade a ×5 a ×25, selvagem a ×0,25. Sem calibração: nada colapsa com 5.000 jogadores numa cidade.
- **Correção:** a recomendação anterior ao PO (aplicar por região) estava errada, e a explicação dada invertia o sentido da DEC-40.
- Achados: a Pedra da superfície nunca volta (contra DEC-31 e DEC-35); a renovação tem teto de 50 objetos por segundo, calculado e não medido.
- Aberto, com o PO: Q1 (revogar DEC-37, 39 e 40) e Q2 (Pedra em 180 dias).

## 2026-12-17 — Spec 063: a pedra que volta

- O PO respondeu o estudo 26: calibração abandonada (DEC-145, revoga DEC-37, 39 e 40) e Pedra da superfície de volta em 180 dias (DEC-146).
- A Pedra quebrada vira Cascalho, que a obra limpa (`clearable`). Sem isso, quebrar a pedra deixaria de liberar o chão para construir.
- Evidência: servidor 1.419 testes com PostgreSQL real (1 pulado), 98,58% linhas e 90,79% ramos; cliente 617; `tsc` 0; Gauntlet PASS.
- Ao vivo, com conta de teste: Pedra (19, 16) quebrada em 10 golpes, Cascalho com volta em 180 dias, piso construído em cima, sem pedra por baixo. O hexágono foi devolvido ao estado original. O mundo não foi regenerado.
- Dúvida aberta, sem estudo: não se constrói no lugar de árvores e arbustos, porque o resto deles ocupa o hexágono.

## 2026-12-17 — Spec 064: clareiras

- Incoerência com o Manifesto Cap. I: nunca se construía onde havia árvore ou arbusto. [Estudo 27](../../docs/study/27-clareiras-na-floresta.md): em floresta, a chance de 19 m² livres era 0,0%; do nascimento, o terreno mais próximo ficava a 95 m.
- A obra limpa o Toco e o Arbusto colhido; desmontada a última obra, a natureza retoma o chão (DEC-147, provisória). A composição de desenvolvimento passa a montar o atlas uma vez só.
- Evidência: servidor 1.426 testes com PostgreSQL real (1 pulado), 98,58% linhas e 90,86% ramos; cliente, 447 das áreas do jogo; `tsc` 0; Gauntlet PASS.
- Ao vivo, com conta de teste: árvore (20, 15) derrubada em 10 golpes, piso sobre o toco, piso desmontado e toco de volta com 24 h. O hexágono foi devolvido ao estado original; o mundo não foi regenerado.

## 2026-12-17 — O jogo contra o Manifesto (specs 065 a 067)

- O PO confirmou as clareiras (DEC-147). Varredura dos seis capítulos do Manifesto contra o código: [estudo 28](../../docs/study/28-auditoria-do-manifesto.md), com 9 incoerências corrigidas.
- **065 (DEC-148):** o imposto da terra cobra o valor real; árvore nativa deixou de ser melhoria, e parede, piso e portão passaram a contar.
- **066 (DEC-149):** Câmara Municipal, voto e declaração de guerra presenciais, Santuário só com Prefeito eleito, despojos de guerra do vencedor, trilha de auditoria para posse, PvP e mercado. Migração 052.
- **067 (DEC-150):** leilão de terra em zona segura.
- Renascimento: até 20 lotes por passada (eram 500 objetos a cada 10 s no total). Nome de cidade único sem diferenciar maiúsculas também no PostgreSQL.
- Handoff §7: o roteiro dizia que fases já entregues não tinham começado; corrigido.
- Evidência: suíte completa do servidor com PostgreSQL real, 1.441 testes verdes e 7 falhas, com 98,40% de linhas e 90,67% de ramos. Três falhas eram um erro do teste novo do contrato e quatro eram tempo esgotado com a máquina carregada; os arquivos passaram isolados (259 testes). Depois da última correção (migração 053), só os testes afetados rodaram de novo. Cliente: 622.
- **A prova ao vivo pegou o que a memória não mostrou:** cobrir um lance dava erro 500, porque `LAND_REFUND` não cabia nos 10 caracteres da coluna. Migração 053 e um contrato que grava todos os motivos do livro-razão nos dois bancos.
- Ao vivo, com contas de teste: cidade fundada com Câmara, Santuário recusado sem eleição, voto recusado longe da Câmara, eleição, Santuário, leilão aberto, coberto e encerrado. A cidade e os hexágonos da prova foram apagados. Cópia do banco antes da migração: `prismma_live-antes-052.dump`, na pasta de rascunho.
- Aberto, com o PO: Q1 (guardar toda conversa de chat?) e Q2 (prazo da primeira eleição).

## 2026-12-17 — Respostas do PO ao estudo 28

- Primeira eleição da cidade em 3 dias, as seguintes em 30 (DEC-151).
- O chat segue com as 100 últimas mensagens por canal: emenda ao Manifesto V 1.2 (DEC-152).

## 2026-12-17 — Agricultura e alimentação (specs 068 e 069)

- [Estudo 29](../../docs/study/29-agricultura.md), com a conta em `simulate-farming.mjs`: comida não servia para nada; um hexágono de trigo sustenta cerca de 3,6 pessoas.
- Plantar, crescer, colher e abandonar usam os motores que já existiam (obra, renascimento, coleta e retomada pela natureza). Comer é novo: migração 054.
- Incoerências corrigidas no caminho: qualquer um desmontava pela coleta a bancada alheia em terra com dono; o mapa não redesenhava quando um objeto virava outro com a mesma inicial (Pedra e Cascalho).
- Quem já tinha personagem recebe a skill que uma coleta passou a exigir (Agricultura), na carga do conteúdo.
- Evidência: servidor 1.471 testes com PostgreSQL real (1 pulado), 98,53% linhas e 90,91% ramos; cliente 630; `tsc` 0; Gauntlet PASS.
- Ao vivo, com conta de teste: comer (50 → 62 de vida), árvore derrubada, trigo plantado sobre o toco em 7,4 s, maduro, colhido (+5) e toco de volta. A tentativa de assar pão falhou no sorteio da Artesania 0, como manda a Lei da Forja. O amadurecimento foi adiantado no banco. Tela conferida por foto; tudo que a prova pôs no mundo foi retirado.

## 2026-12-17 — Embarcações e viagem longa (specs 070 e 071)

- [Estudo 30](../../docs/study/30-embarcacoes-e-viagem-longa.md): 47% da terra só se alcança por água; a travessia mais curta tem 4 km e um clique levava 40 m.
- O barco é obra, objeto com dono e porão; embarcar é andar até ele. A viagem longa traça a rota no mapa natural em duas malhas. A primeira versão, em linha reta, empacava no litoral: a simulação mostrou antes de ir ao jogo.
- Incoerências achadas na prova ao vivo e corrigidas: laço de consultas perto de cascalho (agendamento acima de 24,8 dias), mapa da Região preto por excesso de pedidos, queda curta de rede cancelando a ação, carroça contada duas vezes na capacidade mostrada, leitura de fauna que quebrava com resposta vazia.
- `resolve-job` e `start-move` foram divididos: `route` (caminho), `complete-step` (passo), `voyage` (trechos), `sailing` (margem).
- Evidência: servidor 1.501 testes com PostgreSQL real (1 pulado), 98,57% linhas e 90,89% ramos; cliente 641; `tsc` 0; Gauntlet PASS. A folga de reconexão entrou depois, com o teste dela e os do gateway e do runtime (39).
- Ao vivo, com contas de teste: jangada construída, porão, embarque, viagem longa, mudança de rumo, desembarque e desmanche; passo de 794 ms para 785 da regra. Telas conferidas por foto; tudo que a prova pôs no mundo foi retirado.

## 2026-12-17 — Pesca, sal e biomas vazios (spec 072)

- [Estudo 31](../../docs/study/31-pesca-sal-e-biomas-vazios.md): varredura do conteúdo cruzando promessa e realidade. Sal sem fonte no Arquipélago e no Salar, 7 biomas de terra sem animal, e nada a coletar na água. Um teste passa a conferir tudo isso.
- O carregador aceita o acréscimo puro ao mundo planetário sem regenerar, e recusa qualquer outra mudança; o teste compara os dois mundos hexágono a hexágono.
- Evidência: servidor 1.504 testes com PostgreSQL real (1 pulado), 98,57% linhas e 90,85% ramos; cliente 641; `tsc` 0; Gauntlet PASS.
- Ao vivo: os 8 hexágonos gravados em `prismma_live` ficaram idênticos (mesma soma) e os personagens antigos receberam a Pesca em 0. Com conta de teste, 3 peixes pescados da margem e um assado. Tudo que a prova pôs no mundo foi retirado.

## 2026-12-17 — Vigor e mana (spec 073)

- [Estudo 32](../../docs/study/32-vigor-e-mana.md): o Manifesto manda que existam e apareçam, mas não diz para que servem. Vigor serve para correr; a mana paga até metade do preço em vida da magia. Nenhum dos dois bloqueia nem castiga.
- As colunas estavam no banco desde a migração 001, sem uso; a 056 acrescenta a hora da gravação e os limites.
- Corrigido no caminho: o botão Treinar ignorava a contramedida escolhida ao conferir a vida.
- Evidência: servidor 1.522 testes com PostgreSQL real (1 pulado), 98,6% linhas e 90,91% ramos; cliente 646; `tsc` 0; Gauntlet PASS.
- Ao vivo, com conta de teste: 13 passos correndo em 7,3 s previstos contra 12,1 s andando, 13 de vigor gastos; alimentado, 10 de vigor em 15 s; magia de 10 de vida cobrou 5 de vida e 5 de mana. Barras e botão conferidos por foto.

## 2026-12-17 — Mouse que age e itens visuais (specs 074 e 075)

- [Estudo 33](../../docs/study/33-itens-visuais-e-mouse-que-age.md): o clique esquerdo abria o menu e nenhum cursor dizia o que ele faria; os itens eram quadrados iguais; o servidor sempre usava a melhor arma, armadura, montaria e carroça, sem escolha (não dava para descer do cavalo e correr).
- O cursor mostra a ação; o clique esquerdo age e, de longe, anda até ao lado e age ao chegar; o direito abre o menu, agora em ícones. Inventário em grade com desenho por item, boneco com arma, armadura, montaria e veículo, cinto de ferramentas; baú, porão e mercador em janelas de duas grades.
- Equipamento no servidor: migração 057 (`loadout` JSONB, lido na mesma consulta do personagem). A escolha vale na caçada, no PvP, na guerra, no passo e na carga.
- Corrigido no caminho: o baú lia o total por item e misturava as qualidades da mochila.
- Evidência: servidor 1.539 testes com PostgreSQL real (1 pulado), 98,61% linhas e 91% ramos; cliente 664; `tsc` 0; Gauntlet PASS.
- Ao vivo, com conta de teste: migração aplicada (19 personagens no automático); lança equipada pelo clique direito e gravada; cursor e rótulo sobre árvore, chão e arbusto; um clique numa árvore a 2 m andou até ao lado e cortou; menu de ícones no clique direito. Telas conferidas por foto; os itens da prova foram retirados e o personagem voltou ao lugar.

## 2026-12-17 — Incoerências depois do equipamento

- Varredura do conteúdo (origem e uso de cada item, ferramentas, estações, habilidades): coerente; as peles que só se vendem são mercadoria.
- Corrigido: a tela dizia "com montaria não se corre" olhando a mochila, mesmo desmontado, enquanto o servidor já deixava correr; a barra de cima lia nomes e valores fixos de montaria. Agora as duas usam o que está em uso e o catálogo, com a mesma conta do servidor.
- Corrigido: o modo admin enchia a mochila contando a mula de quem estava a pé; agora montaria e carroça voltam ao automático ao ligá-lo, e o reforço cabe na carga.
- Itens ainda em texto viraram desenho: receitas do Criar (produto e insumos), ordens e escolha do item no mercado entre jogadores (com a qualidade da pilha), contrapesos da magia e contramedida da caçada. Botão Criar bloqueado fica cinza.
- Evidência: cliente 665 testes, servidor (admin, equipamento, carga) verdes, `tsc` 0, Gauntlet PASS; aba Criar conferida por foto.

## 2026-12-17 — Correio e amigos (spec 076)

- [Estudo 34](../../docs/study/34-correio-e-amigos.md): o Manifesto III 2.1 põe Chat, Correio e Amigos na aba Social; só o chat existia. A carta é só texto, porque item não viaja sozinho (DEC-84); do amigo se vê só o nome e se está conectado, nunca onde está.
- Bloquear faz cartas e pedidos sumirem em silêncio; o intervalo de 10 s conta também a carta descartada, para o bloqueio não se revelar (achado nos testes: medir pelo que ficou guardado deixava apagar a carta zerar o intervalo).
- Migração 058 (cartas, amizades, bloqueios, hora da última carta). Aviso pelo evento do personagem. No menu do mapa, quem está ali ganha "Escrever carta" e "Pedir amizade".
- Evidência: servidor 1.556 testes com PostgreSQL real (1 pulado), 98,65% linhas e 90,84% ramos; cliente 672; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 058; uma conta de teste escreveu e pediu amizade à Viajante (a segunda carta logo depois foi recusada, a si mesma também); aviso e diário chegaram na hora, carta lida, pedido aceito, telas conferidas por foto. Um aviso "Sem conexão" apareceu uma vez logo após reiniciar o servidor e não se repetiu. Carta e conta de teste apagadas; tabelas novas vazias.

## 2026-12-17 — Contratos do Relicário (spec 077)

- [Estudo 35](../../docs/study/35-contratos-do-governo.md): a Lei IV 3.1 cita contratos governamentais como fonte de moeda e não diz mais nada. O mundo não tem governo que não seja de jogador, então quem publica são os Relicários Antigos; encomendam commodity de outras regiões, para dar motivo às viagens e aos barcos.
- O contrato não é gravado: sai do Relicário e do período; só o entregue vai a um contador por vaga, reaproveitado. Teto da fonte por período no conteúdo (`economy.contracts`). Migração 059 (motivo `CONTRACT`).
- Achado na prova ao vivo e corrigido: pedir 5 tendo 3 recusava tudo; agora entrega o que se tem, até o que falta.
- Evidência: servidor 1.566 testes com PostgreSQL real (1 pulado), 98,66% linhas e 90,86% ramos (antes do ajuste da entrega; depois dele, os testes de contrato e HTTP de novo, 69); cliente 675; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 059; edital com 8 contratos; personagem de teste levado ao lado do Relicário da Orla entregou 3 Lãs das Colinas por 132 moedas (44 cada, sem taxa), lançamento `CONTRACT` no livro-razão, edital em 3/13 visto pela Viajante (foto). Conta apagada e contador da vaga devolvido ao estado anterior.

## 2026-12-17 — Construtor de missões (spec 078)

- [Estudo 36](../../docs/study/36-construtor-de-missoes.md): a Lei V 2.3 pede o Objeto Missão (gatilho, objetivos FETCH/KILL/REACH/TALK, condições, recompensas) feito pelo Guardião sem código. Os NPCs são os Relicários; diálogo em árvore, reputação e NPCs novos ficam para depois.
- Missão é dado (migração 060), validada pelas mesmas regras no editor e na carga do conteúdo; a caçada vencida conta no objetivo `KILL`; recompensa com tetos, motivo `QUEST` no livro-razão e recusa sem carga mantendo o progresso. Toda gravação no Livro dos Atos. Três missões iniciais, gravadas só se ainda não existirem.
- Achados nas fotos e corrigidos: botão Aceitar bloqueado parecia aceso; a condição mostrava o id interno da missão; o editor mostrava a skill pelo id.
- Evidência: servidor 1.582 testes com PostgreSQL real (1 pulado), 98,68% linhas e 90,86% ramos; cliente 682; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 060; as 3 missões iniciais apareceram; um Guardião de teste gravou uma missão pelo editor (a inválida voltou com a lista de erros), outro personagem de teste aceitou, cumpriu e recebeu 20 moedas e 1 pão (`QUEST` no livro-razão, `QUEST_UPSERT` na auditoria). Editor e aba Missões conferidos por foto. Missão de prova e contas apagadas; o registro na auditoria fica (a cadeia não se edita).

## 2026-12-18 — Coleta contínua e itinerante; menu por categoria (specs 079 e 080)

- [Estudo 37](../../docs/study/37-coleta-continua-e-menu-por-categoria.md): o PO pediu a coleta automática como opção e a itinerante com preço. Botão no mapa e tecla F alternam um golpe, até acabar e itinerante. Até acabar: o servidor encadeia o próximo golpe na mesma transação, com as regras de sempre. Itinerante: cada troca de objeto custa 25 de vigor, busca até 8 m só objetos da natureza; sem vigor, para. Para ao sair do jogo e pelo botão Parar. Migração 061 (`action_jobs.gather`). DEC-164, provisória.
- Menu do clique direito: uma categoria por vez (fileira de ícones), abre na mais útil, posição refeita a cada mudança de tamanho e sempre inteira na janela. Construir: subgrupos por tipo, o possível primeiro, a última obra no topo, o que falta dito por item, obra modular completa some. DEC-165, provisória.
- Evidência: servidor 1.595 testes com PostgreSQL real (1 pulado), 98,69% linhas e 90,82% ramos; cliente 689; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 061; personagem de teste, coleta itinerante: 15 madeiras em 150 s trocando de árvore sozinho, vigor 100 → 75 → 68 → 61 a cada troca (com a recuperação entre elas); conta apagada. Menu medido no canto inferior direito (inteiro na janela 1280×800) e no meio; achado nas fotos e corrigido: a largura máxima tinha sido anulada pelo estilo novo.

## 2026-12-18 — Movimentação coerente (spec 081)

- [Estudo 38](../../docs/study/38-movimentacao.md), pedido do PO: o andar do pedido ao desenho. Achados: o cliente comparava as horas do servidor com o relógio do computador (relógio errado fazia o personagem saltar ou se arrastar e as barras mentirem); a animação do passo tinha teto de 4 s; coletando, andar vinha bloqueado; correndo, a regra do passo de barco olhava o hexágono errado e lia o banco a mais.
- Correções: hora do servidor no cliente (`server-clock`, pelo maior limite inferior entre `occurredAt` dos eventos e o cabeçalho `Date`), usada em toda comparação; teto de 30 s; andar cancela a coleta pendente (`MOVED`) na mesma transação, só se o caminho existe; passo `afloat` marcado pelo A*. DEC-166, provisória.
- Evidência: servidor 1.598 testes com PostgreSQL real (1 pulado), 98,69% linhas e 90,82% ramos; cliente 691; `tsc` 0; Gauntlet PASS.
- Ao vivo: personagem de teste coletando até acabar; a ordem de andar cancelou o golpe (`ACTION_CANCELLED:MOVED`) e ele partiu, mudou de destino e chegou; cabeçalho `Date` a −340 ms do relógio local (o arredondamento do segundo, como previsto); conta apagada.

## 2026-12-18 — Diálogo em árvore (spec 082)

- O PO autorizou seguir sozinho o roteiro do estudo 28 §5 até o fim, com as decisões aprovadas de antemão. Ordem escolhida: diálogo em árvore, painel do Guardião e moderação, animais, sucessão de bioma, itens em camadas.
- [Estudo 39](../../docs/study/39-dialogo-em-arvore.md): os Relicários conversam por diálogos como dado (migração 062). Conversa sem estado; CHECK_SKILL na resposta com fala de falha opcional; GIVE_ITEM uma vez por personagem, até 5 e dentro da carga; START_QUEST pelas regras da missão; editor em árvore no `/editor`; `DIALOG_UPSERT` no Livro dos Atos. Conteúdo: conversa do Relicário da Orla. DEC-167, provisória.
- Achados nas fotos e corrigidos: a dica do teste saía como "Pede mining 25.0" (agora "pede Mineração 25,0"); a etiqueta do mapa mostrava o id do recurso ("wood: 5"), agora o nome ("Madeira: 5"). O teste de Mineração subiu de 10,0 para 25,0: todo personagem novo já nasce com 10,0.
- Evidência: servidor 1.607 testes com PostgreSQL real (1 pulado), 98,71% linhas e 90,78% ramos; cliente 694; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 062; conta de teste: longe, recusa; ao lado, a conversa inteira; o pão veio uma vez só (2); a resposta começou a missão "Peles para o Relicário"; conta apagada. Na janela, o personagem de teste Viajante (posto ao lado do Relicário para a foto) abriu "Conversar", e a resposta sem a perícia levou à fala de falha.

## 2026-12-18 — Painel do Guardião e Cetro da Justiça (spec 083)

- [Estudo 40](../../docs/study/40-painel-do-guardiao-e-moderacao.md): aba "Painel do Guardião" no `/editor` com métricas vitais (conexões, online, contas novas, ativos, CPU, memória, laço, latência), balança econômica (massa monetária, trocas, fontes e sumidouros) e alertas (moeda sem lançamento, transação alta, IP com recusas, denúncias). Cetro: busca, ficha, MUTE, FREEZE, JAIL (com volta ao fim da pena), SUMMON, desconectar, banir e desbanir; confirmação dupla pelo nome digitado, exigida também pelo servidor; tudo no Livro dos Atos. As sanções valem por um mapa em memória de cada processo (sem leitura do banco por pedido), relido a cada 5 s e pelo barramento. Denúncia no menu Pessoas. Migração 063. DEC-168, provisória.
- Achado ao medir e resolvido: o painel acusou 6 personagens com moedas fora do livro-razão; eram contas de teste minhas esquecidas no banco ao vivo (21 ao todo, de provas anteriores), porque o apagar do fim das provas batia no limite de 10 pedidos por minuto das rotas de conta. Apagadas pelo caminho do próprio jogo; nenhum personagem restante tem moeda sem lançamento.
- Achados nas fotos e corrigidos: números com ponto em vez de vírgula; tabela de fluxos vazia sem aviso; "contas novas" contava contas apagadas.
- Evidência: servidor 1.618 testes com PostgreSQL real (1 pulado), 98,59% linhas e 90,56% ramos; contratos de identidade e moderação nos dois adaptadores; cliente 697; `tsc` 0; Gauntlet PASS.
- Ao vivo: backup antes da 063; Guardião de teste (papel pela CLI `grant-role`) e duas jogadoras de teste: nome errado não fez nada; silenciada não falou (`MUTED`) e leu; presa foi para a prisão, não andou (`FROZEN`) e voltou ao soltar; convocação; denúncia repetida barrada; banida perdeu sessão e WebSocket (4001) e o login; desbanida entrou de novo. Foto do painel. Contas apagadas.
