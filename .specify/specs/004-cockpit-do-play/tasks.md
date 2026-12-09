# 004 — Cockpit do `/play` conforme o Cap. III — Tasks

> **Spec:** [`spec.md`](spec.md) · **Plan:** [`plan.md`](plan.md) · **Estado:** IN_PROGRESS
> Regra: `[x]` só com evidência citada (Art. IV). Node usado nas medições: 22.23.5.

## Incremento 1 — Hexágono deitado (DEC-51)

- [x] T-101: `hex-layout.ts` *flat-top* (axial → pixel, pixel → axial com arredondamento cúbico, polígono, caixa) e testes reescritos
  - Evidência (2026-12-08): `hex-layout.test.ts` 7 verdes (antes vermelho: 5 falhas): fórmulas, 6 vizinhos a √3·s, lado plano em cima, ida e volta em 1.024 pontos, arredondamento para o hex que contém o ponto, caixa justa
- [x] T-102: `HexMap` (`/play`) e `RegionMap` (`/editor`) na nova geometria; testes de componente verdes
  - Evidência (2026-12-08): os dois mapas usam só `hex-layout`, então mudaram sem tocar nos componentes. `src/lib/game-client`, `src/components/play` e `src/components/editor`: 9 suítes e 68 testes verdes; `npm run ci` PASS (51 suítes e 313 testes); catraca 64 (base 66)
- [x] T-103: prova ao vivo dos dois mapas
  - Evidência (2026-12-08): composição dev (memória) + Next em `:9002`, conta admin de dev. `/play`: hexes deitados encaixados, seleção do vizinho com contorno, "Mover para cá · 4,8 s" (Montanha). `/editor`: região de raio 6 com 127 hexes; o primeiro polígono no DOM tem vértices a 0°, 60°, … (lado plano em cima)
  - Achado (já existia antes): o contorno de foco do navegador desenha um retângulo em volta do `<g>` clicado. Vai para a T-302: o foco passa a ser desenhado no próprio hexágono

## Incremento 2 — Tema e fontes (DEC-52, DEC-53)

- [x] T-201: tokens do Cap. III; restos `--ui-*` removidos sem quebrar rotas em uso
  - Evidência (2026-12-08): bloco `.dark` com os valores exatos da paleta (`theme.ts`, `MANIFESTO_PALETTE`). O painel era #292929 e o destaque `38 98% 63%` não era #ffae42; o teste pegou os dois. Primário e anel de foco agora em âmbar. `--ui-*` e a regra `body` morta saíram; `.road` ficou (usada pelo `RegionGrid` do protótipo). Mapas: fundo `bg-background`, rejunte e anel de seleção pelas constantes do tema (`HEX_GROUT`, `SELECTION_RING`); o anel âmbar passa 3:1 em todos os terrenos (`biomes.test.ts`)
- [x] T-202: Playfair Display e PT Sans por `next/font`
  - Evidência (2026-12-08): `layout.tsx` com `next/font/google` (variáveis `--font-headline` e `--font-sans`); `h1`–`h3` e `CardTitle` em Playfair. Ao vivo: corpo em "PT Sans", título "Seus personagens" em "Playfair Display", as duas fontes carregadas e **0 recursos de outra origem** (`performance.getEntriesByType('resource')`). `lang` passou de `en` para `pt-BR`
- [x] T-203: teste de contraste dos tokens (SC-004)
  - Evidência (2026-12-08): `theme.test.ts` 5 verdes (antes vermelho): tokens = paleta, texto e texto secundário ≥ 4,5:1 sobre fundo e painel, texto do botão ≥ 4,5:1 sobre o âmbar, destaque ≥ 3:1. `npm run ci` PASS (52 suítes e 318 testes); catraca 64. Prova ao vivo no `/play` (botão "Mover para cá" âmbar, anel âmbar). O `next build` fica para a T-701 (sobrescreveria o `.next` do dev no ar)

## Incremento 3 — Câmera

- [ ] T-301: `camera.ts` puro (tela ↔ mundo ↔ axial, zoom ancorado, pan, faixa visível, centrar)
- [ ] T-302: `useCamera`: arrasto com limiar, pinça, roda não passiva, teclado, botões + / − e "Centrar em mim"; foco de teclado desenhado no hexágono (sem o retângulo padrão do navegador)
- [ ] T-303: LoD (ícone no zoom médio), marcador sempre visível, *tooltip*; raio de visão (Q1)
- [ ] T-304: Editor Cartográfico com a mesma câmera

## Incremento 4 — Ações Ativas e notificações

- [ ] T-401: servidor: `activeJob.startedAt` (porta, memória, PostgreSQL, contrato)
- [ ] T-402: painel de Ações Ativas com barra e tempo restante
- [ ] T-403: `journal.ts` (evento + catálogo → texto), notificações e diário da sessão

## Incremento 5 — Anatomia mobile first

- [ ] T-501: barra de status
- [ ] T-502: barra inferior (Mapa, Inventário, Skills; Clã e Social "em breve") e layout desktop

## Incremento 6 — Inventário, Skills e Jornada Inaugural

- [ ] T-601: tela de Inventário (carga, filtro, ordenação, detalhe)
- [ ] T-602: tela de Skills (total / limite, barra, cadeado)
- [ ] T-603: Jornada Inaugural

## Verificação

- [ ] T-701: suítes, cobertura, `npm run ci`, catraca, `next build`; prova ao vivo em desktop e 390 px (SC-005, SC-006)
