# 007 — Cockpit compacto e rpgístico — Tarefas

> **Spec:** [`spec.md`](spec.md) · **Plano:** [`plan.md`](plan.md) · Cada tarefa fecha com evidência (teste vermelho antes, verde depois, ou prova ao vivo).

## Incremento 1 — Mapa contínuo (FR-001)

- [x] T-101: texturas por bioma (puro): todo bioma tem textura, ids únicos, tintas derivadas da cor
- [x] T-102: `HexMap` sem sigla e sem rejunte, preenchido pela textura
  - Evidência (2026-12-09): `terrain-textures.test.ts` (5 testes) e o teste do mapa em `PlayScreen.test.tsx` escritos antes, vermelhos (módulo inexistente; sigla "Fl" ainda na tela), depois verdes. 27 motivos para 30 biomas mais a textura neutra; ladrilho de 96 com o motivo de 48 em quatro posições (normal, espelhado, deslocado), para a repetição não aparecer; base 15% mais escura que a cor do bioma. Ao vivo: mapa contínuo, sem rejunte nem sigla. O editor (`RegionMap`) mantém as siglas: é ferramenta de pintura, fora desta spec.

## Incremento 2 — Barras (FR-005, FR-004, FR-008)

- [x] T-201: barra de status com Vida em barra, ponto de conexão e faixa de progresso
- [x] T-202: barra inferior com rótulos em maiúsculas espaçadas
  - Evidência: testes de Vida (`role="meter"` com o tempo até encher no nome) e da faixa (`job-strip` a 25%) escritos antes, vermelhos, depois verdes. "em breve" saiu da tela e ficou no nome acessível e no título de Clã e Social.

## Incremento 3 — Menu do hexágono (FR-002, FR-003, FR-004, FR-006)

- [x] T-301: lista de comandos agrupada, com o motivo `BUSY` uma vez só
- [x] T-302: Ações Ativas numa linha, sumindo sem ação
- [x] T-303: uma notificação por vez
  - Evidência: três testes novos (ocupado, livre, duas notificações) vermelhos, depois verdes. As ações ganharam `target` e `time` sem mudar `label`, que segue como nome acessível ("Coletar Madeira"). O Gauntlet barrou o primeiro `Command` (7 propriedades, limite 5); a ação virou um objeto só.

## Incremento 4 — Inventário (FR-007)

- [x] T-401: grade de espaços, filtro e ordem em lista de escolha, rótulos de Arma e Armadura
  - Evidência: testes do inventário reescritos antes (nomes acessíveis "Madeira ×3", `combobox` de filtro e ordem, `WEAPON` → "Arma"), vermelhos, depois verdes. Ao vivo, nenhum texto `WEAPON`/`ARMOR` na tela.

## Incremento 5 — Prova (SC-001 a SC-004)

- [x] T-501: medição nos cinco tamanhos e portões
  - Evidência (`ferramentas/celular.mjs`, altura do mapa com o menu aberto / caçando): 320×568 = 192 / 192 px; 390×544 = 181 / 181; **390×844 = 421 / 352 (antes 394 / 328)**; 412×915 = 498 / 424; desktop 1280×585 = 503 / 503. Página com 0 px de rolagem em todos; nos celulares baixos só o painel rola por dentro. `npm run ci` PASS (444 testes); Gauntlet 0 regressões; catraca 64; `next build` verde.
  - Armadilha: rodar a catraca depois do `next build` conta um erro a mais, de `.next/types` (página antiga `game/region`). Apagar `.next/types` (artefato gerado) antes de medir.
