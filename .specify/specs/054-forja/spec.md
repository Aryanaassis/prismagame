# 054 — Forja e fogueira — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-16 · **Status:** concluída em 2026-12-16 (ordem do PO em 2026-12-16: "segue pra forja"; regra na `DEC-120`, detalhes provisórios na `DEC-123`)
> **Fontes:** [spec 051](../051-construcao-p2/spec.md) Q3, specs `005` (Lei da Forja), `011` (obra e bancada), `020` (mercador); `DEC-48` (alcançabilidade), `DEC-80`, `DEC-120`.

## Contexto

O PO decidiu, na `DEC-120`, que a forja e a fogueira **liberam receitas novas** (fundição e cozinha), que só se fazem perto delas. Hoje a bancada só acelera receitas que já existem. Esta spec cria a ideia de **estação**: a receita diz qual objeto precisa estar ao lado, e sem ele a criação é recusada.

## Decisões de desenho (provisórias, `DEC-123`)

- **Estação na receita:** a receita ganha o campo opcional `station`, o id de um objeto (`FORGE`, `FIREPIT`). Sem o campo, nada muda. O campo fica no banco com a receita (migração 045), como a ferramenta exigida.
- **Perto:** a até 1 hexágono e no mesmo nível, a mesma regra da bancada.
- **Início e conclusão:** a estação é conferida no início (`NEEDS_STATION`) e de novo na conclusão; se ela sumiu no meio (desmontada), a criação é cancelada e os insumos voltam.
- **Fogueira (`FIREPIT`):** 3 pedras e 2 de madeira, sem ferramenta, `crafting`, 6 s. Não bloqueia. Devolve até 1 pedra no desmonte.
- **Forja (`FORGE`):** 8 pedras e 2 de madeira, martelo, `crafting`, 15 s. Não bloqueia. Devolve até 3 pedras no desmonte.
- **Receitas novas** (skill `crafting`, sem ferramenta):
  - **Lingote de cobre** (`copper-ingot`, 1 kg): 2 minérios de cobre e 1 de madeira (combustível), dificuldade 100, 12 s, na forja;
  - **Carne assada** (`cooked-meat`, 400 g): 1 carne crua e 1 de madeira, dificuldade 0, 6 s, na fogueira.
- **Para que servem agora:** o Relicário da Orla compra a carne assada por 4 (a crua vale 2); o Relicário da Serra compra o lingote de cobre por 30. Usos em receitas (ferramentas de cobre, comida que cura) ficam para specs próprias.
- **Ferro fica de fora:** o minério de ferro só se compra no mercador, e a alcançabilidade (DEC-48) ainda não conta compras; a fundição de ferro entra quando contar.
- **Alcançabilidade:** uma receita com estação só é alcançável se alguma obra que coloca aquele objeto for alcançável (insumos e ferramenta).

## User Stories

- **US-1:** como artesão, ergo uma forja e fundo minério de cobre em lingotes ao lado dela.
- **US-2:** como caçador, ergo uma fogueira e asso a carne crua, que vale mais no mercador.
- **US-3:** como jogador, vejo no painel de criação qual estação falta para cada receita.

## Acceptance Scenarios

- **Given** 2 minérios de cobre e 1 de madeira, sem forja ao lado, **When** tento fundir, **Then** recebo `NEEDS_STATION` e nada sai do inventário.
- **Given** uma forja a 1 hexágono, **When** fundo, **Then** os insumos saem no início e o lingote entra na conclusão.
- **Given** uma fundição em curso, **When** a forja é desmontada antes da conclusão, **Then** a criação é cancelada com `NEEDS_STATION` e os insumos voltam.
- **Given** uma fogueira ao lado e 1 carne crua, **When** asso, **Then** recebo a carne assada.
- **Given** o painel de criação sem a fogueira por perto, **When** olho a carne assada, **Then** vejo "Precisa de Fogueira ao lado" e o botão fica desabilitado.

## Functional Requirements

- **FR-001 (conteúdo):** `RecipeDefinition.station?` (id de objeto); a validação do conteúdo recusa estação que nenhuma obra coloca. Objetos `FORGE` e `FIREPIT`, obras `forge` e `firepit`, itens `copper-ingot` e `cooked-meat`, receitas `copper-ingot` e `cooked-meat`, compras nos mercadores.
- **FR-002 (dados):** a migração 045 cria `recipe_definitions.station` (nulo = sem estação); memória e PostgreSQL devolvem o campo só quando existe; o editor de receitas o grava.
- **FR-003 (início):** `startCraft` recusa `NEEDS_STATION` sem a estação a até 1 hexágono, no mesmo nível; a leitura da área só acontece quando há bancada ou estação a conferir, uma vez só.
- **FR-004 (conclusão):** a resolução da criação confere a estação de novo; sem ela, cancela com `NEEDS_STATION` e devolve os insumos.
- **FR-005 (alcançabilidade):** receita com estação exige uma obra alcançável que coloque o objeto.
- **FR-006 (cliente):** o catálogo traz `station`; o painel de criação mostra sempre a estação ("na Forja"), diz qual falta e desabilita a receita; o menu Construir oferece Forja e Fogueira; o mapa desenha os dois objetos.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (domínio, fluxo e contrato Memória + PGlite + PostgreSQL real).
- [x] **SC-002:** portões verdes: servidor, cliente, `tsc`, Gauntlet e `validate.mjs`.
- [x] **SC-003:** no jogo ao vivo, sem forja: `NEEDS_STATION`; com forja ao lado: o lingote sai.
