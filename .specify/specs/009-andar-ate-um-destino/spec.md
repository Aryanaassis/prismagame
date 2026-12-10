# 009 — Andar até um destino e descer à caverna — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-09 · **Status:** CONCLUÍDA em 2026-12-09 (aprovada pela DEC-67, provisória pela DEC-65)
> **Fontes:** Manifesto Cap. II Art. 2 (Fluxo de Ação), Art. 3 (movimento, viewport); DEC-62 (superfície + caverna); DEC-63 (estudo 21, Q3, Q7, Q8); spec 003 (custo por bioma); spec 008 (mundo de 1 m, objetos sólidos).
> **Origem:** [estudo 21](../../../docs/study/21-mundo-de-1-metro.md) §3.2 e §3.4, segunda spec da sequência 008 a 013. Revisa a spec 003 (movimento).

## Contexto

- Depois da spec 008, cada passo de 1 m é uma ação: andar 20 m pede 20 cliques. Na prova ao vivo, ir do nascimento antigo à Floresta (122 m) levou 7 trechos de script.
- A caverna já está gravada (nível −1), mas ninguém desce a ela: o personagem guarda só `(q, r)`.

## Escopo

- **Andar até um destino**, num job só, com a posição avançando hexágono a hexágono.
- **Entradas de caverna** geradas no mundo, e a **troca de nível** por elas.
- Fora: coleta e caça na caverna (minerar é a spec 010; criaturas da caverna, a 013), passagens cavadas (011), cancelar uma caminhada sem dar outro destino.

## User Stories

- **US-1:** como jogador, toco num hexágono a até 40 m e o personagem vai até lá sozinho, desviando de árvores, pedras e água.
- **US-2:** como jogador, vejo o personagem avançar no mapa a cada passo e posso mudar o destino no meio do caminho.
- **US-3:** como jogador, numa entrada de caverna, desço e passo a ver e andar na caverna; pela mesma entrada, subo.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Andar até um destino num move só
  Given um personagem parado na superfície
  When ele pede move para um hexágono transitável a 30 m
  Then o servidor responde 202 com o job e a chegada estimada (arrivesAt)
  And a posição avança hexágono a hexágono, com um ACTION_PROGRESS por passo
  And nenhum passo entra em água ou em objeto sólido
  And na chegada vem ACTION_COMPLETED e o job some

Scenario: Destino recusado
  Given um personagem parado
  When o destino está a mais de 40 m, é água, é sólido, é a própria posição ou não tem caminho
  Then a recusa é TOO_FAR, REQUIRES_VESSEL, BLOCKED, ALREADY_THERE ou NO_PATH, e nada muda

Scenario: Mudar de destino no meio
  Given um personagem andando
  When ele pede outro destino
  Then o passo em curso termina como estava (mesmo job, mesmo completesAt)
  And o caminho novo segue a partir dele

Scenario: Objeto sólido aparece no caminho
  Given um personagem andando
  When o hexágono do próximo passo ganha objeto sólido
  Then a caminhada para no hexágono atual com ACTION_CANCELLED e PATH_BLOCKED

Scenario: Descer e subir pela entrada de caverna
  Given um personagem numa entrada de caverna na superfície
  When ele pede move para o mesmo (q, r) no nível −1
  Then depois de climbTimeMs ele está na caverna e o viewport é o da caverna
  And coletar é recusado com WRONG_LEVEL
  When ele pede move para a entrada no nível 0
  Then ele volta à superfície
```

## Functional Requirements

- **FR-001 — Destino:** `POST /v1/characters/:id/actions/move` aceita `target` `{q, r}` e `level` opcional (0 superfície, −1 caverna; padrão: o nível do personagem). O destino fica a até **40 m** (distância hexagonal) da posição. Mais longe: `TOO_FAR`.
- **FR-002 — Caminho no servidor:** A* sobre os hexágonos a até 40 m da posição, nos dois níveis. O custo de entrar num hexágono é `moveTimeMs × custo do bioma` (spec 003). Água (`REQUIRES_VESSEL`) e objeto sólido (spec 008) não se atravessam. Numa entrada de caverna, o mesmo `(q, r)` do outro nível é vizinho, ao custo `climbTimeMs` do conteúdo.
- **FR-003 — Recusas:** `BUSY` (ocupado em algo que não é andar), `TOO_FAR`, `NO_SUCH_TILE`, `REQUIRES_VESSEL` e `BLOCKED` (o próprio destino), `NO_PATH` (não há caminho dentro dos 40 m), `ALREADY_THERE` (destino = posição).
- **FR-004 — Job único:** a caminhada é um job `MOVE` com o passo em curso (`target`, `completesAt`) e o resto do caminho. Ao vencer um passo, o servidor move o personagem para esse hexágono e **rearma o mesmo job** para o passo seguinte (`RESOLVING → PENDING`, novo `completesAt`). O último passo conclui o job.
- **FR-005 — Passo bloqueado no meio:** se o hexágono do passo deixou de existir, virou água ou ganhou objeto sólido, a caminhada para no hexágono atual: `ACTION_CANCELLED` com `PATH_BLOCKED` (ou `TARGET_GONE`).
- **FR-006 — Mudar de destino:** um novo `move` enquanto o personagem anda recalcula o caminho a partir do passo em curso, que termina normalmente. O job e o `completesAt` do passo não mudam.
- **FR-007 — Eventos:** `ACTION_STARTED` no início (com o destino e a chegada estimada); `ACTION_PROGRESS` a cada passo (posição, nível, próximo passo); `ACTION_COMPLETED` na chegada. O cliente reconsulta a cada evento; o diário não lista os passos.
- **FR-008 — Nível do personagem:** o personagem guarda o `level` (migração). O viewport e o hexágono do personagem são lidos no nível dele. Personagens existentes ficam na superfície.
- **FR-009 — Entradas de caverna:** o objeto `ENTRANCE` ("Entrada de caverna", não bloqueia) fica no mesmo `(q, r)` dos dois níveis, onde a superfície é terra e a caverna está aberta. O conteúdo diz quantas há (`cave.entrances`); a mais próxima do nascimento entra sempre. O hexágono da caverna embaixo dela é aberto.
- **FR-010 — Na caverna:** coletar é recusado com `WRONG_LEVEL` até a spec 010. A caça lê o bioma do nível do personagem; os biomas de caverna não têm criaturas até a spec 013, então a caverna não oferece caça. Criar itens vale em qualquer nível.
- **FR-011 — Regeneração:** quem está na caverna num hexágono que sumiu ou ficou sólido volta ao nascimento, na superfície (regra da spec 008).
- **FR-012 — Cliente:** "Ir para cá · N m" em qualquer hexágono transitável do viewport (o servidor decide o caminho); "Descer à caverna" e "Subir" no menu de uma entrada; o mapa mostra o nível (superfície ou caverna) e marca o destino da caminhada.

## Success Criteria

- [x] SC-001: A* de 40 m no mundo da Alfa responde em menos de 50 ms no servidor (mediana de 20 destinos ao acaso). **Medido** (`server/scripts/measure-world.mjs`, PGlite): A* mediana 3,8 ms, máximo 14,7 ms, 20/20 caminhos, o mais longo com 44 passos. A leitura da área de raio 40 (4.921 hexágonos) leva à parte 63 ms no PGlite (WASM); o viewport de raio 20 leva 18 ms no mesmo banco. **No PostgreSQL 16.6 nativo** (2026-12-10): leitura da área de raio 40 em 16,5 ms (mediana), A* mediana 3,2 ms, máximo 11,1 ms, 20/20 caminhos.
- [x] SC-002: ao vivo, o personagem anda 30 m em um único `move`, com eventos de progresso, desviando de objetos sólidos. De (21, −122) a (−9, −122): 1 `ACTION_STARTED`, 31 `ACTION_PROGRESS`, 1 `ACTION_COMPLETED`; 32 passos para 30 m, contornando 8 árvores na linha reta; nenhum passo sobre objeto sólido.
- [x] SC-003: ao vivo, desce por uma entrada, anda na caverna e sobe. Pela API e pela tela em 390 × 844: entrada (22, −123), viewport da caverna (Caverna de Pedra), coleta recusada com `WRONG_LEVEL`, "Para cá" de 6 m na caverna com o destino marcado, subida à superfície.
- [x] SC-004: suíte verde, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde.

## Achados da prova ao vivo

- **Tela mais larga que o celular:** na caverna, o nome do lugar ("Caverna de Pedra · Q 22, R −123") esticava a coluna da grade para 404 px em 390. A grade do celular passou a ter coluna `minmax(0, 1fr)`; teste no `PlayScreen`.
- **Faixa de andamento errada na caminhada:** "Ações Ativas" e a faixa da barra de status mediam do início da caminhada ao fim do passo em curso, e mostravam "concluindo…" logo no primeiro passo. Agora medem até a chegada (`arrivesAt`); teste no `PlayScreen`.
- **Nível no mapa:** a FR-012 pedia o nível à vista; na caverna o mapa mostra o selo "Caverna" no canto superior direito (o esquerdo é da etiqueta do hexágono).

## Decisões provisórias (DEC-67, pela DEC-65)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Até onde se anda num `move`? | 40 m, o dobro do raio do viewport (20). Caminhos longos são vários destinos. |
| Q2 | Mudar de destino no meio? | Sim: o passo em curso termina e o caminho novo segue dele. |
| Q3 | Objeto sólido aparece no caminho? | A caminhada para no hexágono atual com `PATH_BLOCKED`; o jogador escolhe outro destino. |
| Q4 | Quantas entradas de caverna? | 60 no mundo, escolhidas por sorteio fixo entre os lugares válidos, mais a mais próxima do nascimento. |
| Q5 | Quanto custa descer ou subir? | `climbTimeMs` = 2.142 ms (3 passos), no conteúdo. |
| Q6 | O que se faz na caverna agora? | Andar e criar itens. Coletar e caçar esperam as specs 010 e 013. |
