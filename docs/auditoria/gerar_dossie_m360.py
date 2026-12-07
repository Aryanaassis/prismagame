# Gerador do dossiê M360 (fonte única das células e da tabela TOTAL GERAL).
# Uso: python docs/auditoria/gerar_dossie_m360.py docs/auditoria_mestre_multidimensional_360.md
import sys
OUT = sys.argv[1]
G, A, C = '🟢 **APROVADO.**', '🟡 **ALERTA.**', '🔴 **CRÍTICO.**'
POVS = ['Clean Code','Lógica','Heurística','Semântica','Hermenêutica','Negócios','Segurança','RBAC','Integridade Econômica','Consumidor/LGPD',
 'Ergonomia','Psicologia','Resiliência','Performance','Concorrência','Acessibilidade','Gauntlet','CI/CD','Picos','Grandezas do Domínio',
 'Economia Comportamental','Defesa em Profundidade','Hardware','Soberania','CX','Riscos','Anti-Abuso','WORM','Governança/MOM','Custo em Nuvem']

MODS = [
('M01','Domínio (regras puras)','`server/src/domain/*` (hex, gathering, movement, game-content, admin-edits, audit-chain)','Ring 0',[
(G,'Funções puras pequenas, sem I/O; um conceito por arquivo (`movement.ts`, `admin-edits.ts`).'),
(G,'Distância/adjacência em coordenadas cúbicas O(1); fórmula de coleta testada contra valor esperado (5454 ms, medido 5438–5444 ms no smoke).'),
(G,'Regras expressas como validações nomeadas (`BUSY`, `NOT_ADJACENT`, `NO_SUCH_TILE`) que a UI traduz direto.'),
(G,'Pesos e quantidades em inteiros (gramas); `ActionType` e motivos como uniões literais; `resourceId: string|null` explícito para MOVE.'),
(G,'Biomas, skills e ferramentas fiéis ao cânone (correção Fibra/Colinas → Frutas/Montanha registrada no log).'),
(G,'Sem monetização no escopo; o domínio protege o valor do jogo (escassez real de recursos por hexágono).'),
(G,'`validateContent` rejeita conteúdo com referências quebradas antes de chegar ao banco.'),
(G,'Domínio não decide papel; a regra de admin vive na aplicação (separação correta).'),
(G,'Estoque do hexágono nunca negativo e ganho limitado ao peso livre (`gathering`); conservação testada.'),
(G,'Sem dados pessoais no domínio.'),
(G,'Não se aplica a interação física; tempos de ação (3–8 s) dimensionados para jogo idle.'),
(G,'Resultados determinísticos dado o RNG semeado: o jogador não percebe arbitrariedade.'),
(G,'Funções sem estado: reexecução é segura (base da idempotência do resolvedor).'),
(G,'Viewport e biomas O(r²) com r ≤ 20 (≤ 1261 hexágonos).'),
(G,'Sem estado compartilhado; concorrência tratada nas camadas de transação.'),
(G,'`terrainLabel` fornece nomes textuais usados pela UI acessível.'),
(G,'Gauntlet `--tudo` PASS; nenhum item de dívida no domínio novo.'),
(G,'Testes unitários dedicados (domain/*), incluindo cadeia de hash com adulteração/remoção/reordenação.'),
(G,'Custo por requisição limitado e independente da carga.'),
(G,'Peso máximo de inventário (30 000 g) e peso por item validados; `validateItemEdit` barra peso ≤ 0.'),
(G,'Sem gatilhos de compra; progressão por skill com trava explícita (skill lock) a critério do jogador.'),
(G,'Domínio é a 3ª barreira (após esquema HTTP e caso de uso), seguida das CHECKs do banco.'),
(G,'Sem dependência de periféricos.'),
(G,'Sem segredos; conteúdo é dado versionado (`alpha.json`).'),
(G,'Mensagens de erro estáveis permitem textos claros no cliente.'),
(G,'Conteúdo inválido falha cedo (`InvalidContentError`) em vez de corromper o mundo.'),
(G,'Raio do viewport limitado a 20 no domínio de consulta: impede consultas caras.'),
(G,'`audit-chain.ts`: SHA-256 encadeado sobre JSON canônico; detecção testada.'),
(G,'Respeita DEC-11 (movimento como job) e o cânone dos biomas.'),
(G,'CPU desprezível; nenhuma dependência externa.'),
]),
('M02','Aplicação (casos de uso e portas)','`server/src/application/*` (start-gather, start-move, resolve-job, reconcile-jobs, relay-outbox, presence, accounts, characters, queries, admin)','Ring 1',[
(G,'Um caso de uso por arquivo; dependências por portas (`ports.ts`, `identity-ports.ts`, `admin-ports.ts`).'),
(G,'Resolvedor com reivindicação idempotente: segunda resolução devolve `SKIPPED` (teste memória e PG).'),
(G,'Fluxo comando → job → evento coerente com a UI (ação em andamento + conclusão por evento).'),
(G,'Resultados como uniões discriminadas (`ok`/`reason`); sem exceções para fluxo de negócio.'),
(G,'Cancelamentos com motivo (`OFFLINE`, `TARGET_GONE`) refletem a regra de presença (DEC-12).'),
(G,'Sem fluxo monetário; nenhum caminho de duplicação de item (claim único + transação).'),
(G,'Autorização por dono em toda leitura/comando (`viewCharacter` → FORBIDDEN/NOT_FOUND); senhas scrypt N=2^17.'),
(G,'`admin.ts` exige `role === admin`; papel só concedido pelo CLI (`grantRole`), sem rota HTTP.'),
(G,'Job + flag BUSY + outbox na mesma transação: sem item creditado sem evento nem evento sem item.'),
(G,'Dados mínimos (e-mail + hash); sem perfil comportamental.'),
(G,'Não se aplica (camada sem interface).'),
(G,'Erros específicos (BUSY, NAME_TAKEN, WEIGHT_OVERFLOW) viram mensagens claras.'),
(G,'Reconciliador recupera ação cujo gatilho se perdeu; relay at-least-once com dedupe por eventId.'),
(G,'Consultas por chave; lote do reconciliador/relay limitado (`batchSize`).'),
(G,'Teste PG: segunda ação concorrente recusada com BUSY; trilha serializada por advisory lock.'),
(G,'Não se aplica (sem interface).'),
(G,'Gauntlet PASS; `useAccount`/hooks refatorados para S4.'),
(G,'Casos de uso cobertos contra os dois adaptadores (contratos memória + PGlite); 99,1% linhas.'),
(G,'Trabalho assíncrono sai do caminho da requisição (fila como gatilho).'),
(G,'Peso recalculado em transação; `WEIGHT_OVERFLOW` impede edição que estouraria inventários.'),
(G,'Sem monetização; nenhuma mecânica de pressão.'),
(G,'Validação repetida aqui mesmo com esquema HTTP já aplicado.'),
(G,'Sem dependência de periféricos.'),
(G,'Tokens opacos, apenas SHA-256 armazenado.'),
(G,'Comportamento previsível: o estado exibido é sempre reconsultado do servidor.'),
(G,'Reconciliador periódico e outbox tornam a perda de Redis recuperável.'),
(G,'Rate limit aplicado na borda; casos de uso não expõem enumeração (respostas genéricas no login).'),
(A,'Cadeia SHA-256 e append-only atendem WORM, mas **não há regra de duas pessoas** para edições administrativas sensíveis (ex.: remover tile). Plano: aprovação dupla para TILE_DELETE.'),
(G,'DEC-11, DEC-12, DEC-15 respeitadas; transactional outbox conforme o Manifesto.'),
(G,'Sem polling caro: a fila acorda o trabalho, o reconciliador é periódico e limitado.'),
]),
('M03','Persistência PostgreSQL e migrações','`server/src/adapters/postgres/*`, `server/migrations/001–005`','Ring 2',[
(G,'Um adaptador por porta; SQL parametrizado; `toView`/`toAuditRecord` extraídos.'),
(G,'`splitStatements` ciente de strings e dollar-quoting (testado com `$$`, `$tag$`, `;` em comentário).'),
(G,'Migrações só para frente, idempotentes (segunda execução não reaplica nada — teste).'),
(G,'CHECKs no banco: peso ≥ 0 e ≤ máximo, quantidade > 0, tipos de ação/recurso; UUIDs; e-mail/nome únicos.'),
(G,'Modelo relacional fiel ao domínio (inventário por item, recursos por hexágono em JSONB).'),
(G,'Integridade dos dados protege o valor da economia do jogo.'),
(G,'100% consultas parametrizadas (sem concatenação de entrada do usuário).'),
(G,'Trigger torna `admin_audit` append-only; não há caminho de app para UPDATE/DELETE.'),
(G,'`CHECK (inventory_weight_current <= inventory_weight_max)` garante a regra mesmo contra bug de aplicação.'),
(G,'Armazena apenas e-mail e hash de senha; sessões com hash do token.'),
(G,'Não se aplica.'),
(G,'Não se aplica (sem interface).'),
(G,'`FOR UPDATE SKIP LOCKED` no outbox; transação por unidade de trabalho com rollback.'),
(G,'Índices por chave de acesso; viewport por faixa de coordenadas.'),
(G,'Reivindicação do job por UPDATE condicional; advisory lock na trilha; sem leitura-depois-escrita sem trava.'),
(G,'Não se aplica.'),
(G,'Gauntlet PASS (S3 de `pg-game-queries` corrigido).'),
(A,'Contratos rodam sobre PGlite localmente, mas **19 testes de PostgreSQL real só rodam na CI, que nunca executou**; e há **1 falha intermitente aberta** do contrato GameStore/PGlite (1 em 6 execuções, não reproduzida desde então). Plano: executar a CI e repetir com `--runInBand` até isolar a causa.'),
(G,'Pool de conexões; consultas curtas e indexadas.'),
(G,'Pesos em gramas inteiras com CHECK; estoques não negativos.'),
(G,'Não se aplica.'),
(G,'Última barreira: as CHECKs do banco valem mesmo se as camadas acima falharem.'),
(G,'Não se aplica.'),
(G,'`DATABASE_URL` só por ambiente; `loadConfig` nunca ecoa segredos.'),
(G,'Não se aplica.'),
(A,'Runbook `docs/runbooks/backup-e-restauracao.md` (RPO ≤ 5 min / RTO ≤ 1 h propostos ao PO; Redis fora do backup por ser só gatilho) e ensaio automático `scripts/backup-drill.sh` no job `system` (dump → banco novo → contagens + trigger da auditoria). **Ainda não executado** (sem Docker local; CI depende do push), e **eliminações LGPD posteriores ao backup ressuscitam** até existir registro externo de eliminações.'),
(G,'Sem endpoint de consulta livre; limites de lote em todas as varreduras.'),
(G,'Trilha append-only por trigger + `previous_hash/entry_hash` NOT NULL e UNIQUE; adulteração com trigger desligado é detectada (`audit-tamper.test.ts`).'),
(G,'Migração 005 fail-fast documentada; segue a regra "nunca editar migração aplicada".'),
(G,'Um único PostgreSQL; JSONB evita tabelas auxiliares para recursos.'),
]),
('M04','Borda: API HTTP e gateway WebSocket','`server/src/adapters/http/*`, `server/src/adapters/ws/event-gateway.ts`','Ring 2',[
(G,'Rotas finas delegando a casos de uso; erros mapeados em `errors.ts`.'),
(G,'`?radius=` validado como padrão de string e convertido explicitamente (sem coerção implícita).'),
(G,'API REST previsível (`/v1/characters/:id/actions/*`); recursos aninhados por dono.'),
(G,'Esquemas JSON estritos (`additionalProperties:false`, `coerceTypes:false`); corpo ≤ 16 KB.'),
(G,'Rotas espelham os verbos do jogo (coletar, mover, travar skill).'),
(G,'Catálogo público cacheável pelo cliente; demais rotas autenticadas.'),
(G,'Cookie HttpOnly+Secure+SameSite=Strict; Origin allowlist no WS (CSWSH); 500 genérico; nosniff/no-store/no-referrer.'),
(G,'Rotas `/v1/admin/*` retornam 401/403 (testado para jogador e anônimo, incluindo `/audit/verify`).'),
(G,'`playerId` removido das respostas; IDs de terceiros não vazam.'),
(G,'LGPD art. 18: `GET /v1/accounts/me/export` (anexo JSON, sem hash de senha nem dados de terceiros) e `DELETE /v1/accounts/me` com reconfirmação de senha, limite anti força bruta, anonimização (trilha WORM preservada) e apagamento de personagens/jobs/eventos; contratos memória+PG, smoke ponta a ponta e painel no `/play`.'),
(G,'Não se aplica (API).'),
(G,'Códigos de erro estáveis traduzidos pelo cliente (`ERROR_MESSAGES`).'),
(G,'WS reconecta com backoff no cliente e eventos são deduplicados por `eventId`; HTTP idempotente onde cabe.'),
(G,'Fastify + `ws` com `maxPayload: 1024`; smoke: respostas na casa de milissegundos.'),
(G,'BUSY decidido em transação: duplo clique na coleta devolve 409 sem efeito duplo.'),
(G,'Não se aplica (API); as mensagens acessíveis vivem em M06.'),
(G,'Gauntlet PASS.'),
(G,'Teste contra servidor real em loopback (sem `inject`), cobrindo 401/403/404/429/500.'),
(A,'**Gateway WS guarda as conexões na memória do processo**: com mais de uma instância, um evento relayado por outra instância não chega ao socket (o cliente só se recupera ao reconsultar). Hoje é uma instância só. Plano: fan-out via Redis pub/sub antes de escalar horizontalmente.'),
(G,'Não se aplica.'),
(G,'Não se aplica.'),
(G,'1ª barreira: esquema; 2ª: caso de uso; 3ª: banco.'),
(G,'Não se aplica.'),
(G,'Nenhum segredo em resposta ou log (serializador padrão não registra cabeçalhos).'),
(G,'Respostas consistentes e rápidas.'),
(G,'Encerramento elegante em SIGTERM/SIGINT (`onShutdown`).'),
(G,'Limite global por IP 20 req/s com `Retry-After`; auth 10/min; **teto de 5 sockets WS por jogador (429)**; TRUST_PROXY só para proxies listados (DEC-14).'),
(G,'`GET /v1/admin/audit` e `/audit/verify` expõem a trilha e a verificação só a admins.'),
(G,'DEC-13 (stack) e DEC-14 respeitadas.'),
(G,'Processo único leve; sem dependências pagas.'),
]),
('M05','Fila, composição, empacotamento e CI','`server/src/adapters/queue/*`, `server/src/main/*`, `server/Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`','Ring 3',[
(G,'Composições raiz separadas (`index.ts` produção, `dev.ts` memória) sobre o mesmo `startRuntime`.'),
(G,'`startPeriodic` nunca sobrepõe execuções (teste).'),
(G,'`grant-role` como CLI simples; `smoke.mjs` reproduz o fluxo do jogador com uma linha.'),
(G,'`loadConfig` acumula todos os erros e sai com 78 sem ecoar valores.'),
(G,'Fila é só gatilho; a verdade é o banco (Manifesto).'),
(G,'Infra mínima: PostgreSQL + Redis + 1 processo.'),
(G,'Imagem multi-stage, usuário não-root; `dev.ts` recusa `NODE_ENV=production`.'),
(G,'Admin só pelo CLI com acesso ao banco.'),
(G,'Job agendado com `jobId` determinístico (dedupe no BullMQ).'),
(G,'Não se aplica.'),
(G,'Não se aplica.'),
(G,'Logs estruturados (pino) com contexto.'),
(G,'Redis indisponível não perde ação: reconciliador resolve jobs vencidos (teste PG).'),
(G,'Worker BullMQ assíncrono; relay do outbox em lote.'),
(G,'Claim idempotente torna seguro o gatilho duplicado (fila + reconciliador).'),
(G,'Não se aplica.'),
(G,'Gauntlet PASS.'),
(A,'Pipeline com jobs `server` e `system` (compose + smoke) definido e validado em YAML, mas **nunca executado** (o push depende do PO); Redis/BullMQ, imagem Docker e Compose **não verificados localmente** (sem Docker). Plano: push + CI verde (T-501).'),
(A,'Teste de carga existe (`scripts/load.mjs`, ciclo real do cliente, IP por jogador) e foi medido **só na composição dev**: 50 jogadores → p95 HTTP 135 ms, evento p95 227 ms após o prometido, 0 perdas; 200 jogadores → **satura** (p95 1,8 s), com perfil de CPU mostrando processo ~55% ocioso: gargalo é a fila única + `structuredClone` do adaptador em memória (só dev). Autenticação em rajada é limitada por projeto (scrypt N=2^17: ~128 MiB e ~0,1 s por hash, 4 em paralelo). **Caminho de produção (PG+BullMQ) não medido**: passo de carga com orçamentos adicionado ao job `system`, que depende do push (T-501).'),
(G,'Não se aplica.'),
(G,'Não se aplica.'),
(G,'Healthcheck da imagem + `/healthz`.'),
(G,'Não se aplica.'),
(G,'Segredos só por ambiente; `.env*` ignorados pelo git.'),
(G,'Não se aplica.'),
(G,'Reconciliador e outbox recuperam o estado após queda de qualquer componente.'),
(G,'Limites configurados na composição (`runtime.ts`).'),
(G,'Não se aplica.'),
(G,'DEC-13 respeitada; versões exatas; `npm audit` 0 vulnerabilidades.'),
(G,'Composição de baixo custo; nada pago.'),
]),
('M06','Cliente `/play` (Next.js)','`src/app/play/page.tsx`, `src/hooks/useGame.ts`, `src/components/play/*`, `src/lib/game-client/*`, `next.config.ts`','Ring 3',[
(G,'Hooks de responsabilidade única (`useFeedback`, `useWorld`, `useEventFeed`, `useAccount`); componentes pequenos.'),
(G,'`hex-layout.ts` e `actionProgress` testados; reconexão com backoff limitado.'),
(G,'Menu contextual no hexágono com as ações possíveis ali; feedback imediato.'),
(G,'Protocolo tipado (`protocol.ts`), `parseEvent` rejeita mensagens malformadas.'),
(G,'Vocabulário do jogo (Floresta, Montanha, Planície; skills em português).'),
(G,'Sem monetização nesta fase.'),
(G,'CSP com nonce por requisição + `strict-dynamic` em `/play` (middleware; página dinâmica para o nonce bater), verificada **no navegador** em dev e em build de produção: handlers inline injetados bloqueados (`script-src-attr`), `eval` bloqueado em produção (`EvalError`), `connect-src` só permite o WS do jogo; 0 scripts inline sem nonce. HSTS 1 ano; nosniff/DENY/referrer/permissions. Ressalva: `strict-dynamic` admite scripts criados por script confiável (comportamento da especificação).'),
(G,'O cliente não decide papel; tudo validado no servidor.'),
(G,'O estado exibido vem sempre do servidor (reconsulta a cada evento/reconexão).'),
(G,'Sem coleta de dados além de e-mail; sem rastreadores.'),
(G,'Hexágono de 28 px de raio (~48 px de largura) acima do alvo de toque de 44 px.'),
(G,'Barra de progresso da ação, estado de conexão, banner de erro dispensável.'),
(G,'Desconexão mostrada; reconexão automática reconsulta o mundo.'),
(G,'Duas requisições por atualização; viewport raio 6.'),
(G,'Comandos aguardam o servidor; BUSY do servidor evita ação dupla.'),
(G,'Mapa como `grid`/`gridcell` com `aria-label`, `aria-selected`, tabIndex e teclado; contraste medido: texto 13,3:1, secundário 6,7:1, seleção ≥ 3,72:1 em todo terreno (WCAG 1.4.11), inicial do terreno (1.4.1).'),
(G,'Gauntlet PASS; módulo sem itens de dívida.'),
(G,'45 suítes/271 testes; 100% no módulo; smoke ponta a ponta através do proxy do Next verde.'),
(G,'Cliente estático; carga recai sobre o servidor (M04/M05).'),
(G,'Peso exibido em kg formatado a partir de gramas.'),
(G,'Sem dark patterns.'),
(G,'Validação no cliente só para UX; o servidor é a autoridade.'),
(G,'Mouse, toque e teclado.'),
(A,'O código só lê `PIXELLAB_API_KEY` no servidor e os guias foram corrigidos, mas **as chaves Pixellab/Brave expostas em disco ainda não foram trocadas** (ação do PO).'),
(G,'Interface limpa, tema escuro coerente.'),
(G,'Falha de rede não perde estado (reconsulta).'),
(G,'O cliente não amplifica requisições (sem polling; eventos por WS).'),
(G,'Não se aplica (trilha no servidor).'),
(G,'DEC-16 (Strangler Fig): `/play` novo, `/game` legado preservado até decisão do PO.'),
(G,'Mesma origem via rewrite: sem infraestrutura extra.'),
]),
]

for m in MODS: assert len(m[4]) == 30, m[0]
cnt = lambda seal: sum(1 for m in MODS for s,_ in m[4] if s == seal)
ng, na, nc = cnt(G), cnt(A), cnt(C); tot = ng+na+nc; pct = 100*ng/tot
verdict = '🛡️ APROVADO COM HONRAS' if pct >= 99 and nc == 0 else ('✅ APROVADO (PASS)' if pct >= 95 and nc == 0 else '⛔ BLOQUEADO (BLOCKED)')

L = []
w = L.append
w('# 🏛️ Auditoria Mestre Multidimensional 360° — Prismma Eternal (Fase I: núcleo do MVP)\n')
w('> **Autoridade de Auditoria:** Gauntlet Code Quality Engine (Portão M360)  ')
w('> **Data de Emissão:** 2026-12-06 (revisão 2026-12-07) · **Versão:** 0.1.1-AUDIT  ')
w(f'> **Escopo da Análise:** {len(MODS)} Módulos sob 30 Pontos de Vista (POVs)  ')
w(f'> **Total de Células de Auditoria Analisadas:** {tot}  ')
w('> **Ambiente Auditado:** Next.js 15 (cliente `/play`) · Node 22 + Fastify 5 + ws 8 · PostgreSQL (PGlite nos testes) · BullMQ/Redis\n')
w('## 1. Prolegômenos, Governança & Metodologia\n')
w('Escopo: o sistema autoritativo da Fase I (spec `001-mvp-core-loop`) e seu cliente `/play`. O cliente legado (`/game`, editores antigos) fica **fora** desta matriz e segue sob a dívida declarada em `AGENTS.md` §6.\n')
w('Método: cada célula foi julgada sobre o artefato real e a evidência medida nesta sessão (testes, Gauntlet, smoke pelo proxy, `curl`, cálculo de contraste). POVs de domínio comercial (Mark-up, fiscal, up-selling, hardware) foram interpretados para um jogo sem monetização: aprovar significa "nenhum risco no escopo, com justificativa"; onde há lacuna real ela vira alerta. **Ressalva de independência:** o auditor é o mesmo agente que implementou o código. O rito adversário com persona nova (T-502) continua obrigatório.\n')
w('### 1.1 Catálogo dos Módulos Auditados\n')
w('| ID | Nome do Módulo | Artefatos Principais | Camada |\n| :---: | :--- | :--- | :---: |')
for mid, name, arts, ring, _ in MODS: w(f'| **{mid}** | {name} | {arts} | {ring} |')
w('\n### 1.2 Catálogo dos 30 Pontos de Vista (POVs)\n')
w('Os 30 POVs canônicos de `.gaunlet/01-frameworks/auditoria-multidimensional.md`. Neste dossiê: POV 09 = integridade da economia do jogo; POV 10 = consumidor e LGPD; POV 20 = grandezas do domínio (peso, estoque).\n')
w('| POV | Lente |\n| :---: | :--- |')
for i,p in enumerate(POVS,1): w(f'| **POV {i:02d}** | {p} |')
w('\n### 1.3 Critérios de Veredito\n')
w('- 🟢 APROVADO: conformidade com evidência.\n- 🟡 ALERTA: funcional e seguro, com lacuna preventiva e plano.\n- 🔴 CRÍTICO: falha de segurança, integridade ou contrato.\n')
w('### 1.4 Matriz Geral de Risco (Heatmap Consolidado)\n')
w('| Módulo | ' + ' | '.join(f'{i:02d}' for i in range(1,31)) + ' |')
w('| :--- |' + ' :-: |'*30)
for mid, name, _, _, cells in MODS: w(f'| {mid} | ' + ' | '.join(s[0] for s,_ in cells) + ' |')
w('')
w('| Escopo | Células | 🟢 | 🟡 | 🔴 | Conformidade |\n| :--- | :---: | :---: | :---: | :---: | :---: |')
for mid, name, _, _, cells in MODS:
    g=sum(1 for s,_ in cells if s==G); a=sum(1 for s,_ in cells if s==A); c=sum(1 for s,_ in cells if s==C)
    w(f'| {mid} | 30 | {g} | {a} | {c} | {100*g/30:.1f}% |')
w(f'| **TOTAL GERAL** | {tot} | **{ng}** | **{na}** | **{nc}** | **{pct:.1f}%** |\n')
w('# 2. Avaliação Sistemática por Módulo\n')
for mid, name, arts, ring, cells in MODS:
    w(f'## {mid}: {name}\n*Artefatos:* {arts}\n')
    for i,((seal,text),pov) in enumerate(zip(cells,POVS),1): w(f'*   **POV {i:02d} ({pov}):** {seal} {text}')
    w('')
w('# 4. Apontamento dos Alertas & Plano de Ação\n')
w('| # | Célula | Lacuna | Ação | Dono |\n| :---: | :--- | :--- | :--- | :--- |')
n=0
for mid, name, _, _, cells in MODS:
    for i,(seal,text) in enumerate(cells,1):
        if seal==A:
            n+=1; t=text.split('Plano:'); 
            w(f'| {n} | {mid} × POV {i:02d} | {t[0].strip()} | {t[1].strip() if len(t)>1 else "Ação do PO."} | {"PO" if "PO" in text else "Engenharia"} |')
w('\n# 5. Veredito Pericial Final\n')
w(f'Células contadas: {ng} 🟢, {na} 🟡, {nc} 🔴, de {tot}. Conformidade **C = {ng}/{tot} = {pct:.1f}%**.\n')
w(f'**Veredito: {verdict}.**\n')
w('Leitura honesta: a 1ª emissão (2026-12-06) ficou exatamente no limiar (171/180 = 95,0%), sem nenhum alerta rebaixado para alcançá-lo. Esta revisão (2026-12-07) converte M04 × POV 10 (LGPD) e M06 × POV 07 (CSP, verificada no navegador em dev e produção) por **entrega com evidência**, não por reclassificação. Dois alertas (M03 × POV 18 e M05 × POV 18) só se resolvem com a CI executada, o que depende de push pelo PO. A Fase I está aprovada **condicionalmente** para alfa com uma única instância, sem lançamento público; backup (M03 × POV 26) e teste de carga (M05 × POV 19) são pré-requisitos de abertura ao público.\n')
w('Reprodução: `node ferramentas/audit-matrix.mjs docs/auditoria_mestre_multidimensional_360.md`.')
open(OUT,'w',encoding='utf-8').write('\n'.join(L)+'\n')
print(ng,na,nc,tot,f'{pct:.2f}')
