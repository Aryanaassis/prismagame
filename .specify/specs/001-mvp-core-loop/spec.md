# 001 — MVP: Ciclo de Ação Central (Alfa Interna) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-07 · **Status:** APPROVED (Q1–Q9 aprovadas pelo PO como regra do MVP: DEC-43; Q10 resolvida por DEC-29)
> **Fonte canônica:** Manifesto Cap. VI Art. 1 (escopo do MVP), Cap. II Art. 1–3 (esquema, Fluxo de Ação, mapa). Arquitetura: [`docs/central-system.md`](../../../docs/central-system.md).

## User Stories

- **P1** — Como jogador, eu quero criar uma conta e um personagem, para entrar no mundo persistente.
- **P1** — Como jogador, eu quero iniciar uma coleta num hexágono e receber o resultado ao fim do timer, para progredir mesmo sem ficar clicando.
- **P1** — Como jogador, eu quero ver minha skill subir com o uso e a coleta ficar mais rápida, para sentir progressão (pergunta central do MVP).
- **P1** — Como jogador, eu quero travar uma skill, para que ela não suba nem desça.
- **P2** — Como jogador, eu quero ver meu inventário com peso atual e máximo.
- **P2** — Como jogador, eu quero me mover entre hexágonos vizinhos e ver só a janela do mapa ao meu redor.
- **P2** — Como designer, eu quero editar tiles (terreno, recursos) e itens, para popular o mundo da Alfa.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Coleta válida cria um job
  Given um personagem livre no tile (0,0) de Floresta com 100 unidades de madeira
  And com a skill Woodcutting
  When ele envia ACTION_START(GATHER, wood, (0,0))
  Then o servidor responde ACCEPTED com jobId e completesAt calculado no servidor
  And o personagem fica ocupado com esse job

Scenario: Rejeições do Fluxo de Ação (Cap. II Art. 2)
  Given um personagem
  When ele inicia uma ação estando ocupado          Then a resposta é REJECTED(BUSY)
  When ele inicia uma ação em outro tile            Then a resposta é REJECTED(NOT_AT_LOCATION)
  When o tile não tem o recurso                     Then a resposta é REJECTED(RESOURCE_UNAVAILABLE)
  When a ação exige ferramenta que ele não tem      Then a resposta é REJECTED(MISSING_TOOL)
  When a sessão é inválida                          Then a resposta é REJECTED(UNAUTHENTICATED)

Scenario: Resolução atômica
  Given um job PENDING vencido
  When o worker o resolve
  Then numa única transação: o tile perde X, o inventário ganha X, o peso sobe, a skill pode subir, o personagem é liberado
  And um evento ACTION_COMPLETED é publicado para o jogador

Scenario: Idempotência — nenhum recurso duplicado
  Given um job PENDING vencido
  When dois workers tentam resolvê-lo ao mesmo tempo
  Then exatamente uma resolução aplica efeitos e a outra é no-op

Scenario: Nenhuma ação perdida
  Given um job PENDING cujo gatilho na fila foi perdido
  When o reconciliador roda
  Then o job é resolvido

Scenario: Skill travada
  Given a skill Woodcutting travada
  When uma coleta é resolvida
  Then o valor da skill não muda

Scenario: Excesso de peso
  Given um personagem sem peso livre para ao menos 1 unidade do recurso
  When ele inicia a coleta
  Then a resposta é REJECTED(OVERWEIGHT)
  And se houver espaço só para parte do rendimento, a resolução limita a quantidade ao peso livre
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | Conta com e-mail único e senha com hash+salt (scrypt); nunca senha em claro | P1 |
| FR-002 | Personagem com nome único, atributos base 10, saúde/vigor/mana 100, posição axial (Cap. II 1.2) | P1 |
| FR-003 | Skills armazenadas como inteiro ×10 (10.0 = 100), teto total 7000, flag `is_locked` (Cap. II 1.2–1.3) | P1 |
| FR-004 | Peso em gramas; inventário rejeita excesso de `inventory_weight_max` | P1 |
| FR-005 | `StartAction` valida: autenticação, ocupado, localização, recurso, ferramenta, skill (Cap. II Art. 2) | P1 |
| FR-006 | Duração calculada só no servidor: `base_time / (1 + skill * 0.01)` (Cap. II Art. 2), `skill` em pontos de exibição | P1 |
| FR-007 | Job persistido na mesma transação que marca o personagem ocupado | P1 |
| FR-008 | Resolução idempotente (transição condicional PENDING→RESOLVING) e atômica | P1 |
| FR-009 | Reconciliador resolve jobs vencidos cujo gatilho se perdeu | P1 |
| FR-010 | Notificação via WebSocket autenticado, a partir de outbox transacional | P1 |
| FR-011 | Viewport: servidor devolve tiles num raio configurável (padrão 20) ao redor do personagem (Cap. II Art. 3) | P2 |
| FR-012 | Movimento apenas para hexágono vizinho, como ação com timer | P2 |
| FR-013 | Editor Cartográfico e Editor de Itens restritos ao papel admin, com trilha de auditoria | P2 |
| FR-014 | Conteúdo da Alfa: 3 biomas, 3 recursos, 1 ferramenta inicial (Machado Primitivo) | P2 |

## Success Criteria

- [x] SC-001: 0 perdas e 0 duplicações em teste de concorrência (≥ 1.000 resoluções concorrentes) e de falha induzida — `gather-flow.test.ts` "SC-001" (1.000 personagens, gatilhos ×3 concorrentes) e "falha no meio da resolução faz rollback total"; contrato memória+PGlite. Concorrência multi-conexão em PostgreSQL real: T-105 (CI do GitHub)
- [x] SC-002: cobertura de testes > 80% no `server/` (critério Cap. VI) — 99,25% linhas, 93,88% ramos (2026-12-07)
- [x] SC-003: Gauntlet PASS em `server/` sem baseline (código novo nasce limpo) — `npm run ci`: PASS, 0 regressões (2026-12-07)
- [x] SC-004: loop "coletar → skill sobe → coleta mais rápida" demonstrado ponta a ponta — `gather-flow.test.ts` "SC-004"; smoke do processo real (`scripts/smoke.mjs`: SMOKE OK, 2026-12-07)
- [x] SC-005: 99% dos jobs resolvidos em ≤ 2 s após `completes_at` — `npm run test:latency` (PostgreSQL real em PGlite, 300 jobs em rajada): p99 666 ms; carga ao vivo (`scripts/load.mjs`, 50 jogadores, 60 s, composição dev): evento p95 153 ms, máx 218 ms, 0 eventos perdidos (2026-12-07)

## Key Entities (arquivos tocados)

| Entidade | Arquivo | O que muda |
|----------|---------|------------|
| Domínio | `server/src/domain/*` | novo — regras puras |
| Casos de uso + portas | `server/src/application/*` | novo |
| Adaptadores | `server/src/adapters/*` | novo — Postgres, Redis, WS, HTTP |
| Migrações | `server/migrations/*` | novo — esquema canônico |
| Cliente | `src/components/game/*` | consome o servidor (fase final do MVP) |

## Edge Cases

- [x] Personagem desconecta durante a ação (Cap. II: validação final "vivo e online?") — cancelada sem efeitos (Q4): `gather-flow.test.ts` "personagem offline no vencimento", `presence.test.ts`
- [x] Recurso do tile esgota entre início e fim (outro jogador coletou) — resultado limitado ao disponível: `gather.test.ts` "limita ao que resta no tile" e "tile esgotado durante a ação"
- [x] Inventário enche entre início e fim — resultado limitado ao peso disponível: `gather.test.ts` "limita ao peso livre"
- [x] Skill no teto total (7000) — ganho limitado ao que resta, sem perda em outra skill (provisório, Q3): `skills.test.ts` "não ultrapassa o teto total"
- [x] Relógio: `completes_at` sempre do servidor; tolerância de atraso do worker medida — `gather.test.ts` "devolve a duração calculada no servidor"; atraso medido em SC-005

## Assumptions / Questões abertas ao PO (nenhuma fórmula foi inventada)

| ID | Lacuna no manifesto | Tratamento provisório |
|---|---|---|
| Q1 | Quantidade coletada "baseada na skill" — fórmula ausente | Parâmetro de conteúdo por recurso (`yield_base`, `yield_per_skill_point`), valores PROVISÓRIOS |
| Q2 | Chance de ganho de skill — fórmula ausente | Parâmetro de conteúdo (`gain_chance`, `gain_amount`), PROVISÓRIO |
| Q3 | Teto de 700.0: ao atingir, uma skill destravada cai? (modelo Ultima Online) | Não implementado no MVP: ao atingir o teto, ganho é bloqueado |
| Q4 | Ação de personagem offline é cancelada (Cap. II) — e os recursos? | Cancelar sem efeito; sem custo no MVP (não há insumos na coleta) |
| Q5 | `inventory_weight_max` "com base em strength" — fórmula ausente | Valor fixo 30000 g (default canônico do DDL) |
| Q6 | `skill` na fórmula de duração: pontos de exibição (10.0) ou armazenado (100)? | Pontos de exibição (efeito máximo 2× em 100.0) |
| Q7 | `base_time` por ação — valores ausentes | Parâmetro de conteúdo por recurso, PROVISÓRIO |
| Q8 | Duração "com base na skill **e na qualidade da ferramenta**" — a fórmula canônica só tem a skill | Só a skill (fórmula literal do Cap. II); qualidade de ferramenta fica para a Lei da Forja (Fase II) |
| Q9 | Teto **por skill** (ex.: 100.0 à la Ultima Online) — o manifesto só define o teto total | Sem teto individual no MVP; apenas o total de 7000 |
| Q10 | Tempo de movimento entre hexágonos — o manifesto não define (terreno? peso? skill?) | ~~Fixo no conteúdo~~ → **resolvida:** varia pelo bioma de destino (DEC-29, spec 003) |

## Referências (// Ref:)

- `// Ref:` `docs/Manifesto … Capítulo II …txt` Art. 1 (DDL), Art. 2 (Fluxo de Ação), Art. 3 (viewport)
- `// Ref:` `docs/Manifesto … Capítulo VI …txt` Art. 1 (escopo do MVP) e Art. 2 (critérios de saída da Alfa)
