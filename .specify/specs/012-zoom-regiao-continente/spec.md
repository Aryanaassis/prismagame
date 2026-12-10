# 012 — Zoom com Região e Continente — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (DEC-71, provisória pela DEC-65)
> **Fontes:** Manifesto Cap. II Art. 3 (camadas de zoom: Cidade, Região, Continente; agregação no servidor); [estudo 21](../../../docs/study/21-mundo-de-1-metro.md) §3.5; specs 007 (cockpit), 008 (objetos), 009 (níveis), 010 e 011 (o mundo muda).
> **Origem:** quinta spec da sequência 008 a 013 (estudo 21 §6).

## Contexto

- O mundo tem 1.155.061 hexágonos por nível (raio 620). O mapa de hoje mostra 1 m por hexágono, num raio de 12: não há como ver a floresta, a montanha ou onde ficam as entradas de caverna.
- O Cap. II Art. 3 pede três camadas, com a agregação feita no servidor. O estudo 21 fixou as células: Região, super-hexágono de raio 5 (91 hexágonos); Continente, de raio 50 (7.651).

## Escopo

- Células de Região e Continente num ladrilhamento exato: todo hexágono cai em uma célula só, e a célula é o disco de raio R em volta do centro.
- Contagens por célula, por nível: quantos hexágonos de cada chão e quantos objetos de cada tipo. No PostgreSQL, mantidas por gatilho a cada alteração de `hex_tiles`; nunca se recalcula o mundo.
- Rota de leitura e, no cliente, a escala do mapa: Local, Região e Continente.
- Fora: fronteiras de clã e capitais (não há clãs nem cidades ainda); zoom contínuo entre as escalas (fica com a arte final); personagens de outros jogadores no mapa agregado.

## User Stories

- **US-1:** como jogador, afasto o mapa para Região e vejo onde estão a floresta, as pedras e as entradas de caverna em volta.
- **US-2:** como jogador, vejo o Continente e sei para que lado fica a montanha ou o mar.
- **US-3:** como jogador, toco uma célula e vejo o resumo: o chão predominante e quantos objetos de cada tipo ela tem.
- **US-4:** como jogador, corto uma floresta inteira e a célula mostra menos árvores.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Ladrilhamento
  Given qualquer hexágono (q, r)
  Then ele pertence a uma célula de Região e a uma de Continente, e está a até R do centro dela

Scenario: Contagens mantidas a cada alteração
  Given uma célula com 30 árvores
  When uma árvore é cortada até virar toco
  Then a célula tem 29 árvores e 1 toco, sem recalcular o mundo

Scenario: Mapa agregado
  Given um personagem na superfície
  When ele pede o mapa de Região
  Then recebe as células a até 8 células da dele, cada uma com o chão predominante e a contagem de objetos
  And na caverna, recebe as células da caverna
```

## Functional Requirements

- **FR-001 — Células:** `cellOf(coord, R)` e `cellCenter(cell, R)` no domínio. Fórmula fechada de "hexágono de hexágonos" (Sander Evers); centro da célula `(i, j)` = `i·(2R+1, −R) + j·(R, R+1)`. Escalas: `region` (R = 5) e `continent` (R = 50).
- **FR-002 — Contagens:** tabela `lod_counts (level, scale, ci, cj, kind, key, n)`, com `kind` T (chão) ou O (objeto). Gatilhos de instrução (com tabelas de transição) em `hex_tiles`, em INSERT, UPDATE e DELETE, somam e subtraem; atualização que não muda chão nem objeto não escreve. A migração preenche a partir do mundo existente.
- **FR-003 — Leitura:** `GET /v1/characters/:id/map?scale=region|continent` devolve, no nível do personagem, as células a até 8 células da dele: `{ i, j, center, terrain, terrainShare, objects }`. O chão predominante é o de maior contagem (empate: o id menor).
- **FR-004 — Memória:** o adaptador de memória calcula na leitura, percorrendo o disco de cada célula; o contrato é o mesmo.
- **FR-005 — Cliente:** seletor de escala no mapa (Local, Região, Continente). Nas escalas agregadas, cada célula é um hexágono com a cor do chão predominante e o desenho do objeto mais comum; entrada de caverna ou passagem ganha um ícone. Tocar uma célula mostra o resumo. O personagem aparece na posição real.

## Success Criteria

- [x] SC-001: contagens iguais às calculadas do zero depois de coletar, construir, renascer e editar, nos dois adaptadores. Memória: calcula na leitura. PostgreSQL: `test/adapters/pg-lod.test.ts` (troca de objeto, de chão, lote, editor: inserir, alterar e apagar) e a carga do mundo inteiro (0 contadores errados).
- [x] SC-002: no PGlite, a leitura do mapa de Região e a de Continente levam menos de 100 ms; a carga do mundo com os gatilhos fica a menos de 1,5× a sem eles. `server/scripts/measure-lod.mjs`, 2.310.122 hexágonos: Região 217 células, mediana 21 ms, p95 34, máx. 51; Continente 175 células, mediana 35 ms, p95 63, máx. 65; carga 154,6 s com os gatilhos e 108,2 s sem (1,43×; noutra rodada, 1,36×).
- [x] SC-003: ao vivo em 390 × 844, troca de escala, toque numa célula com o resumo, sem rolagem da página. Região (217 células) e Continente (o mundo da Alfa com o litoral e as entradas) desenhados; tocar a célula do personagem mostrou "Região · Floresta · 70% — Árvore 20 · Arbusto 9 · Entrada de caverna 1 · Pedra 1"; rolagem 0, mapa com 683 px.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 821 testes, 99,64% linhas / 94,41% ramos; cliente 481; catraca 64; Gauntlet PASS; Validator PASS.

## Decisões provisórias (DEC-71, pela DEC-65)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Quantas células por leitura? | Até 8 células da do personagem (217 células). No Continente isso cobre o mundo da Alfa. |
| Q2 | Como trocar de escala? | Seletor de três botões sobre o mapa. Zoom contínuo entre escalas fica para a arte final. |
| Q3 | O que a célula mostra? | Cor do chão predominante, o objeto mais comum e o ícone de ligação entre níveis; o resumo traz a parte do chão predominante e a contagem de cada objeto. |
| Q4 | Contadores quentes? | Uma linha por (célula, chave): dois jogadores na mesma célula serializam no contador até o commit. Aceito na Alfa; as linhas entram em ordem fixa para não haver impasse. |

## Achados

- Tabelas de transição só são visíveis ao `EXECUTE` da própria função do gatilho: a função comum passou a só montar o SQL (`lod_apply_sql`).
- `CHECK (n >= 0)` recusava a subtração, porque a linha proposta (−1) é conferida antes do `ON CONFLICT` somar. A restrição saiu; a recontagem confere o invariante.
- Com subconsulta no `FROM`, `lod_cell` não era embutida e cada chamada rodava um plano: a carga passou de 20 min. Reescrita como uma expressão só (divisão em float8), a carga voltou a 1,4× a sem gatilhos.
- A leitura da Região levava 65 ms de mediana e 104 de p95: a junção varria a escala inteira. O filtro por faixa de `ci` e `cj` usa o prefixo da chave e baixou para 21 e 34 ms.
- Ao vivo, no servidor de desenvolvimento (memória), o Continente levava 2 s por leitura: 1,7 milhão de hexágonos visitados. A memória agora guarda cada célula até o mapa mudar (versão subida a cada commit que escreve); a primeira leitura depois de subir o servidor leva 3 s, as seguintes, 20 ms.
- O ícone de entrada fica no canto da célula e pode cair debaixo do marcador do personagem (aconteceu na prova, com a entrada a 1 m). Fica para a arte final.
