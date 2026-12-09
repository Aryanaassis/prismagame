# 004 — Cockpit do `/play` conforme o Cap. III — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-08 · **Status:** IN_PROGRESS
> Decisões: DEC-51 a DEC-54. Estudo: [`19-interface-arqueologia-ao-vivo.md`](../../../docs/study/19-interface-arqueologia-ao-vivo.md).

## Estratégia

Seis incrementos, cada um entregável sozinho, com TDD e prova ao vivo. As funções puras ficam em `src/lib/game-client` (anel 0 do cliente). Os componentes só desenham e repassam gestos.

1. **Geometria *flat-top*** (FR-001, FR-017). Troca de `hex-layout.ts` e dos dois mapas. Os testes antigos de *pointy-top* são reescritos com os valores da nova orientação, mais a ida e volta axial ↔ pixel com arredondamento cúbico (necessária para a câmera).
2. **Tema e fontes** (FR-002, FR-003). Remove os restos `--ui-*` e as regras soltas do `globals.css`; tokens do Cap. III; `next/font` para Playfair Display e PT Sans; teste de contraste dos tokens.
3. **Câmera** (FR-004 a FR-008). `camera.ts` puro (`screenToWorld`, `zoomAt`, `pan`, `visibleRange`, `centerOn`). `useCamera` liga *pointer events* (arrasto com limiar, pinça), a roda (ouvinte nativo não passivo) e o teclado. O SVG passa a usar `<g transform>` em vez de encaixar tudo no `viewBox`. O raio de visão sobe para o valor de Q1.
4. **Ações Ativas e notificações** (FR-009 a FR-011). Servidor: `startedAt` em `ActiveJob` (porta, memória, PostgreSQL, contrato). Cliente: painel com barra; o feed de eventos do `useGame` passa a emitir entradas de diário (`journal.ts`, puro: evento + catálogo → texto); notificações com `role="status"`.
5. **Anatomia mobile first** (FR-012, FR-013). Barra de status, barra inferior e roteamento interno das "telas" (estado no cliente, sem novas rotas). No desktop, mapa e painel lateral lado a lado.
6. **Inventário, Skills e Jornada Inaugural** (FR-014 a FR-016).

## Arquivos

| Arquivo | Ação | Incremento |
|---------|------|------------|
| `src/lib/game-client/hex-layout.ts` + teste | editar | 1 |
| `src/components/play/HexMap.tsx`, `src/components/editor/RegionMap.tsx` + testes | editar | 1, 3 |
| `src/app/globals.css`, `tailwind.config.ts`, `src/app/layout.tsx` | editar | 2 |
| `src/lib/game-client/camera.ts`, `src/hooks/useCamera.ts` + testes | criar | 3 |
| `server/src/application/ports.ts`, `adapters/memory/memory-queries.ts`, `adapters/postgres/pg-game-queries.ts` + contrato | editar | 4 |
| `src/lib/game-client/protocol.ts`, `journal.ts`, `src/hooks/useGame.ts` | editar/criar | 4 |
| `src/components/play/*` (StatusBar, ActiveActions, Notifications, BottomNav, InventoryScreen, SkillsScreen) | criar/editar | 4–6 |

## Riscos

| Risco | Mitigação |
|-------|-----------|
| A troca de orientação quebra a seleção por teclado ou os rótulos | os testes de componente existentes (rótulos, `aria-selected`) continuam valendo; só as coordenadas de pixel mudam |
| Gestos são difíceis de testar no jsdom | a lógica do gesto (limiar, pinça, zoom ancorado) é pura e testada à parte; o componente só repassa eventos; prova ao vivo no Chrome |
| `globals.css` ainda serve às rotas antigas do protótipo (`/game`, `/admin`) | remover só o que não tem uso (`grep` antes); as rotas antigas não fazem parte do produto (Strangler Fig, spec 001) |
| Fontes aumentam o carregamento | `next/font` com `display: swap` e só os pesos usados |

## Verificação

- [ ] Cliente verde, cobertura do módulo `game-client` ≥ 95%, catraca sem regressão, `next build` verde
- [ ] Servidor verde com `startedAt` nos dois adaptadores, cobertura nos limiares
- [ ] Gauntlet e `npm run ci` PASS
- [ ] Prova ao vivo, desktop e 390 px, a cada incremento
