# 039 — Overhaul de Performance na Janela, Movimentos Fluidos, VFX e QoL — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-11 · **Status:** concluída em 2026-12-11 (`DEC-102`); SC-001, SC-002 e SC-003 cumpridos
> **Fontes:** Revisão da Fase III + auditoria de performance na janela, movimentos fluidos, efeitos visuais e QoL profundo.

## Contexto (Achados da Auditoria)

A auditoria do cliente (`/play`) encontrou 3 gargalos graves de renderização na janela e oportunidades de QoL/VFX:
1. **`usePointerGestures` (`useMapCamera.ts`):** chamava `setTip` em todo pixel de `onPointerMove`, forçando re-render de todos os ~469 `HexCell` SVG até 120×/s ao mover o mouse;
2. **`useNow(250)` (`PlayScreen.tsx`):** disparava 4×/s mesmo com o personagem parado e vida cheia, re-renderizando `World` e `HexMap` (não memoizados);
3. **Sem interpolação nem VFX:** o marcador do personagem teleportava entre hexes sem deslizamento suave, não havia trilha de caminhada nem textos flutuantes de feedback (`+1 Madeira`, `▲ Skill`, `-HP`, `+moedas`), `ActiveJobPill` exibia códigos crus (`MOVE`, `GATHER`), e `WarPanel`/`P2pMarketPanel` exigiam digitar IDs crus em vez de escolher por nome.

## User Stories

- **US-1:** como jogador, quero mover o mouse e caminhar pelo mapa a 60 fps estáveis, com movimento fluido do personagem e da câmera e feedback visual claro (VFX flutuante) a cada ação.
- **US-2:** como jogador, quero escolher clãs e itens por nome nas telas de Guerra e Mercado P2P, usar atalho de teclado para Social (`C`), ver o nome traduzido da ação em curso e inspecionar recursos/jogadores no hover do hexágono.

## Acceptance Scenarios

- **Given** o personagem parado e com vida cheia, **When** o mouse passa pelo mapa, **Then** a grade de hexágonos (`HexCell`) não re-renderiza por causa do hover nem do relógio.
- **Given** uma ação concluída (`ACTION_COMPLETED` ou `PVP_HIT`), **When** o evento chega do servidor, **Then** um texto flutuante animado (VFX) aparece sobre o mapa com o ganho ou golpe e desaparece automaticamente.
- **Given** as telas de Guerra e Mercado P2P, **When** o jogador abre os painéis, **Then** pode escolher clã alvo e item do inventário por nome amigável em vez de digitar IDs internos.

## Functional Requirements

- **FR-001 (Performance 60 fps no mapa):**
  - `useNow` só ativa o intervalo quando há `activeJob` ou `health.fullAt !== null`;
  - `HexCell`, `HexGrid`, `TerrainDefs` e `World` memoizados (`React.memo`) com callbacks estáveis;
  - `useMapCamera` só chama `setTip` quando o texto do hex sob o cursor realmente muda (evita 120 re-renders/s no `onPointerMove`).
- **FR-002 (Movimentos fluidos e câmera suave):**
  - `PlayerMarker` e `OtherPlayerMarker` usam `transform: translate(x, y)` com transição CSS GPU (`cubic-bezier(0.22, 1, 0.36, 1)`), halo pulsante suave e linha de rota tracejada até `destination` (respeitando `prefers-reduced-motion`);
  - Transição suave da câmera ao recentrar/seguir caminhada (desligada durante arrasto manual).
- **FR-003 (Efeitos visuais — VFX flutuantes):**
  - `FloatingEffects` (`src/components/play/FloatingEffects.tsx`) traduz eventos do servidor (`ACTION_COMPLETED`, `PVP_HIT`) em popups animados sobre o mapa (coleta, criação, caça, moedas, ganho de skill, golpe PvP).
- **FR-004 (QoL profundo e visual da Fase III):**
  - Atalho `C` para Social em `desktop-shortcuts.ts` e `DesktopDock`;
  - `ActiveJobPill` exibe rótulo em português (`Coletando`, `Caminhando`, `Forjando`, `Caçando`, `Construindo`, `Negociando`, `Explorando`);
  - `HexHoverPill` exibe também estoque de recursos e jogadores presentes no hexágono;
  - `P2pMarketPanel` oferece seletor de itens do inventário com nome do catálogo e quantidade disponível + filtro rápido;
  - `WarPanel` oferece seletor de clãs existentes por `[TAG] Nome` (via `browseClans`) além de campo livre.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `FloatingEffects` / tradução de VFX, atalho `C`, `jobActionLabel`, `P2pMarketPanel` e `WarPanel` (`38/38` suítes, `273/273` testes verdes).
- [x] **SC-002:** Auditoria visual ao vivo na janela `1280 × 800` (Mapa, Social/Chat, Social/Cidades, Social/Mercado, Clã) e celular `390 × 844` comprovou `rolagemDaPagina === 0` em todas as telas, zero sobreposições e capturas inspecionadas em `previas/`.
- [x] **SC-003:** Todos os portões verdes (Jest cliente, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS, `next build` verde).
