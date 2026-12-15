# 051 — Lacunas de conteúdo das construções (P2 do Estudo 25) — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-14 · **Status:** concluída em 2026-12-14; Q1 a Q4 respondidas pelo PO (`DEC-120`), para a próxima spec (ordem do PO em 2026-12-14: "3- sim", Fase 3 do plano do Estudo 25; `DEC-119`, provisória)
> **Fontes:** [Estudo 25](../../../docs/study/25-auditoria-construcoes.md) §4 (P2), specs [`049`](../049-construcao-p0/spec.md) e [`050`](../050-construcao-p1/spec.md); `DEC-80`, `DEC-108`, `DEC-116` a `DEC-118`.

## Contexto

O Estudo 25 listou quatro lacunas de gameplay:
1. catálogo mínimo, com só 4 estruturas;
2. paredes sem durabilidade, reparo nem cerco;
3. nenhuma prévia da obra sobre o mapa;
4. menu de piso e passagem dentro das masmorras, onde o servidor recusa.

Esta spec cobre o que é conteúdo ou interface sobre regras que já existem:
- a parede e o piso de pedra, que reutilizam a obra modular;
- a prévia no mapa;
- o menu nas masmorras.

Portão, baú, forja e cerco criam regras novas (quem passa, o que se guarda, o que se forja, como a parede cai). Ficam como questões ao PO (Q1 a Q4), sem implementação.

## User Stories

- **US-1:** como jogador, posso erguer **paredes de pedra** por face e **pisos de pedra** por setor, mais caros e mais lentos que os de madeira.
- **US-2:** como jogador, enquanto escolho o formato, vejo uma **prévia translúcida** da obra sobre o hexágono no mapa.
- **US-3:** como jogador numa masmorra, o menu só oferece o que dá para construir ali.

## Acceptance Scenarios

- **Given** um hexágono livre, com martelo e 6 de pedra, **When** o jogador constrói a parede de pedra sem formato, **Then** o hexágono fica com `wallType = WALL_STONE` e `wallMask = 63`.
- **Given** uma parede de madeira em 3 faces, **When** o jogador pede pedra nas outras 3, **Then** recebe `TILE_TAKEN`: um hexágono tem um só material de parede (spec 049).
- **Given** um piso de pedra inteiro, **When** o jogador anda sobre ele, **Then** o passo custa `moveCost` 0,75 do bioma `FLOOR_STONE`.
- **Given** o seletor de formato aberto para o hexágono (1, 0), **When** o jogador escolhe "Metade", **Then** o mapa desenha as 3 faces escolhidas em translúcido sobre (1, 0), e a prévia some ao fechar o seletor.
- **Given** um personagem numa masmorra, **When** abre o menu Construir, **Then** o piso e a passagem não aparecem.

## Functional Requirements

- **FR-001 (conteúdo):** novas estruturas em `alpha.json`. Os valores são provisórios (`DEC-119`):
  - `stone-wall`, "Parede de pedra": coloca `WALL_STONE`, custa 6 de pedra, pede martelo, sobe `crafting` e leva 12 s;
  - `stone-floor`, "Piso de pedra": coloca `FLOOR_STONE`, custa 4 de pedra, pede martelo, sobe `crafting` e leva 8 s;
  - bioma `FLOOR_STONE` na camada `BUILT`, com `moveCost` 0,75;
  - objeto `WALL_STONE` (`blocks: true`, estoque de 4 pedras), que só existe para validar o catálogo, como o `WALL_WOOD`: nenhuma obra nova cria o objeto.
- **FR-002 (cliente):** o `FLOOR_STONE` tem nome, cor e textura no mapa; a parede de pedra usa a paleta de pedra da spec 050.
- **FR-003 (prévia):** com o seletor de formato aberto, o mapa desenha a escolha em translúcido sobre o hexágono-alvo:
  - na parede, só as faces novas; no piso, só os setores novos;
  - a prévia fica fora da camada assada, então não a refaz;
  - some ao fechar o seletor, ao construir ou ao trocar de hexágono.
- **FR-004 (masmorra):** numa masmorra, o menu não lista piso nem passagem, porque o servidor os recusa com `UNBUILDABLE` (spec 018).

## Questões ao PO

- **Q1 (portão):** quem passa por um portão? Só o dono do hexágono, ou também o clã e os aliados? E na guerra de clãs? **PO (2026-12-14):** passam o dono e o clã dele; na guerra, o portão continua fechado para o inimigo (`DEC-120`).
- **Q2 (baú):** o baú guarda itens no hexágono? Quem abre: só o dono, ou o clã? Tem limite de peso? **PO:** abrem o dono e o clã; limite de peso, como o inventário (`DEC-120`).
- **Q3 (forja ou fogueira):** é uma bancada que acelera receitas de metal, como a bancada atual, ou libera receitas novas? **PO:** libera receitas novas (fundição, cozinha), só feitas perto dela (`DEC-120`).
- **Q4 (cerco):** as paredes devem ter vida e poder ser derrubadas na guerra de clãs (spec 031)? Com quais armas, e com reparo? **PO:** só na guerra de clãs ativa contra o dono; derruba-se com ferramentas (martelo e picareta); o dono ou o clã repara com martelo, gastando material proporcional ao dano (`DEC-120`).

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (conteúdo no servidor; menu, prévia e piso de pedra no cliente).
- [x] **SC-002:** portões verdes: servidor 1.225 testes com PostgreSQL real (1 pulado), cliente 563, `tsc` 0 nos dois, Gauntlet PASS, `validate.mjs` PASS.
- [x] **SC-003:** no jogo ao vivo (`prismma_live`, conta de teste conectada): colheu pedra; parede de pedra de 1 face erguida (`WALL_STONE`, máscara 1); madeira na face vizinha recusada com `TILE_TAKEN`; piso de pedra em 3 setores recusado com `MISSING_INPUTS` (pedia 2 pedras e havia 1); piso de 1 setor erguido; os dois desmontados. A prévia foi provada pelo teste de tela (`PlayScreen`), sem prova visual na janela.

## Observação

Pela regra de desmonte confirmada na `DEC-118`, desmontar poucos bits de uma obra barata pode devolver 0. Exemplo: 1 setor do piso de pedra dá `floor(4 × 1/6 × 2/3) = 0`. O material só volta inteiro quando o desmonte é feito em blocos maiores.
