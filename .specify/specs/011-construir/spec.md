# 011 — Construir: paredes, pisos, bancadas e passagens — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 (aprovada pela DEC-70, provisória pela DEC-65)
> **Fontes:** Manifesto Cap. II Art. 2 (Fluxo de Ação), Cap. IV Art. 1 Regra 2 (recursos comprometidos ao iniciar); DEC-38 (mundo sem lei até haver cidade); DEC-62 (chão + objeto); [estudo 21](../../../docs/study/21-mundo-de-1-metro.md) §3.1, §3.2, Q5, Q9; specs 005 (criação), 008 (objetos), 009 (níveis), 010 (coleta por objeto).
> **Origem:** quarta spec da sequência 008 a 013 (estudo 21 §6).

## Contexto

- O mundo é "persistente e plenamente alterável pelos jogadores" (DEC-61), mas hoje só se tira dele: cortar, colher, minerar. Nada se põe.
- O estudo 21 previu três construções (parede, bancada, passagem) e o piso, que troca o chão. Uma construção maior é um conjunto delas, uma por hexágono (Q9).

## Escopo

- Ação de construir (`BUILD`), pelo Fluxo de Ação, com o que se constrói vindo do conteúdo.
- Parede de madeira (sólida), Bancada (acelera a criação ao lado), Piso de madeira (troca o chão; anda-se mais rápido) e Passagem (liga a superfície à caverna, cavada pelo jogador).
- Desmontar parede e bancada pela coleta da spec 010 (verbo "Desmontar"), devolvendo parte da madeira.
- Fora: dono e permissão de construção (não há lei até haver cidade, DEC-38); arrancar piso; construções de vários hexágonos como unidade; telhado e interior.

## User Stories

- **US-1:** como jogador, com um martelo e madeira, ergo uma parede ao meu lado; ninguém passa por ela.
- **US-2:** como jogador, ponho uma bancada e crio mais rápido perto dela.
- **US-3:** como jogador, assento piso de madeira e ando mais rápido por ele.
- **US-4:** como jogador, com uma picareta, cavo uma passagem até a caverna onde não há entrada natural.
- **US-5:** como jogador, desmonto uma parede no caminho e recebo parte da madeira.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Erguer uma parede
  Given um personagem com Martelo de Pedra e 3 de madeira, ao lado de um hexágono de terra vazio
  When ele constrói a Parede de madeira ali
  Then a madeira sai do inventário no início e o job BUILD é criado
  And na conclusão o hexágono tem a Parede, que bloqueia o passo

Scenario: Recusas
  Given um personagem parado
  Then construir longe (NOT_AT_LOCATION), sem ferramenta (MISSING_TOOL), sem material (MISSING_INPUTS),
       sobre objeto (TILE_TAKEN), na água (UNBUILDABLE), ocupado (BUSY) ou algo sólido sobre alguém (TILE_OCCUPIED) é recusado

Scenario: O lugar deixou de servir antes do fim
  Given uma construção em andamento
  When o hexágono ganha um objeto (ou alguém pisa nele, para uma parede)
  Then a construção é cancelada com TARGET_BLOCKED e o material volta

Scenario: Cavar uma passagem
  Given um personagem com picareta e 2 de madeira, na superfície, ao lado de um hexágono vazio
  When ele constrói a Passagem
  Then o hexágono da superfície e o de baixo, na caverna, recebem a Passagem (a rocha de baixo é cavada)
  And por ela se desce e se sobe como por uma entrada natural

Scenario: Bancada e piso
  Given uma Bancada a 1 m
  Then criar leva o tempo dividido por workbenchSpeed
  Given um hexágono com Piso de madeira
  Then entrar nele custa moveTimeMs × o custo do piso
```

## Functional Requirements

- **FR-001 — Construções no conteúdo:** `structures`: id, nome, `places` (`{ object }` ou `{ floor }`), `bothLevels` (só passagem), `clears` (objetos do outro nível que a passagem cava), `inputs`, `requiredToolTag`, `skillId`, `baseTimeMs`, `gainChance`, `gainAmount`. Validação: objeto, chão, itens, skill e ferramenta existem; o chão é bioma de camada `BUILT`.
- **FR-002 — Ação `BUILD`:** `POST /v1/characters/:id/actions/build` com `structureId` e `target`. Alcance de 1 m no nível do personagem. Os materiais saem na mesma transação do job (Cap. IV Art. 1 Regra 2), que guarda a construção da hora do início e o que saiu. Duração: `baseTimeMs / (1 + skill × 0,01)` (IMM-004).
- **FR-003 — Onde se constrói:** hexágono existente, de terra (`traversal` LAND), sem objeto; objeto que bloqueia não vai onde há personagem; piso não repete o mesmo chão. Passagem: o hexágono do outro nível existe e está vazio ou tem um objeto de `clears`.
- **FR-004 — Conclusão:** confere o lugar de novo; se não serve mais, cancela com `TARGET_BLOCKED` e devolve o material. Senão grava o objeto (com o estoque dele, spec 010) ou o chão, nos dois níveis quando é passagem, e sobe a skill com `gainChance`. Evento `ACTION_COMPLETED` com a construção.
- **FR-005 — Bancada:** criar a até 1 m de uma Bancada, no mesmo nível, divide o tempo por `craftRules.workbenchSpeed`.
- **FR-006 — Desmontar:** Parede e Bancada têm estoque de madeira e o verbo "Desmontar"; a coleta (spec 010) as tira e devolve a madeira. A Passagem e o Piso ficam.
- **FR-007 — Cliente:** grupo "Construir" no menu do hexágono (materiais, tempo e o motivo quando indisponível); desenho da parede, da bancada, da passagem e textura do piso; diário "Construiu Parede de madeira"; "Ações Ativas" com a construção.

## Success Criteria

- [x] SC-001: pela API (servidor de desenvolvimento, personagem já equipado por um conteúdo de prova): a parede em (22, −122) levou 6 s; o passo nela foi recusado com `BLOCKED`; desmontada, sumiu e devolveu 2 de madeira. Pela tela de 390 × 844: grupo "Construir" com materiais e tempo; "Construiu Parede de madeira · Artesania +0,1" no diário; paliçada desenhada; desmontada pelo menu ("Desmontou Parede de madeira: +1 Madeira"), e o hexágono livre de novo.
- [x] SC-002: a passagem em (21, −123) cavou a Rocha de baixo (18,2 s, mineração 10); os dois níveis ficaram com a Passagem; o personagem desceu por ela à caverna e subiu.
- [x] SC-003: o Martelo de Pedra levou 8000 ms sem bancada e 6400 ms com ela ao lado (×1,25); o passo para o hexágono de Floresta levou 928 ms antes do piso e 571 ms depois (custo 1,3 → 0,8).
- [x] SC-004: servidor 801 testes (99,62 % linhas, 94,31 % ramos); cliente 476; Gauntlet 0 regressões; catraca de tipos 64; `next build` verde. Conservação: a madeira da prova fechou (16 − 3 + 2 − 1 − 4 − 1 − 2 − 2 = 5), e o cancelamento (lugar ocupado, offline, sem regras) devolve o material nos testes.

## Achados da implementação e da prova

- **Menu poluído num lugar que não aceita construção:** num hexágono com objeto, o grupo aberto mostrava as quatro construções desabilitadas pelo mesmo motivo, e o menu passava a rolar. Agora o grupo some quando o problema é o lugar (objeto, água, chão desconhecido); os motivos do personagem (ferramenta, materiais, ocupado) continuam na linha.
- **Tela única:** o grupo "Construir" nasce recolhido; aberto, o mapa encolhe para 377 px, sem rolagem da página (DEC-55).
- **Mensagens:** "Faltam materiais para esta receita" virou "Faltam materiais." (vale para criação e construção); `TILE_OCCUPIED` virou "Há personagens neste hexágono." (editor e construção).
- **Desmontar pede machado:** a madeira da parede é o recurso `wood`, que exige machado e sobe Lenhador. Aceito como provisório; uma ferramenta de desmontar fica para quando houver mais construções.

## Decisões provisórias (DEC-70, pela DEC-65)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | O que custa cada construção? | Parede: 3 madeira, martelo, 6 s. Bancada: 4 madeira + 1 pedra, martelo, 10 s. Piso: 2 madeira, martelo, 5 s. Passagem: 2 madeira (escora), picareta, 20 s, skill de mineração. As outras, skill de criação. |
| Q2 | Quem pode desmontar? | Qualquer um: até haver cidade e prefeito não há lei nem posse (DEC-38). A parede devolve 2 de madeira. |
| Q3 | Quanto a bancada acelera? | ×1,25 na criação a até 1 m. |
| Q4 | Quanto o piso acelera o passo? | Custo 0,8 (o de Planície é 1). |
| Q5 | Arrancar piso? | Não nesta spec: o piso é permanente até haver obra de terraformação (DEC-34). |
