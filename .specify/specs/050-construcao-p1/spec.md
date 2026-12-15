# 050 — Defeitos de alta severidade das construções (P1 do Estudo 25) — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-14 · **Status:** concluída em 2026-12-14 (retomada da auditoria: Fase 2 do plano do Estudo 25; `DEC-117`, provisória)
> **Fontes:** [Estudo 25](../../../docs/study/25-auditoria-construcoes.md) (A-01, A-02, A-04 e A-05), [spec 049](../049-construcao-p0/spec.md) (que já corrigiu o A-03 e o A-05.2), specs `011` e `045`; `DEC-80`, `DEC-108`, `DEC-116`.

## Contexto

A spec 049 corrigiu os cinco defeitos graves do Estudo 25 e o A-03. Esta spec fecha a Fase 2 do plano do estudo, com os defeitos de alta severidade que sobraram:
- **A-01:** o menu Construir erra o custo, o tempo e o motivo do bloqueio da obra modular;
- **A-02:** a parede de madeira tem dois modelos que não combinam;
- **A-04:** o desenho no mapa ignora o material da parede e do piso;
- **A-05.1:** o caminho até um hexágono fechado pelas 6 faces lê milhares de hexágonos antes de desistir.

O A-05.2 (`mask` numa estrutura que não é modular) já foi corrigido na spec 049 (FR-004).

## User Stories

- **US-1 (A-02):** como jogador, a parede de madeira é sempre a mesma coisa: clicar em **Construir** ergue as 6 faces, igual a **Formato → Inteiro**, e posso desmontá-la por faces.
- **US-2 (A-01):** como jogador, o menu mostra o custo e o tempo do que falta construir. No seletor de formato, vejo o custo e o tempo de cada escolha antes de confirmar e posso erguer uma face com pouca madeira.
- **US-3 (A-01):** no meu próprio hexágono, o menu explica que as 6 faces me prenderiam e deixa escolher faces avulsas.
- **US-4 (A-04):** como jogador, o mapa redesenha a parede ou o piso quando o material muda, e cada material de parede tem a sua cor.
- **US-5 (A-05.1):** como servidor, recuso na hora a caminhada para um hexágono fechado pelas 6 faces.

## Acceptance Scenarios

- **Given** um hexágono vizinho livre, **When** o jogador clica em **Construir Parede de madeira** sem escolher formato, **Then** o hexágono fica com `wallType = WALL_WOOD` e `wallMask = 63`, sem objeto; desmontar as 6 faces devolve 2 de madeira, como o desmonte da parede antiga.
- **Given** uma parede com 3 faces, **When** o jogador abre o menu, **Then** a linha da parede mostra o custo das 3 faces que faltam (2 de madeira) e o tempo delas.
- **Given** um jogador com 1 de madeira, **When** abre o seletor de formato e escolhe 1 face, **Then** vê "1 Madeira" e o tempo, e o botão Construir fica ativo; com 3 faces o botão fica inativo e diz "Faltam materiais."
- **Given** o próprio hexágono, **When** o jogador abre o menu, **Then** a linha da parede inteira fica inativa com a dica de usar o Formato, e o seletor deixa erguer até 5 faces.
- **Given** um piso de madeira trocado por outro material com a mesma máscara, **When** o mapa é redesenhado, **Then** a camada assada é refeita.
- **Given** um hexágono com `wallMask = 63`, **When** alguém pede para andar até ele, **Then** recebe `BLOCKED` sem rodar o A*.

## Functional Requirements

- **FR-001 (A-02, modelo único):** a parede por face sem `mask` vale a parede inteira (`mask = 63`), como o piso desde a spec 049. A obra grava só `wallType` e `wallMask`; o objeto `WALL_WOOD` antigo continua existindo para as paredes já erguidas (desmonte pela coleta), mas nenhuma obra nova o cria. O custo e o tempo da parede inteira não mudam (3 de madeira, 6 s).
- **FR-002 (A-01, custo do que falta):** a linha de uma estrutura modular mostra o custo e o tempo dos bits que faltam para completar o hexágono, com a mesma escala do servidor (`scaleBuildInputs`, `scaleBuildTime`). Se nada falta, fica inativa ("Já há algo neste hexágono.").
- **FR-003 (A-01, seletor):** o seletor de formato mostra o custo e o tempo da escolha atual e inativa o botão Construir com o motivo quando faltam materiais ou quando a escolha fecharia as 6 faces do próprio hexágono. O botão **Formato** continua visível com o hexágono completo, porque é por ele que se desmonta (o Estudo 25 pedia escondê-lo, mas isso foi antes do desmonte da spec 049).
- **FR-004 (A-01, próprio hexágono):** no próprio hexágono, a parede inteira fica inativa com a dica "Escolha as faces em Formato: as 6 fechariam você aqui." A parede parcial pode ser erguida.
- **FR-005 (A-04, desenho):** a assinatura da camada assada inclui `floorType` e `wallType`; a parede usa a paleta do seu material (madeira, pedra; outros num cinza neutro).
- **FR-006 (A-05.1, recusa O(1)):** a caminhada para um hexágono com `wallMask = 63` é recusada com `BLOCKED` no início, sem rodar o A*.

## Questões ao PO

Nenhuma nova. A unificação da parede (FR-001) segue a recomendação do Estudo 25 e fica provisória na `DEC-117`.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes da correção (3 no servidor, 9 no cliente).
- [x] **SC-002:** portões verdes: servidor 1.225 testes com PostgreSQL real (1 pulado), cliente 558, `tsc` 0 nos dois, Gauntlet PASS sem regressão, `validate.mjs` PASS.
- [x] **SC-003:** no jogo ao vivo (`prismma_live`, conta de teste conectada por WebSocket): sobre uma parede de 2 faces, **Construir** sem formato fechou as 6 cobrando só as 4 novas (madeira 6 → 4); andar para dentro recusado com `BLOCKED`; desmontar as 6 devolveu 2 (→ 6) e apagou o tipo.
