# 019 — Carga realista e orçamentos por rota — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (DEC-79: estratégia de desempenho do PO, passo 1)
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

- [ ] SC-001: orçamentos por rota versionados e aplicados pela carga da CI.
- [ ] SC-002: degraus de 100, 200 e 400 jogadores medidos no PostgreSQL nativo, com tabela na spec.
- [ ] SC-003: perfil de CPU e memória de cada degrau, com as 10 funções mais quentes.
- [ ] SC-004: suíte verde, Gauntlet sem regressão, CI verde.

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
