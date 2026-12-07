# 🏛️ Auditoria Mestre Multidimensional 360° — Prismma Eternal (Fase I: núcleo do MVP)

> **Autoridade de Auditoria:** Gauntlet Code Quality Engine (Portão M360)  
> **Data de Emissão:** 2026-12-06 (revisão 2026-12-07) · **Versão:** 0.1.1-AUDIT  
> **Escopo da Análise:** 6 Módulos sob 30 Pontos de Vista (POVs)  
> **Total de Células de Auditoria Analisadas:** 180  
> **Ambiente Auditado:** Next.js 15 (cliente `/play`) · Node 22 + Fastify 5 + ws 8 · PostgreSQL (PGlite nos testes) · BullMQ/Redis

## 1. Prolegômenos, Governança & Metodologia

Escopo: o sistema autoritativo da Fase I (spec `001-mvp-core-loop`) e seu cliente `/play`. O cliente legado (`/game`, editores antigos) fica **fora** desta matriz e segue sob a dívida declarada em `AGENTS.md` §6.

Método: cada célula foi julgada sobre o artefato real e a evidência medida nesta sessão (testes, Gauntlet, smoke pelo proxy, `curl`, cálculo de contraste). POVs de domínio comercial (Mark-up, fiscal, up-selling, hardware) foram interpretados para um jogo sem monetização: aprovar significa "nenhum risco no escopo, com justificativa"; onde há lacuna real ela vira alerta. **Ressalva de independência:** o auditor é o mesmo agente que implementou o código. O rito adversário com persona nova (T-502) continua obrigatório.

### 1.1 Catálogo dos Módulos Auditados

| ID | Nome do Módulo | Artefatos Principais | Camada |
| :---: | :--- | :--- | :---: |
| **M01** | Domínio (regras puras) | `server/src/domain/*` (hex, gathering, movement, game-content, admin-edits, audit-chain) | Ring 0 |
| **M02** | Aplicação (casos de uso e portas) | `server/src/application/*` (start-gather, start-move, resolve-job, reconcile-jobs, relay-outbox, presence, accounts, characters, queries, admin) | Ring 1 |
| **M03** | Persistência PostgreSQL e migrações | `server/src/adapters/postgres/*`, `server/migrations/001–005` | Ring 2 |
| **M04** | Borda: API HTTP e gateway WebSocket | `server/src/adapters/http/*`, `server/src/adapters/ws/event-gateway.ts` | Ring 2 |
| **M05** | Fila, composição, empacotamento e CI | `server/src/adapters/queue/*`, `server/src/main/*`, `server/Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml` | Ring 3 |
| **M06** | Cliente `/play` (Next.js) | `src/app/play/page.tsx`, `src/hooks/useGame.ts`, `src/components/play/*`, `src/lib/game-client/*`, `next.config.ts` | Ring 3 |

### 1.2 Catálogo dos 30 Pontos de Vista (POVs)

Os 30 POVs canônicos de `.gaunlet/01-frameworks/auditoria-multidimensional.md`. Neste dossiê: POV 09 = integridade da economia do jogo; POV 10 = consumidor e LGPD; POV 20 = grandezas do domínio (peso, estoque).

| POV | Lente |
| :---: | :--- |
| **POV 01** | Clean Code |
| **POV 02** | Lógica |
| **POV 03** | Heurística |
| **POV 04** | Semântica |
| **POV 05** | Hermenêutica |
| **POV 06** | Negócios |
| **POV 07** | Segurança |
| **POV 08** | RBAC |
| **POV 09** | Integridade Econômica |
| **POV 10** | Consumidor/LGPD |
| **POV 11** | Ergonomia |
| **POV 12** | Psicologia |
| **POV 13** | Resiliência |
| **POV 14** | Performance |
| **POV 15** | Concorrência |
| **POV 16** | Acessibilidade |
| **POV 17** | Gauntlet |
| **POV 18** | CI/CD |
| **POV 19** | Picos |
| **POV 20** | Grandezas do Domínio |
| **POV 21** | Economia Comportamental |
| **POV 22** | Defesa em Profundidade |
| **POV 23** | Hardware |
| **POV 24** | Soberania |
| **POV 25** | CX |
| **POV 26** | Riscos |
| **POV 27** | Anti-Abuso |
| **POV 28** | WORM |
| **POV 29** | Governança/MOM |
| **POV 30** | Custo em Nuvem |

### 1.3 Critérios de Veredito

- 🟢 APROVADO: conformidade com evidência.
- 🟡 ALERTA: funcional e seguro, com lacuna preventiva e plano.
- 🔴 CRÍTICO: falha de segurança, integridade ou contrato.

### 1.4 Matriz Geral de Risco (Heatmap Consolidado)

| Módulo | 01 | 02 | 03 | 04 | 05 | 06 | 07 | 08 | 09 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 |
| :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| M01 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 |
| M02 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟢 | 🟢 |
| M03 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟢 | 🟢 | 🟢 | 🟢 |
| M04 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 |
| M05 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟡 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 |
| M06 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟡 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 | 🟢 |

| Escopo | Células | 🟢 | 🟡 | 🔴 | Conformidade |
| :--- | :---: | :---: | :---: | :---: | :---: |
| M01 | 30 | 30 | 0 | 0 | 100.0% |
| M02 | 30 | 29 | 1 | 0 | 96.7% |
| M03 | 30 | 28 | 2 | 0 | 93.3% |
| M04 | 30 | 29 | 1 | 0 | 96.7% |
| M05 | 30 | 28 | 2 | 0 | 93.3% |
| M06 | 30 | 29 | 1 | 0 | 96.7% |
| **TOTAL GERAL** | 180 | **173** | **7** | **0** | **96.1%** |

# 2. Avaliação Sistemática por Módulo

## M01: Domínio (regras puras)
*Artefatos:* `server/src/domain/*` (hex, gathering, movement, game-content, admin-edits, audit-chain)

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Funções puras pequenas, sem I/O; um conceito por arquivo (`movement.ts`, `admin-edits.ts`).
*   **POV 02 (Lógica):** 🟢 **APROVADO.** Distância/adjacência em coordenadas cúbicas O(1); fórmula de coleta testada contra valor esperado (5454 ms, medido 5438–5444 ms no smoke).
*   **POV 03 (Heurística):** 🟢 **APROVADO.** Regras expressas como validações nomeadas (`BUSY`, `NOT_ADJACENT`, `NO_SUCH_TILE`) que a UI traduz direto.
*   **POV 04 (Semântica):** 🟢 **APROVADO.** Pesos e quantidades em inteiros (gramas); `ActionType` e motivos como uniões literais; `resourceId: string|null` explícito para MOVE.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Biomas, skills e ferramentas fiéis ao cânone (correção Fibra/Colinas → Frutas/Montanha registrada no log).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Sem monetização no escopo; o domínio protege o valor do jogo (escassez real de recursos por hexágono).
*   **POV 07 (Segurança):** 🟢 **APROVADO.** `validateContent` rejeita conteúdo com referências quebradas antes de chegar ao banco.
*   **POV 08 (RBAC):** 🟢 **APROVADO.** Domínio não decide papel; a regra de admin vive na aplicação (separação correta).
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** Estoque do hexágono nunca negativo e ganho limitado ao peso livre (`gathering`); conservação testada.
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** Sem dados pessoais no domínio.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Não se aplica a interação física; tempos de ação (3–8 s) dimensionados para jogo idle.
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Resultados determinísticos dado o RNG semeado: o jogador não percebe arbitrariedade.
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** Funções sem estado: reexecução é segura (base da idempotência do resolvedor).
*   **POV 14 (Performance):** 🟢 **APROVADO.** Viewport e biomas O(r²) com r ≤ 20 (≤ 1261 hexágonos).
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** Sem estado compartilhado; concorrência tratada nas camadas de transação.
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** `terrainLabel` fornece nomes textuais usados pela UI acessível.
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet `--tudo` PASS; nenhum item de dívida no domínio novo.
*   **POV 18 (CI/CD):** 🟢 **APROVADO.** Testes unitários dedicados (domain/*), incluindo cadeia de hash com adulteração/remoção/reordenação.
*   **POV 19 (Picos):** 🟢 **APROVADO.** Custo por requisição limitado e independente da carga.
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Peso máximo de inventário (30 000 g) e peso por item validados; `validateItemEdit` barra peso ≤ 0.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Sem gatilhos de compra; progressão por skill com trava explícita (skill lock) a critério do jogador.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** Domínio é a 3ª barreira (após esquema HTTP e caso de uso), seguida das CHECKs do banco.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Sem dependência de periféricos.
*   **POV 24 (Soberania):** 🟢 **APROVADO.** Sem segredos; conteúdo é dado versionado (`alpha.json`).
*   **POV 25 (CX):** 🟢 **APROVADO.** Mensagens de erro estáveis permitem textos claros no cliente.
*   **POV 26 (Riscos):** 🟢 **APROVADO.** Conteúdo inválido falha cedo (`InvalidContentError`) em vez de corromper o mundo.
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** Raio do viewport limitado a 20 no domínio de consulta: impede consultas caras.
*   **POV 28 (WORM):** 🟢 **APROVADO.** `audit-chain.ts`: SHA-256 encadeado sobre JSON canônico; detecção testada.
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** Respeita DEC-11 (movimento como job) e o cânone dos biomas.
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** CPU desprezível; nenhuma dependência externa.

## M02: Aplicação (casos de uso e portas)
*Artefatos:* `server/src/application/*` (start-gather, start-move, resolve-job, reconcile-jobs, relay-outbox, presence, accounts, characters, queries, admin)

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Um caso de uso por arquivo; dependências por portas (`ports.ts`, `identity-ports.ts`, `admin-ports.ts`).
*   **POV 02 (Lógica):** 🟢 **APROVADO.** Resolvedor com reivindicação idempotente: segunda resolução devolve `SKIPPED` (teste memória e PG).
*   **POV 03 (Heurística):** 🟢 **APROVADO.** Fluxo comando → job → evento coerente com a UI (ação em andamento + conclusão por evento).
*   **POV 04 (Semântica):** 🟢 **APROVADO.** Resultados como uniões discriminadas (`ok`/`reason`); sem exceções para fluxo de negócio.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Cancelamentos com motivo (`OFFLINE`, `TARGET_GONE`) refletem a regra de presença (DEC-12).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Sem fluxo monetário; nenhum caminho de duplicação de item (claim único + transação).
*   **POV 07 (Segurança):** 🟢 **APROVADO.** Autorização por dono em toda leitura/comando (`viewCharacter` → FORBIDDEN/NOT_FOUND); senhas scrypt N=2^17.
*   **POV 08 (RBAC):** 🟢 **APROVADO.** `admin.ts` exige `role === admin`; papel só concedido pelo CLI (`grantRole`), sem rota HTTP.
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** Job + flag BUSY + outbox na mesma transação: sem item creditado sem evento nem evento sem item.
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** Dados mínimos (e-mail + hash); sem perfil comportamental.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Não se aplica (camada sem interface).
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Erros específicos (BUSY, NAME_TAKEN, WEIGHT_OVERFLOW) viram mensagens claras.
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** Reconciliador recupera ação cujo gatilho se perdeu; relay at-least-once com dedupe por eventId.
*   **POV 14 (Performance):** 🟢 **APROVADO.** Consultas por chave; lote do reconciliador/relay limitado (`batchSize`).
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** Teste PG: segunda ação concorrente recusada com BUSY; trilha serializada por advisory lock.
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** Não se aplica (sem interface).
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet PASS; `useAccount`/hooks refatorados para S4.
*   **POV 18 (CI/CD):** 🟢 **APROVADO.** Casos de uso cobertos contra os dois adaptadores (contratos memória + PGlite); 99,1% linhas.
*   **POV 19 (Picos):** 🟢 **APROVADO.** Trabalho assíncrono sai do caminho da requisição (fila como gatilho).
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Peso recalculado em transação; `WEIGHT_OVERFLOW` impede edição que estouraria inventários.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Sem monetização; nenhuma mecânica de pressão.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** Validação repetida aqui mesmo com esquema HTTP já aplicado.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Sem dependência de periféricos.
*   **POV 24 (Soberania):** 🟢 **APROVADO.** Tokens opacos, apenas SHA-256 armazenado.
*   **POV 25 (CX):** 🟢 **APROVADO.** Comportamento previsível: o estado exibido é sempre reconsultado do servidor.
*   **POV 26 (Riscos):** 🟢 **APROVADO.** Reconciliador periódico e outbox tornam a perda de Redis recuperável.
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** Rate limit aplicado na borda; casos de uso não expõem enumeração (respostas genéricas no login).
*   **POV 28 (WORM):** 🟡 **ALERTA.** Cadeia SHA-256 e append-only atendem WORM, mas **não há regra de duas pessoas** para edições administrativas sensíveis (ex.: remover tile). Plano: aprovação dupla para TILE_DELETE.
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** DEC-11, DEC-12, DEC-15 respeitadas; transactional outbox conforme o Manifesto.
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** Sem polling caro: a fila acorda o trabalho, o reconciliador é periódico e limitado.

## M03: Persistência PostgreSQL e migrações
*Artefatos:* `server/src/adapters/postgres/*`, `server/migrations/001–005`

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Um adaptador por porta; SQL parametrizado; `toView`/`toAuditRecord` extraídos.
*   **POV 02 (Lógica):** 🟢 **APROVADO.** `splitStatements` ciente de strings e dollar-quoting (testado com `$$`, `$tag$`, `;` em comentário).
*   **POV 03 (Heurística):** 🟢 **APROVADO.** Migrações só para frente, idempotentes (segunda execução não reaplica nada — teste).
*   **POV 04 (Semântica):** 🟢 **APROVADO.** CHECKs no banco: peso ≥ 0 e ≤ máximo, quantidade > 0, tipos de ação/recurso; UUIDs; e-mail/nome únicos.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Modelo relacional fiel ao domínio (inventário por item, recursos por hexágono em JSONB).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Integridade dos dados protege o valor da economia do jogo.
*   **POV 07 (Segurança):** 🟢 **APROVADO.** 100% consultas parametrizadas (sem concatenação de entrada do usuário).
*   **POV 08 (RBAC):** 🟢 **APROVADO.** Trigger torna `admin_audit` append-only; não há caminho de app para UPDATE/DELETE.
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** `CHECK (inventory_weight_current <= inventory_weight_max)` garante a regra mesmo contra bug de aplicação.
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** Armazena apenas e-mail e hash de senha; sessões com hash do token.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Não se aplica.
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Não se aplica (sem interface).
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** `FOR UPDATE SKIP LOCKED` no outbox; transação por unidade de trabalho com rollback.
*   **POV 14 (Performance):** 🟢 **APROVADO.** Índices por chave de acesso; viewport por faixa de coordenadas.
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** Reivindicação do job por UPDATE condicional; advisory lock na trilha; sem leitura-depois-escrita sem trava.
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** Não se aplica.
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet PASS (S3 de `pg-game-queries` corrigido).
*   **POV 18 (CI/CD):** 🟡 **ALERTA.** Contratos rodam sobre PGlite localmente, mas **19 testes de PostgreSQL real só rodam na CI, que nunca executou**; e há **1 falha intermitente aberta** do contrato GameStore/PGlite (1 em 6 execuções, não reproduzida desde então). Plano: executar a CI e repetir com `--runInBand` até isolar a causa.
*   **POV 19 (Picos):** 🟢 **APROVADO.** Pool de conexões; consultas curtas e indexadas.
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Pesos em gramas inteiras com CHECK; estoques não negativos.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Não se aplica.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** Última barreira: as CHECKs do banco valem mesmo se as camadas acima falharem.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Não se aplica.
*   **POV 24 (Soberania):** 🟢 **APROVADO.** `DATABASE_URL` só por ambiente; `loadConfig` nunca ecoa segredos.
*   **POV 25 (CX):** 🟢 **APROVADO.** Não se aplica.
*   **POV 26 (Riscos):** 🟡 **ALERTA.** Runbook `docs/runbooks/backup-e-restauracao.md` (RPO ≤ 5 min / RTO ≤ 1 h propostos ao PO; Redis fora do backup por ser só gatilho) e ensaio automático `scripts/backup-drill.sh` no job `system` (dump → banco novo → contagens + trigger da auditoria). **Ainda não executado** (sem Docker local; CI depende do push), e **eliminações LGPD posteriores ao backup ressuscitam** até existir registro externo de eliminações.
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** Sem endpoint de consulta livre; limites de lote em todas as varreduras.
*   **POV 28 (WORM):** 🟢 **APROVADO.** Trilha append-only por trigger + `previous_hash/entry_hash` NOT NULL e UNIQUE; adulteração com trigger desligado é detectada (`audit-tamper.test.ts`).
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** Migração 005 fail-fast documentada; segue a regra "nunca editar migração aplicada".
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** Um único PostgreSQL; JSONB evita tabelas auxiliares para recursos.

## M04: Borda: API HTTP e gateway WebSocket
*Artefatos:* `server/src/adapters/http/*`, `server/src/adapters/ws/event-gateway.ts`

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Rotas finas delegando a casos de uso; erros mapeados em `errors.ts`.
*   **POV 02 (Lógica):** 🟢 **APROVADO.** `?radius=` validado como padrão de string e convertido explicitamente (sem coerção implícita).
*   **POV 03 (Heurística):** 🟢 **APROVADO.** API REST previsível (`/v1/characters/:id/actions/*`); recursos aninhados por dono.
*   **POV 04 (Semântica):** 🟢 **APROVADO.** Esquemas JSON estritos (`additionalProperties:false`, `coerceTypes:false`); corpo ≤ 16 KB.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Rotas espelham os verbos do jogo (coletar, mover, travar skill).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Catálogo público cacheável pelo cliente; demais rotas autenticadas.
*   **POV 07 (Segurança):** 🟢 **APROVADO.** Cookie HttpOnly+Secure+SameSite=Strict; Origin allowlist no WS (CSWSH); 500 genérico; nosniff/no-store/no-referrer.
*   **POV 08 (RBAC):** 🟢 **APROVADO.** Rotas `/v1/admin/*` retornam 401/403 (testado para jogador e anônimo, incluindo `/audit/verify`).
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** `playerId` removido das respostas; IDs de terceiros não vazam.
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** LGPD art. 18: `GET /v1/accounts/me/export` (anexo JSON, sem hash de senha nem dados de terceiros) e `DELETE /v1/accounts/me` com reconfirmação de senha, limite anti força bruta, anonimização (trilha WORM preservada) e apagamento de personagens/jobs/eventos; contratos memória+PG, smoke ponta a ponta e painel no `/play`.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Não se aplica (API).
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Códigos de erro estáveis traduzidos pelo cliente (`ERROR_MESSAGES`).
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** WS reconecta com backoff no cliente e eventos são deduplicados por `eventId`; HTTP idempotente onde cabe.
*   **POV 14 (Performance):** 🟢 **APROVADO.** Fastify + `ws` com `maxPayload: 1024`; smoke: respostas na casa de milissegundos.
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** BUSY decidido em transação: duplo clique na coleta devolve 409 sem efeito duplo.
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** Não se aplica (API); as mensagens acessíveis vivem em M06.
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet PASS.
*   **POV 18 (CI/CD):** 🟢 **APROVADO.** Teste contra servidor real em loopback (sem `inject`), cobrindo 401/403/404/429/500.
*   **POV 19 (Picos):** 🟡 **ALERTA.** **Gateway WS guarda as conexões na memória do processo**: com mais de uma instância, um evento relayado por outra instância não chega ao socket (o cliente só se recupera ao reconsultar). Hoje é uma instância só. Plano: fan-out via Redis pub/sub antes de escalar horizontalmente.
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Não se aplica.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Não se aplica.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** 1ª barreira: esquema; 2ª: caso de uso; 3ª: banco.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Não se aplica.
*   **POV 24 (Soberania):** 🟢 **APROVADO.** Nenhum segredo em resposta ou log (serializador padrão não registra cabeçalhos).
*   **POV 25 (CX):** 🟢 **APROVADO.** Respostas consistentes e rápidas.
*   **POV 26 (Riscos):** 🟢 **APROVADO.** Encerramento elegante em SIGTERM/SIGINT (`onShutdown`).
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** Limite global por IP 20 req/s com `Retry-After`; auth 10/min; **teto de 5 sockets WS por jogador (429)**; TRUST_PROXY só para proxies listados (DEC-14).
*   **POV 28 (WORM):** 🟢 **APROVADO.** `GET /v1/admin/audit` e `/audit/verify` expõem a trilha e a verificação só a admins.
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** DEC-13 (stack) e DEC-14 respeitadas.
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** Processo único leve; sem dependências pagas.

## M05: Fila, composição, empacotamento e CI
*Artefatos:* `server/src/adapters/queue/*`, `server/src/main/*`, `server/Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Composições raiz separadas (`index.ts` produção, `dev.ts` memória) sobre o mesmo `startRuntime`.
*   **POV 02 (Lógica):** 🟢 **APROVADO.** `startPeriodic` nunca sobrepõe execuções (teste).
*   **POV 03 (Heurística):** 🟢 **APROVADO.** `grant-role` como CLI simples; `smoke.mjs` reproduz o fluxo do jogador com uma linha.
*   **POV 04 (Semântica):** 🟢 **APROVADO.** `loadConfig` acumula todos os erros e sai com 78 sem ecoar valores.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Fila é só gatilho; a verdade é o banco (Manifesto).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Infra mínima: PostgreSQL + Redis + 1 processo.
*   **POV 07 (Segurança):** 🟢 **APROVADO.** Imagem multi-stage, usuário não-root; `dev.ts` recusa `NODE_ENV=production`.
*   **POV 08 (RBAC):** 🟢 **APROVADO.** Admin só pelo CLI com acesso ao banco.
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** Job agendado com `jobId` determinístico (dedupe no BullMQ).
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** Não se aplica.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Não se aplica.
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Logs estruturados (pino) com contexto.
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** Redis indisponível não perde ação: reconciliador resolve jobs vencidos (teste PG).
*   **POV 14 (Performance):** 🟢 **APROVADO.** Worker BullMQ assíncrono; relay do outbox em lote.
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** Claim idempotente torna seguro o gatilho duplicado (fila + reconciliador).
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** Não se aplica.
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet PASS.
*   **POV 18 (CI/CD):** 🟡 **ALERTA.** Pipeline com jobs `server` e `system` (compose + smoke) definido e validado em YAML, mas **nunca executado** (o push depende do PO); Redis/BullMQ, imagem Docker e Compose **não verificados localmente** (sem Docker). Plano: push + CI verde (T-501).
*   **POV 19 (Picos):** 🟡 **ALERTA.** Teste de carga existe (`scripts/load.mjs`, ciclo real do cliente, IP por jogador) e foi medido **só na composição dev**: 50 jogadores → p95 HTTP 135 ms, evento p95 227 ms após o prometido, 0 perdas; 200 jogadores → **satura** (p95 1,8 s), com perfil de CPU mostrando processo ~55% ocioso: gargalo é a fila única + `structuredClone` do adaptador em memória (só dev). Autenticação em rajada é limitada por projeto (scrypt N=2^17: ~128 MiB e ~0,1 s por hash, 4 em paralelo). **Caminho de produção (PG+BullMQ) não medido**: passo de carga com orçamentos adicionado ao job `system`, que depende do push (T-501).
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Não se aplica.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Não se aplica.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** Healthcheck da imagem + `/healthz`.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Não se aplica.
*   **POV 24 (Soberania):** 🟢 **APROVADO.** Segredos só por ambiente; `.env*` ignorados pelo git.
*   **POV 25 (CX):** 🟢 **APROVADO.** Não se aplica.
*   **POV 26 (Riscos):** 🟢 **APROVADO.** Reconciliador e outbox recuperam o estado após queda de qualquer componente.
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** Limites configurados na composição (`runtime.ts`).
*   **POV 28 (WORM):** 🟢 **APROVADO.** Não se aplica.
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** DEC-13 respeitada; versões exatas; `npm audit` 0 vulnerabilidades.
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** Composição de baixo custo; nada pago.

## M06: Cliente `/play` (Next.js)
*Artefatos:* `src/app/play/page.tsx`, `src/hooks/useGame.ts`, `src/components/play/*`, `src/lib/game-client/*`, `next.config.ts`

*   **POV 01 (Clean Code):** 🟢 **APROVADO.** Hooks de responsabilidade única (`useFeedback`, `useWorld`, `useEventFeed`, `useAccount`); componentes pequenos.
*   **POV 02 (Lógica):** 🟢 **APROVADO.** `hex-layout.ts` e `actionProgress` testados; reconexão com backoff limitado.
*   **POV 03 (Heurística):** 🟢 **APROVADO.** Menu contextual no hexágono com as ações possíveis ali; feedback imediato.
*   **POV 04 (Semântica):** 🟢 **APROVADO.** Protocolo tipado (`protocol.ts`), `parseEvent` rejeita mensagens malformadas.
*   **POV 05 (Hermenêutica):** 🟢 **APROVADO.** Vocabulário do jogo (Floresta, Montanha, Planície; skills em português).
*   **POV 06 (Negócios):** 🟢 **APROVADO.** Sem monetização nesta fase.
*   **POV 07 (Segurança):** 🟢 **APROVADO.** CSP com nonce por requisição + `strict-dynamic` em `/play` (middleware; página dinâmica para o nonce bater), verificada **no navegador** em dev e em build de produção: handlers inline injetados bloqueados (`script-src-attr`), `eval` bloqueado em produção (`EvalError`), `connect-src` só permite o WS do jogo; 0 scripts inline sem nonce. HSTS 1 ano; nosniff/DENY/referrer/permissions. Ressalva: `strict-dynamic` admite scripts criados por script confiável (comportamento da especificação).
*   **POV 08 (RBAC):** 🟢 **APROVADO.** O cliente não decide papel; tudo validado no servidor.
*   **POV 09 (Integridade Econômica):** 🟢 **APROVADO.** O estado exibido vem sempre do servidor (reconsulta a cada evento/reconexão).
*   **POV 10 (Consumidor/LGPD):** 🟢 **APROVADO.** Sem coleta de dados além de e-mail; sem rastreadores.
*   **POV 11 (Ergonomia):** 🟢 **APROVADO.** Hexágono de 28 px de raio (~48 px de largura) acima do alvo de toque de 44 px.
*   **POV 12 (Psicologia):** 🟢 **APROVADO.** Barra de progresso da ação, estado de conexão, banner de erro dispensável.
*   **POV 13 (Resiliência):** 🟢 **APROVADO.** Desconexão mostrada; reconexão automática reconsulta o mundo.
*   **POV 14 (Performance):** 🟢 **APROVADO.** Duas requisições por atualização; viewport raio 6.
*   **POV 15 (Concorrência):** 🟢 **APROVADO.** Comandos aguardam o servidor; BUSY do servidor evita ação dupla.
*   **POV 16 (Acessibilidade):** 🟢 **APROVADO.** Mapa como `grid`/`gridcell` com `aria-label`, `aria-selected`, tabIndex e teclado; contraste medido: texto 13,3:1, secundário 6,7:1, seleção ≥ 3,72:1 em todo terreno (WCAG 1.4.11), inicial do terreno (1.4.1).
*   **POV 17 (Gauntlet):** 🟢 **APROVADO.** Gauntlet PASS; módulo sem itens de dívida.
*   **POV 18 (CI/CD):** 🟢 **APROVADO.** 45 suítes/271 testes; 100% no módulo; smoke ponta a ponta através do proxy do Next verde.
*   **POV 19 (Picos):** 🟢 **APROVADO.** Cliente estático; carga recai sobre o servidor (M04/M05).
*   **POV 20 (Grandezas do Domínio):** 🟢 **APROVADO.** Peso exibido em kg formatado a partir de gramas.
*   **POV 21 (Economia Comportamental):** 🟢 **APROVADO.** Sem dark patterns.
*   **POV 22 (Defesa em Profundidade):** 🟢 **APROVADO.** Validação no cliente só para UX; o servidor é a autoridade.
*   **POV 23 (Hardware):** 🟢 **APROVADO.** Mouse, toque e teclado.
*   **POV 24 (Soberania):** 🟡 **ALERTA.** O código só lê `PIXELLAB_API_KEY` no servidor e os guias foram corrigidos, mas **as chaves Pixellab/Brave expostas em disco ainda não foram trocadas** (ação do PO).
*   **POV 25 (CX):** 🟢 **APROVADO.** Interface limpa, tema escuro coerente.
*   **POV 26 (Riscos):** 🟢 **APROVADO.** Falha de rede não perde estado (reconsulta).
*   **POV 27 (Anti-Abuso):** 🟢 **APROVADO.** O cliente não amplifica requisições (sem polling; eventos por WS).
*   **POV 28 (WORM):** 🟢 **APROVADO.** Não se aplica (trilha no servidor).
*   **POV 29 (Governança/MOM):** 🟢 **APROVADO.** DEC-16 (Strangler Fig): `/play` novo, `/game` legado preservado até decisão do PO.
*   **POV 30 (Custo em Nuvem):** 🟢 **APROVADO.** Mesma origem via rewrite: sem infraestrutura extra.

# 4. Apontamento dos Alertas & Plano de Ação

| # | Célula | Lacuna | Ação | Dono |
| :---: | :--- | :--- | :--- | :--- |
| 1 | M02 × POV 28 | Cadeia SHA-256 e append-only atendem WORM, mas **não há regra de duas pessoas** para edições administrativas sensíveis (ex.: remover tile). | aprovação dupla para TILE_DELETE. | Engenharia |
| 2 | M03 × POV 18 | Contratos rodam sobre PGlite localmente, mas **19 testes de PostgreSQL real só rodam na CI, que nunca executou**; e há **1 falha intermitente aberta** do contrato GameStore/PGlite (1 em 6 execuções, não reproduzida desde então). | executar a CI e repetir com `--runInBand` até isolar a causa. | Engenharia |
| 3 | M03 × POV 26 | Runbook `docs/runbooks/backup-e-restauracao.md` (RPO ≤ 5 min / RTO ≤ 1 h propostos ao PO; Redis fora do backup por ser só gatilho) e ensaio automático `scripts/backup-drill.sh` no job `system` (dump → banco novo → contagens + trigger da auditoria). **Ainda não executado** (sem Docker local; CI depende do push), e **eliminações LGPD posteriores ao backup ressuscitam** até existir registro externo de eliminações. | Ação do PO. | PO |
| 4 | M04 × POV 19 | **Gateway WS guarda as conexões na memória do processo**: com mais de uma instância, um evento relayado por outra instância não chega ao socket (o cliente só se recupera ao reconsultar). Hoje é uma instância só. | fan-out via Redis pub/sub antes de escalar horizontalmente. | Engenharia |
| 5 | M05 × POV 18 | Pipeline com jobs `server` e `system` (compose + smoke) definido e validado em YAML, mas **nunca executado** (o push depende do PO); Redis/BullMQ, imagem Docker e Compose **não verificados localmente** (sem Docker). | push + CI verde (T-501). | PO |
| 6 | M05 × POV 19 | Teste de carga existe (`scripts/load.mjs`, ciclo real do cliente, IP por jogador) e foi medido **só na composição dev**: 50 jogadores → p95 HTTP 135 ms, evento p95 227 ms após o prometido, 0 perdas; 200 jogadores → **satura** (p95 1,8 s), com perfil de CPU mostrando processo ~55% ocioso: gargalo é a fila única + `structuredClone` do adaptador em memória (só dev). Autenticação em rajada é limitada por projeto (scrypt N=2^17: ~128 MiB e ~0,1 s por hash, 4 em paralelo). **Caminho de produção (PG+BullMQ) não medido**: passo de carga com orçamentos adicionado ao job `system`, que depende do push (T-501). | Ação do PO. | Engenharia |
| 7 | M06 × POV 24 | O código só lê `PIXELLAB_API_KEY` no servidor e os guias foram corrigidos, mas **as chaves Pixellab/Brave expostas em disco ainda não foram trocadas** (ação do PO). | Ação do PO. | PO |

# 5. Veredito Pericial Final

Células contadas: 173 🟢, 7 🟡, 0 🔴, de 180. Conformidade **C = 173/180 = 96.1%**.

**Veredito: ✅ APROVADO (PASS).**

Leitura honesta: a 1ª emissão (2026-12-06) ficou exatamente no limiar (171/180 = 95,0%), sem nenhum alerta rebaixado para alcançá-lo. Esta revisão (2026-12-07) converte M04 × POV 10 (LGPD) e M06 × POV 07 (CSP, verificada no navegador em dev e produção) por **entrega com evidência**, não por reclassificação. Dois alertas (M03 × POV 18 e M05 × POV 18) só se resolvem com a CI executada, o que depende de push pelo PO. A Fase I está aprovada **condicionalmente** para alfa com uma única instância, sem lançamento público; backup (M03 × POV 26) e teste de carga (M05 × POV 19) são pré-requisitos de abertura ao público.

Reprodução: `node ferramentas/audit-matrix.mjs docs/auditoria_mestre_multidimensional_360.md`.
