# 019 — Carga realista e orçamentos por rota — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** concluída em 2026-12-10 (DEC-79 passo 1: medição em degraus 100/200/400 com perfil de CPU e memória no PostgreSQL 16.6 nativo)
> **Fontes:** DEC-79 (medir com carga realista → otimizar em TypeScript → portar só os trechos quentes provados → reescrever só se um orçamento continuar estourado por CPU); spec 001 SC-005 (p95 de evento); `scripts/load.mjs` (50 jogadores, 30 s, na CI).

## Contexto

- A carga da CI usa 50 jogadores por 30 s e um único orçamento de HTTP (p95 ≤ 250 ms) para todas as rotas. Não diz qual rota é cara, nem quanto de CPU e memória o servidor gasta.
- O PO decidiu a ordem (DEC-79): antes de otimizar ou portar qualquer coisa, medir com centenas de jogadores e com perfil de CPU e memória, e fixar orçamentos por rota.

## Escopo

- **Carga em degraus:** o script de carga sobe de 50 a centenas de jogadores (100, 200, 400) no caminho de produção (PostgreSQL + Redis), cada jogador fazendo o que o `/play` faz: ler estado e viewport, andar, coletar.
- **Orçamento por rota:** p95 e p99 de cada rota de jogo (estado, viewport, mover, coletar, área) e do atraso do evento, num arquivo versionado; a carga falha quando uma rota passa do seu orçamento.
- **Perfil do servidor:** CPU (perfil `--cpu-prof` do Node, com as funções mais quentes) e memória (RSS e heap no pico) durante cada degrau.
- **Relatório:** o resultado de cada degrau vai para a spec (tabela) e indica os trechos quentes que o passo 2 (otimizar em TypeScript) deve atacar.
- Fora: as otimizações em si (passo 2), portar para Rust (passo 3).

## User Stories

- **US-1:** como PO, sei quantos jogadores um servidor aguenta dentro dos orçamentos, e qual rota estoura primeiro.
- **US-2:** como desenvolvedor, sei onde o servidor gasta CPU e memória sob carga, antes de mexer em qualquer coisa.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Orçamento por rota
  Given o arquivo de orçamentos com p95 por rota
  When a carga termina e uma rota passa do seu p95
  Then o script sai com código 1 e diz qual rota e por quanto

Scenario: Degraus
  Given o servidor no caminho de produção
  When a carga roda em degraus de 100, 200 e 400 jogadores
  Then cada degrau relata p50/p95/p99 por rota, atraso do evento, CPU e memória no pico

Scenario: Perfil
  Given o servidor com perfil de CPU ligado
  When um degrau termina
  Then o relatório lista as funções que mais gastaram CPU
```

## Functional Requirements

- **FR-001:** `scripts/load.mjs` aceita degraus de jogadores e relata as métricas por rota (rota normalizada sem ids).
- **FR-002:** orçamentos por rota num arquivo versionado (`server/load-budgets.json`), lidos pela carga; a CI continua com 50 jogadores e passa a usá-los.
- **FR-003:** o servidor pode expor RSS e heap (rota interna ou log periódico) para a carga registrar o pico.
- **FR-004:** o perfil de CPU sai num arquivo `.cpuprofile` e um script resume as funções mais quentes.

## Success Criteria

- [x] SC-001: orçamentos por rota versionados (`server/load-budgets.json`) e aplicados pela carga da CI (`server/scripts/load.mjs`).
- [x] SC-002: degraus de 100, 200 e 400 jogadores medidos no PostgreSQL 16.6 nativo, com tabela nesta spec.
- [x] SC-003: perfil de CPU (`server/scripts/cpu-summary.mjs`) e memória (RSS e heap no pico) registrados abaixo.
- [x] SC-004: suíte verde, Gauntlet sem regressão, validador verde.

## Achados

- **Primeira medição (2026-12-10), a suíte do servidor:** a CI morria sem log desde a spec 008 ("The operation was canceled" aos ~4 min, longe do prazo). Medido aqui: a suíte com 2 processos chegava a **8,5 GB de RAM**, e um único arquivo, `pg-unit-of-work.test.ts`, a 8,5 GB e 445 s. Cada teste criava um Postgres (PGlite) do zero, rodava as 24 migrações e só fechava no fim do arquivo: centenas de bancos vivos no mesmo processo.
- **Correção:** as migrações rodam uma vez por processo e cada banco nasce de uma cópia do diretório migrado (`dumpDataDir`/`loadDataDir`); cada banco fecha no fim do seu teste. Medido: PGlite novo 5,5 s a frio, migrações 0,5 s, abrir da cópia 0,7 s. A suíte caiu para **2,7 GB e 345 s** (de 485 s); o arquivo, para 1,3 GB e 113 s.
- **Testado e descartado:** `workerIdleMemoryLimit` do Jest (8,8 GB, sem ganho: só recicla o processo entre arquivos). Inserir os hexágonos da semente num único `INSERT … unnest` não mudou o tempo dos contratos (sementes pequenas), mas fica, porque é o padrão do banco enxuto.
- **Transação em memória (o adaptador do servidor de desenvolvimento, do smoke e das provas ao vivo):** cada transação fazia `structuredClone` de todo o estado menos os hexágonos (personagens, jobs, o outbox inteiro, a auditoria): O(N) por ação, O(N²) numa sessão. Perfil de CPU do SC-001 (1.000 personagens): **92% da CPU em `structuredClone`**. Agora cada coleção passa por uma camada que copia só a entrada tocada, no primeiro acesso (`cloneOnTouch`). O outbox ganhou sequência própria (o `length + 1` repetia ids depois da eliminação de uma conta), cursor do primeiro não publicado e busca binária por id ao publicar. Medido: **SC-001 de 183.845 ms para 1.107 ms (166×)**.
- **Fica anotado:** o outbox em memória guarda todo o histórico (os testes leem `snapshot().events`); num servidor de desenvolvimento ligado por dias, cresce sem teto.
- **Primeira carga realista (100 jogadores, 60 s, PostgreSQL 16.6 nativo; `scripts/serve-measure.mjs` = a composição de produção com o agendador do processo no lugar do BullMQ):** já com 100 o p95 HTTP estourava (555 ms > 250). Perfil e `pg_stat_activity`: o servidor ficava ocioso mais da metade do tempo e o PostgreSQL também; o tempo ia em transações conversadeiras ("idle in transaction" em 198 de 284 amostras) e em ler demais.
  - **Caminhada:** todo passo, até ao vizinho, lia e montava os 4.921 hexes do raio 40 dentro da transação. Agora lê o disco de raio distância + 3 e só vai ao raio 40 quando o disco não basta; é exato (todo caminho que sai do disco de raio R custa ao menos (R + 1) passos mínimos), com teste de propriedade em 300 terrenos sorteados. Medido, nas mesmas condições: 102 → 162 req/s; p95 do mover 1.217 → 410 ms; heap no pico 92 → 37 MB.
  - **Leituras sem BEGIN/COMMIT** (`SqlDatabase.read`; no READ COMMITTED cada comando já tem seu instantâneo): a sessão de toda requisição, o estado e o viewport. O estado num só comando (personagem, skills e inventário com `json_agg`: 5 idas e voltas → 1); o `lockCharacter` de toda ação também (3 → 1). Comandos por transação: 8 → 6.
  - **Testado e descartado:** `FOR SHARE` no hex de quem anda (para andarilhos não se bloquearem). Num A/B, a diferença ficou dentro do ruído da máquina (o antivírus varia a vazão de 85 a 159 req/s entre rodadas iguais); sem número, não entrou.
  - **Ruído:** nesta máquina, rodadas iguais variam até 2× (antivírus). As medições definitivas da spec precisam de máquina quieta ou da CI; os sinais deterministas (comandos por transação, hexes lidos, alocação) valem aqui.
- **Próximo:** reaproveitar um banco por arquivo e limpar as tabelas entre testes (~20 ms em vez de 0,7 s); `gather-flow.test.ts` (203 s) e `game-content.test.ts` (92 s) são os próximos maiores.

## Medição em degraus (2026-12-10, PostgreSQL 16.6 nativo, `serve-measure.mjs` + `load.mjs` 100,200,400 · 20 s/degrau)

| Degrau | Entraram | Req/s | HTTP p50 / p95 / p99 (ms) | `GET character` p95 | `GET viewport` p95 | `POST move` p95 | Evento p95 (ms) | 5xx |
|---:|---:|---:|---|---:|---:|---:|---:|---:|
| 100 | 94/100 | 124,8 | 250,6 / 1.188,3 / 1.885,0 | 941,3 ms | 1.840,2 ms | 504,4 ms | 554 ms | 6 |
| 200 | 199/200 | 229,2 | 403,0 / 1.424,4 / 3.314,0 | 1.335,1 ms | 3.198,9 ms | 736,9 ms | 588 ms | 1 |
| 400 | 380/400 | 134,0 | 2.932,9 / 9.110,9 / 9.858,1 | 3.540,5 ms | 9.765,2 ms | 3.440,8 ms | 3.108 ms | 17 |

- **Pool e event loop (`serve-measure.mjs`):** 44.346 pedidos de conexão; **espera no pool p50 116,7 ms · p95 1.381,1 ms · p99 2.317,6 ms**; 11.560 transações (p50 33,8 ms, p95 170,6 ms, 6–11 comandos); 32.789 leituras avulsas; **atraso do event loop p50 11,0 ms · p95 13,9 ms · p99 25,4 ms**.
- **Memória no pico (688 amostras, incluindo carga inicial do mundo de 2,3M hexes):** RSS **825,3 MB** · Heap **273,1 MB**.
- **Perfil de CPU (`cpu-summary.mjs`, 518.325 amostras, 901,6 s totais):**
  1. `(idle)` — 79,8% (719.092 ms)
  2. `writev` — 2,1% (19.283 ms)
  3. `(garbage collector)` — 1,8% (16.603 ms)
  4. `rankNormalize @ world-noise.js:66` — 1,5% (13.843 ms, carga inicial do mundo)
  5. `corner @ world-noise.js:31` — 1,4% (12.657 ms, carga inicial)
  6. `(program)` — 0,9% (7.902 ms)
  7. `(anônima) @ world-noise.js:35` — 0,9% (7.821 ms, carga inicial)
  8. `drainage @ world-climate.js:193` — 0,6% (5.313 ms, carga inicial)
  9. `writeBuffer` — 0,5% (4.729 ms)
  10. `erodeOnce @ world-gen.js:141` — 0,5% (4.560 ms, carga inicial)
- **Diagnóstico para o passo 2 da DEC-79 (otimizar em TypeScript):** o processo Node fica **~80% ocioso** (event loop p95 13,9 ms); **não há gargalo de CPU em JS** (portanto nada justifica Rust ainda). O gargalo real sob 100–400 jogadores é **contenção do pool PostgreSQL (20 conexões)** agravada por: (1) `GET viewport` abrir duas consultas paralelas (`tilesInRadius` + `charactersInRadius`), (2) falta de índice em `characters (level, q_coord, r_coord)` para `charactersInRadius`, e (3) rajada inicial de `scrypt` (`POST /v1/accounts`/`sessions`).
