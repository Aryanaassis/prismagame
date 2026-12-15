# 052 — Portão — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-14 · **Status:** concluída em 2026-12-14 (ordem do PO em 2026-12-14: "começa pelo portão"; regras na `DEC-120`, detalhes provisórios na `DEC-121`)
> **Fontes:** [spec 051](../051-construcao-p2/spec.md) Q1, specs `030` (posse), `031` (guerra), `045`, `049` e `050` (obra modular); `DEC-80`, `DEC-108`, `DEC-120`.

## Contexto

O PO decidiu, na `DEC-120`, que pelo portão passam o dono do hexágono e o clã dele, e que na guerra o portão continua fechado para o inimigo. Esta spec cria o portão sobre a obra modular por face.

## Decisões de desenho (provisórias, `DEC-121`)

- **Camada própria:** o portão fica numa máscara de faces separada da parede (`gateType` e `gateMask`). Assim, um hexágono pode ter parede em 5 faces e portão na sexta. Uma face não pode ter parede e portão ao mesmo tempo.
- **Só em hexágono com dono:** o portão só é erguido em hexágono que o construtor pode modificar (dele ou do clã dele). Num hexágono sem dono, a obra é recusada com `NEEDS_TERRITORY`, porque não haveria a quem o portão obedecer.
- **Quem passa:**
  - o personagem dono do hexágono;
  - o clã dono do hexágono;
  - quando o dono é um personagem, os membros do clã dele.
  
  Para todos os outros, a face do portão é uma parede, inclusive para o clã inimigo durante a guerra.
- **Sem dono, aberto:** se o hexágono perde o dono depois da obra (abandono), o portão fica aberto para todos.
- **Fauna:** para os animais, o portão é sempre uma parede.
- **Custo:** 4 de madeira, martelo, `crafting`, 8 s para as 6 faces, com a mesma escala por face da parede. O desmonte segue a `DEC-118`.

## User Stories

- **US-1:** como dono de um hexágono, ergo portão em faces dele e passo por elas, assim como o meu clã.
- **US-2:** como estranho, esbarro no portão como numa parede.
- **US-3:** como jogador, vejo no mapa as faces de portão, diferentes das de parede.

## Acceptance Scenarios

- **Given** um hexágono meu, **When** ergo o portão na face SE, **Then** o hexágono fica com `gateType = GATE_WOOD` e `gateMask = 1`.
- **Given** um hexágono sem dono, **When** peço o portão, **Then** recebo `NEEDS_TERRITORY`.
- **Given** uma parede na face SE, **When** peço o portão nessa face, **Then** recebo `TILE_TAKEN`; e o contrário também.
- **Given** um hexágono meu fechado por 5 faces de parede e 1 de portão, **When** eu ou alguém do meu clã andamos para dentro, **Then** o caminho passa pelo portão; **When** um estranho tenta, **Then** recebe `BLOCKED` na hora.
- **Given** um estranho andando, **When** a rota dele cruzaria um portão, **Then** o A* desvia ou dá `NO_PATH`; e o passo em curso para com `PATH_BLOCKED` se um portão surgir na frente.
- **Given** um portão, **When** a fauna se move, **Then** nenhum animal o atravessa.

## Functional Requirements

- **FR-001 (dados):** a migração 043 cria `hex_tiles.gate_type` e `gate_mask` (0..63). Os adaptadores gravam, leem e enviam esses campos no viewport. Na leitura para o caminho, cada hexágono com portão traz as chaves: o personagem dono e o clã (o clã dono ou o clã do personagem dono).
- **FR-002 (obra):** a estrutura `wooden-gate` coloca `GATE_WOOD` por face, com a mesma escala, o mesmo desmonte e as mesmas regras de lugar da parede por face, mais estas:
  - não sobrepõe face de parede e vice-versa (`TILE_TAKEN`);
  - exige hexágono com dono que o construtor pode modificar (`NEEDS_TERRITORY`).
- **FR-003 (passagem):** a face de portão bloqueia como parede quem não tem a chave:
  - no A*;
  - no passo em curso;
  - na recusa O(1) do hexágono fechado (spec 050 FR-006).
- **FR-004 (fauna):** o portão bloqueia a fauna como parede.
- **FR-005 (cliente):** o mapa desenha as faces de portão com traço próprio; o menu Construir oferece o portão com seletor de faces, custo e prévia, como a parede.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (domínio, fluxo e contrato Memória + PGlite + PostgreSQL real).
- [x] **SC-002:** portões verdes: servidor 1.242 testes com PostgreSQL real (1 pulado; a suíte `real-postgres` rodada à parte, 71/71, porque concorre com o jogo ao vivo), cliente 567, `tsc` 0 nos dois, Gauntlet PASS, `validate.mjs` PASS.
- [x] **SC-003:** no jogo ao vivo (`prismma_live`, contas de teste conectadas): o dono tomou posse de (14, 17), ergueu o portão na face NE e a parede nas outras 5 (`wallMask` 31, `gateMask` 32), entrou pelo portão e saiu; um personagem novo, de outra conta, recebeu `BLOCKED` ao tentar entrar. Depois o dono desmontou tudo e abandonou a posse.
