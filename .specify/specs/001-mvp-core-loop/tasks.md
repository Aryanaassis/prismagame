# 001 — MVP: Ciclo de Ação Central — Tasks

> **Spec:** [`spec.md`](spec.md) · **Plan:** [`plan.md`](plan.md) · **Estado:** DONE (2026-12-08; única tarefa aberta é a T-006, ação do PO fora do código)
> Regra: `[x]` só com evidência citada (Art. IV). Node usado nas medições: 22.23.5.

## Fase 0 — Fundação de engenharia

- [x] T-001: governança Gaunlet (AGENTS.md, .mom, .specify, ferramentas) — `validate.mjs`: 0 problemas
- [x] T-002: baseline do Gauntlet — `gauntlet --tudo`: PASS, 0 regressões, 73 itens de dívida
- [x] T-003: críticos de segurança (path traversal, proxy aberto, segredo versionado) — `api-guards.test.ts` 25/25; suíte do cliente 226/226
- [x] T-004: catraca de tipagem do cliente — `tsc-ratchet.mjs`: 66/66, PASS
- [x] T-005: pipeline de CI — `.github/workflows/ci.yml` escrito. **Não executado** (requer push)
- [ ] T-006: troca das chaves expostas e renomear variável em `.env.local` — **ação do PO**

## Fase 1 — Núcleo do Fluxo de Ação (TDD)

- [x] T-101: domínio — hex axial, skills (×10, teto 7000, trava), RNG injetável, regras de coleta, máquina de estados do job — 41 testes de domínio
- [x] T-102: casos de uso StartGather, ResolveJob, ReconcileJobs + adaptador em memória transacional — `gather-flow.test.ts`, incluindo SC-001 (1.000 personagens, gatilhos ×3: 0 perdas, 0 duplicações) e SC-004 (coleta acelera)
- [x] T-103: suíte de contrato de `GameStore` — verde em memória **e** PostgreSQL (PGlite)
- [x] T-104: adaptador PostgreSQL + migração do esquema canônico — `pg-unit-of-work.test.ts`; cobertura total do servidor: 100% linhas, 92,7% ramos; 87/87 testes
- [x] T-105: concorrência multi-conexão em PostgreSQL real — `test/integration/real-postgres.test.ts` verde no job `server` da CI ([run 48161239433](https://github.com/Aryanaassis/prismagame/actions/runs/48161239433), 2026-12-08)
- [x] T-106: trava de skill — `toggleSkillLock` (dono, skill existente) + `PUT /v1/characters/:id/skills/:skill/lock`; contrato memória+PG
- [x] T-107: movimento ao vizinho como ação com timer — `startMove`, resolução MOVE, migração 003 (CHECK por tipo), `POST …/actions/move`; tempo no conteúdo (`moveTimeMs`, Q10); smoke real OK

## Fase 2 — Contas e personagens

- [x] T-201: conta (scrypt N=2^17), login com resposta genérica e verificação de hash simulada, sessão opaca (só SHA-256 guardado), TTL 7d, revogação; migração 002; contrato de identidade memória+PG. Desvio declarado: código escrito antes do teste (TDD invertido) — corrigido com suíte completa
- [x] T-202: criação de personagem pelo template de conteúdo (spawn, skills, Machado Primitivo), nome único validado; nasce online se o jogador já está conectado (achado: sem isso a 1ª ação era cancelada)
- [x] T-203: papel admin e trilha de auditoria append-only (FR-013) — admin só via CLI `grant-role`; trigger append-only + cadeia SHA-256 verificável (`/v1/admin/audit/verify`); adulteração por DBA com trigger desligado é detectada (`test/adapters/audit-tamper.test.ts`). DEC-15

## Fase 3 — Transporte e processos

- [x] T-301: API HTTP (Fastify) — esquemas estritos (`additionalProperties:false`, sem coerção), cookie HttpOnly/Secure/SameSite=Strict ou Bearer, rate limit de auth por IP, cabeçalhos de segurança, 500 genérico; `http-api.test.ts` sobre servidor real em loopback
- [x] T-302: `bullmqScheduler` (jobId = id do job, backoff exponencial) + worker + reconciliador e relay periódicos sem sobreposição. Redis real verificado no job `system` da CI (smoke com fila BullMQ real + carga 50 jogadores, [run 48161239433](https://github.com/Aryanaassis/prismagame/actions/runs/48161239433)). Limitação: limitador de taxa e presença valem por instância (réplica única no MVP)
- [x] T-303: relay do outbox (at-least-once, dedupe por `eventId`) + gateway WS (sessão no upgrade, allowlist de Origin contra CSWSH, entrega só ao dono). Achado: nada marcava `is_online` — presença agora dirigida pelo gateway
- [x] T-304: lado de leitura `GameQueries` (lista, estado, viewport raio ≤ 20) com contrato memória+PG e autorização por dono
- [x] T-305: Dockerfile multi-stage não-root + healthcheck, `docker-compose.yml`, configuração validada no boot (exit 78). Composição dev em memória: **smoke real OK local**. Imagem e Compose construídos e verdes no job `system` da CI ([run 48161239433](https://github.com/Aryanaassis/prismagame/actions/runs/48161239433); corrigido o build sem `@types/jest` no contexto Docker)

## Fase 4 — Conteúdo, ferramentas e cliente

- [x] T-401: `content/alpha.json` (Floresta/Montanha/Planície; Madeira/Pedra/Frutas; Machado Primitivo) validado por `validateContent`; loader PG idempotente que nunca repõe estoque; e2e PGlite: conteúdo → personagem → coleta → resolução
- [x] T-402: Editor Cartográfico e Editor de Itens restritos a admin (FR-013) — API `PUT/DELETE /v1/admin/tiles/:q/:r`, `PUT /v1/admin/items/:itemId` com validação de domínio, auditoria na mesma transação; contrato memória+PG. UI dos editores: T-406
- [x] T-403: cliente: mapa, menu contextual, inventário com peso, tela de skills consumindo o servidor — `/play` (DEC-16); 45 suítes/271 testes, 100% no módulo; smoke ponta a ponta **através do proxy do Next** (:9002 → :8080) verde em 2026-12-06; seleção e terreno acessíveis (contraste ≥ 3:1, inicial do terreno)

- [x] T-406: UI dos editores (Manifesto Cap. V; Cap. VI Art. 2 exige as ferramentas "funcionais e usadas para criar o mundo da Alfa") — `/editor`: Editor Cartográfico (região qualquer até raio 20, cria/edita/apaga hexágono, estoque exato), Editor de Itens (cria/edita com tipo, peso e etiqueta) e trilha de auditoria (cadeia SHA-256 + últimos registros). Servidor: `GET /v1/me`, `GET /v1/admin/tiles?q&r&radius` (só admin), tipo do item no catálogo; conta admin de dev por `DEV_ADMIN_EMAIL` (DEC-46). Cliente 51 suítes/310 testes, módulo do editor 99,6% linhas; servidor 430 testes; smoke ponta a ponta pelo proxy do Next (:9002 → :8080) verde em 2026-12-08

## Fase 5 — Verificação do marco (portão da Alfa)

- [x] T-501: `npm run ci` verde e CI do GitHub verde — local: `npm run ci` PASS e suíte do servidor 363/363 com 99,25% linhas / 93,88% ramos (2026-12-07). CI do GitHub **verde nos 3 jobs** (portões+cliente+`next build`, servidor com PG real, sistema Docker com smoke, carga, backup) — [run 48161239433](https://github.com/Aryanaassis/prismagame/actions/runs/48161239433), 2026-12-08, repositório `Aryanaassis/prismagame`
- [x] T-502: rito adversário tático (persona nova por incremento) — [`docs/auditoria/rito-tatico-01-alfa.md`](../../../docs/auditoria/rito-tatico-01-alfa.md), persona Mobile/Performance: 1 MAIOR (vazão do dev com o mundo grande, corrigido e medido de novo), 2 MENORES (1 corrigido, 1 aberto). Independência (auditor ≠ autor, exigida pela T-503) cumprida no rito de Segurança/Hacker com auditor separado: [`rito-tatico-02-seguranca.md`](../../../docs/auditoria/rito-tatico-02-seguranca.md), 5 rodadas, S-01 a S-21 corrigidos, **aprovado** em 2026-12-08 (S-22 a S-24 menores no backlog)
- [x] T-505: direitos do titular (LGPD art. 18) — exportação e eliminação da conta, API + painel no `/play`; contratos memória+PG, 4 testes de caso de uso, 3 HTTP, 4 de cliente, smoke ponta a ponta. DEC-17
- [x] T-503: auditoria M360 da Fase I ≥ 95% e 0 críticos (`audit-matrix.mjs`) — `docs/auditoria_mestre_multidimensional_360.md`: 6×30 = 180 células, 171/9/0, **C = 95,0% (no limiar)** → revisão 2026-12-07: 172/8/0, **C = 95,6%** (LGPD entregue); gerador versionado em `docs/auditoria/gerar_dossie_m360.py`, PASS condicional a T-501 (CI) e T-502 (rito adversário, auditor ≠ autor); matriz completa exigida em `gauntlet.config.json`
- [x] T-504: respostas do PO às questões Q1–Q10 da spec — Q1–Q9 aprovadas como regra do MVP (DEC-43, 2026-12-07); Q10 resolvida por DEC-29 (spec 003)
