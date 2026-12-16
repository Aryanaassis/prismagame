# 053 — Baú — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-14 · **Status:** concluída em 2026-12-16 (ordem do PO em 2026-12-14: "começa pelo baú"; regras na `DEC-120`, detalhes provisórios na `DEC-122`)
> **Fontes:** [spec 051](../051-construcao-p2/spec.md) Q2, [spec 052](../052-portao/spec.md) (chaves do dono), specs `011` (obra), `020` (conservação), `030` (posse), `033` (custódia de itens); `DEC-80`, `DEC-120`.

## Contexto

O PO decidiu, na `DEC-120`, que o dono e o clã dele guardam e retiram itens do baú, que tem limite de peso. Esta spec cria o baú como objeto construído e o armazenamento preso ao hexágono.

## Decisões de desenho (provisórias, `DEC-122`)

- **Objeto inteiro:** o baú é um objeto (`CHEST_WOOD`), como a bancada, e não bloqueia a passagem. Custa 6 de madeira, pede martelo, sobe `crafting` e leva 10 s. Desmonta-se pela coleta, como a parede antiga, e devolve até 2 de madeira.
- **Só em hexágono com dono:** como o portão (`NEEDS_TERRITORY`).
- **Chaves:** as mesmas do portão. Usam o baú:
  - o personagem dono;
  - o clã dono;
  - quando o dono é um personagem, o clã dele.
  
  Os outros recebem `CHEST_LOCKED`. Se o hexágono perder o dono, o baú fica aberto para todos (abandonado).
- **Capacidade:** 100 kg (100.000 g) de itens, pelo peso unitário de cada item.
- **Guardar e retirar:** ações instantâneas, sem job, a até 1 hexágono de distância e no mesmo nível, com o personagem livre (`BUSY`). Itens e peso mudam na mesma transação, então nada se cria nem se perde. Retirar respeita a carga do personagem (`OVERWEIGHT`).
- **Desmontar:** só com o baú vazio (`CHEST_NOT_EMPTY`) e só com a chave (`CHEST_LOCKED`). As duas regras valem no início e de novo na conclusão da coleta.

## User Stories

- **US-1:** como dono de um hexágono, construo um baú e guardo itens nele até 100 kg.
- **US-2:** como membro do clã do dono, guardo e retiro itens do baú.
- **US-3:** como estranho, não abro nem desmonto o baú alheio.
- **US-4:** como jogador, não perco itens ao desmontar um baú, porque só o vazio desmonta.

## Acceptance Scenarios

- **Given** um hexágono meu, **When** construo o baú, **Then** o hexágono tem o objeto `CHEST_WOOD`; sem dono, recebo `NEEDS_TERRITORY`.
- **Given** um baú meu ao lado e 5 de madeira, **When** guardo 3, **Then** fico com 2, o baú tem 3 e o meu peso cai 3 kg.
- **Given** um baú com 99 kg, **When** guardo 2 kg, **Then** recebo `CHEST_FULL` e nada muda.
- **Given** um baú do meu clã, **When** retiro 3 de madeira, **Then** elas voltam ao meu inventário; acima da minha carga, recebo `OVERWEIGHT`.
- **Given** um baú alheio, **When** tento abrir, guardar, retirar ou desmontar, **Then** recebo `CHEST_LOCKED`.
- **Given** um baú com itens, **When** o dono tenta desmontá-lo, **Then** recebe `CHEST_NOT_EMPTY`; se itens forem guardados durante o desmonte, a coleta é cancelada na conclusão.

## Functional Requirements

- **FR-001 (dados):** a migração 044 cria `chest_items (level, q_coord, r_coord, item_id, quality, quantity)`, com chave no hexágono, no item e na qualidade. Um sub-armazém `chests`, em memória e no PostgreSQL, lê e muda o conteúdo dentro da transação.
- **FR-002 (obra):** a estrutura `wooden-chest` coloca `CHEST_WOOD` e exige hexágono com dono (`NEEDS_TERRITORY`, no início e na conclusão).
- **FR-003 (ver):** `GET /v1/characters/:id/chests/:q/:r` devolve os itens, o peso usado e a capacidade a quem tem a chave e está ao alcance.
- **FR-004 (guardar e retirar):** `POST /v1/characters/:id/chests/:q/:r/deposit` e `.../withdraw`, com `{ itemId, quality, quantity }`, seguem as regras acima. As recusas são:
  - `NOT_AT_LOCATION` (fora do alcance);
  - `NO_CHEST` (não há baú no hexágono);
  - `CHEST_LOCKED` (sem a chave);
  - `BUSY` (personagem ocupado);
  - `INVALID_QUANTITY`;
  - `MISSING_ITEMS` (não há o bastante para guardar ou retirar);
  - `CHEST_FULL`;
  - `OVERWEIGHT`.
- **FR-005 (desmonte):** a coleta do baú exige a chave e o baú vazio, no início e na conclusão.
- **FR-006 (cliente):** com o baú ao alcance, o menu do hexágono oferece **Abrir baú**. O painel lista o conteúdo, com Retirar, e o inventário, com Guardar, além do peso usado e da capacidade.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (domínio, fluxo e contrato Memória + PGlite + PostgreSQL real).
- [x] **SC-002:** portões verdes: servidor, cliente, `tsc`, Gauntlet e `validate.mjs`.
- [x] **SC-003:** no jogo ao vivo, o dono guarda e retira; um estranho recebe `CHEST_LOCKED`.
