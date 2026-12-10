# 013 — Caça por área — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (DEC-72, provisória pela DEC-65)
> **Fontes:** [estudo 21](../../../docs/study/21-mundo-de-1-metro.md) §6; spec 006 (Lei da Espada: caça, risco, loot); spec 009 FR-010 (na caverna, só andar e criar até a 013); spec 012 (célula de Região).
> **Origem:** sexta e última spec da sequência 008 a 013 (estudo 21 §6).

## Contexto

- Na spec 006, um hexágono era um lugar grande, e as criaturas caçáveis eram as do bioma do hexágono onde o personagem estava. Com o mundo de 1 m (spec 008), isso deixou de servir. O javali da floresta some ao pisar numa clareira de 1 m, e volta no metro seguinte.
- A caverna (spec 009) não tem criaturas: o menu de caça fica vazio lá embaixo.
- A spec 012 fixou a célula de Região: o disco de raio 5 (91 hexágonos) em volta do centro, num ladrilhamento exato. Ela vira a área de caça.

## Escopo

- A área de caça é a célula de Região onde o personagem está, no nível dele. Uma criatura está na área quando os biomas dela cobrem ao menos 10% dos hexágonos da célula.
- A caverna ganha criaturas próprias, com loot próprio, que um personagem novo consegue caçar subindo de skill.
- A resposta das opções de caça diz qual é o habitat (o chão predominante da área) e a parte de cada bioma.
- Fora: criaturas que andam pelo mapa, quantidade limitada de criaturas por área, esgotamento da caça (ficam com a ecologia, DEC-34), criaturas visíveis no mapa.

## User Stories

- **US-1:** como caçador, ando pela floresta e o javali continua disponível na clareira: a área é a floresta em volta, não o metro onde estou.
- **US-2:** como caçador, desço à caverna e encontro morcegos e aranhas para caçar.
- **US-3:** como caçador, na borda entre a floresta e a planície, vejo as criaturas das duas.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Clareira na floresta
  Given um personagem num hexágono de planície dentro de uma célula com 80% de floresta
  When ele pede as opções de caça
  Then o Filhote de Lobo (só floresta) aparece

Scenario: Bioma raro na célula
  Given uma célula com 5% de floresta e o resto de deserto
  Then o Filhote de Lobo não aparece, e caçá-lo é recusado com CREATURE_NOT_HERE

Scenario: Caverna
  Given um personagem no nível −1, numa célula de rocha de caverna
  When ele pede as opções de caça
  Then aparecem as criaturas da caverna, e não as da superfície
```

## Functional Requirements

- **FR-001 — Área de caça:** o habitat é a contagem dos chãos da célula de Região do personagem, no nível dele, lida dos hexágonos da célula (91 no máximo). A parte de cada bioma é a contagem dele sobre a soma dos hexágonos que existem na célula.
- **FR-002 — Presença:** uma criatura está na área quando a soma das partes dos biomas dela é ao menos `HABITAT_MIN = 0,1`. Iniciar a caçada confere a mesma regra (`CREATURE_NOT_HERE`).
- **FR-003 — Opções:** `GET /v1/characters/:id/hunts` devolve `biome` (o chão predominante da área, com desempate pelo id menor) e `habitat` (as partes, em ordem decrescente). As criaturas vêm na ordem do conteúdo.
- **FR-004 — Criaturas da caverna:** Morcego da Caverna (todos os chãos de caverna, fácil, carne crua) e Aranha da Caverna (rocha e fungo, média, seda de aranha). Elas passam pela validação de conteúdo da spec 006, inclusive "caçável a partir do personagem novo".
- **FR-005 — Cliente:** o grupo de caça do menu diz onde se caça ("Caça na área: Floresta 80%"). O resto da spec 006 fica como está.

## Success Criteria

- [x] SC-001: os três cenários acima, nos dois adaptadores (o habitat sai de `readArea`, com contrato). `test/application/hunt-flow.test.ts` (Caça por área); `readArea` tem contrato na memória e no PostgreSQL desde a spec 009.
- [x] SC-002: a leitura das opções de caça, com a área, fica abaixo de 50 ms no PGlite, no mundo da Alfa. `server/scripts/measure-lod.mjs`, 20 lugares: mediana 6,3 ms, p95 14,1, máx. 16,4.
- [x] SC-003: ao vivo em 390 × 844, caçar na superfície e na caverna; o menu mostra a área. Superfície: "Área: Floresta 70% · Colinas 23%", Javali e Filhote de Lobo; caçada pela API (+1 Pele, +2 Carne). Caverna, descendo pela entrada pela UI: "Área: Caverna de Pedra 93% · Caverna de Fungos 7%", Morcego e Aranha; caçada pela UI: "Venceu Morcego da Caverna: +1 Carne Crua · Combate +0,1". Rolagem 0.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Os mesmos números da spec 012 (as duas fecham juntas).

## Decisões provisórias (DEC-72, pela DEC-65)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | De onde vem a área? | Dos hexágonos da célula, lidos na hora com `readArea` (91 linhas, sem trava). Os contadores da spec 012 dariam o mesmo número, mas ficam fora da transação do jogo; ler os hexágonos garante o que a caçada vê. |
| Q2 | Qual o mínimo de habitat? | 10% da célula (uns 9 hexágonos). Abaixo disso, a mancha é pequena demais para ter a criatura. |
| Q3 | A chance de encontrar muda com a parte do bioma? | Não na Alfa: a criatura está ou não está. A densidade fica com a ecologia (DEC-34, DEC-36). |
| Q4 | O que dropam as criaturas da caverna? | O morcego, carne crua (item que já existe); a aranha, seda de aranha (material novo, sem receita ainda: fica para a spec de receitas da caverna). |

## Achados

- A rota `GET /hunts` monta a resposta campo a campo e deixava a área de fora; o teste HTTP agora a exige.
- Na primeira rodada da prova pela API, uma descida aceita (202) não levou o personagem à caverna; nas três rodadas seguintes, com o mesmo roteiro, desceu sempre. Não reproduzido: fica anotado para observar.
