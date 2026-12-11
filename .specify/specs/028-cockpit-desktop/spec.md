# Spec 028 — Cockpit do Desktop (Mapa 100% + HUD Flutuante Medieval Tátil)

**Status:** concluída em 2026-12-11 (`DEC-91`)
**Decisões relacionadas:** DEC-55 (tela única), DEC-65, DEC-80, DEC-91
**Depende de:** [Spec 004](../004-cockpit-do-play/spec.md), [Spec 007](../007-cockpit-compacto/spec.md)

## Contexto

No desktop (≥ 1024 px), o layout anterior usava a mesma barra inferior do celular e mantinha uma coluna fixa de 360 px vazia na direita (~30% da tela). Esta spec redesenha a experiência de desktop com **mapa em 100% da janela**, **HUD flutuante nas bordas com acabamento medieval tátil**, **atalhos de teclado**, **tooltip ao passar o mouse sobre hexágonos**, **diário compacto no canto inferior esquerdo** e **barra de status rica** (peso, montaria e ação em curso), preservando o celular intacto e mantendo zero rolagem de página (DEC-55).

## User Stories

### US-1 — Mapa em tela cheia com janelas flutuantes
Como jogador no PC, quero ver o mapa ocupando toda a tela e abrir Inventário, Skills, Clã ou Diário como janelas flutuantes recolhíveis, para explorar o mundo sem desperdiçar um terço da janela com um painel vazio.

### US-2 — Atalhos de teclado e leitura rápida ao passar o mouse
Como jogador no PC, quero alternar telas pelo teclado (`I`, `K`, `G`, `J`, `Esc`, `?`) e ver bioma, objeto e distância ao passar o mouse sobre um hexágono sem precisar clicar.

### US-3 — Estado completo na barra superior e diário à vista
Como jogador no PC, quero ver Vida, Peso carregado, Moedas, Montaria ativa e a Ação em andamento no topo, e acompanhar as últimas linhas do Diário no canto inferior esquerdo.

## Acceptance Scenarios

1. **Mapa 100% no desktop (1280 × 800):** Dado o jogador logado em `1280 × 800`, com nenhuma janela aberta, o mapa ocupa a largura inteira da tela (`rolagemDaPagina === 0`) e o dock inferior central exibe os ícones de navegação com dicas de atalho.
2. **Atalhos de teclado seguros:** Dado o foco fora de inputs, pressionar `i` abre o Inventário, `k` abre Skills, `g` abre Clã, `j` abre o Diário e `Escape` fecha a janela voltando ao mapa puro. Com o foco dentro de um `<input>`, nenhuma tecla de atalho dispara.
3. **Tooltip no hover:** Ao passar o ponteiro sobre um hexágono no mapa, aparece uma placa compacta com nome do bioma, objeto (se houver), coordenadas e distância em metros/hexes ao personagem, sem disparar requisições ao servidor.
4. **Celular preservado:** Em larguras `< 1024 px`, o layout móvel e todos os testes existentes de `PlayScreen` e `CockpitScreens` continuam passando sem regressão.

## Functional Requirements

- **FR-001 (Mapa full-bleed no desktop):** Em `lg:` (≥ 1024 px), a área do mapa ocupa `inset-0` (100% da viewport), sem coluna lateral fixa.
- **FR-002 (HUD flutuante medieval tátil):** Placa superior flutuante (personagem, local, vida, peso atual/máximo em kg, moedas, montaria ativa, conexão e ação em curso), dock inferior central flutuante, janela flutuante à direita para a tela ativa (com botão fechar `×`), e seletor de escala (`Local / Região / Continente`) posicionado sem colidir com o canto inferior esquerdo.
- **FR-003 (Diário compacto):** No desktop, as últimas 3 entradas do Diário ficam visíveis num bloco recolhível no canto inferior esquerdo, expandindo para o Diário completo ao clicar ou apertar `J`.
- **FR-004 (Atalhos de teclado):** Módulo puro `src/lib/game-client/desktop-shortcuts.ts` mapeia teclas (`i`, `k`, `g`, `j`, `Escape`, `?`) ignorando eventos com modificadores ou originados em campos editáveis; modal de ajuda acessível por `?`.
- **FR-005 (Tooltip no hover do hexágono):** `HexMap.tsx` exibe um tooltip discreto no topo-centro/rodapé ou junto do ponteiro com bioma, objeto, coordenadas e distância hexagonal ao personagem, usando apenas os dados já carregados na viewport.

## Success Criteria

- [x] **SC-001:** Em `1280 × 800` ao vivo, `rolagemDaPagina === 0`, o mapa ocupa 100% da largura e altura útil, a bússola/indicador não sobrepõe o seletor de escala e o dock flutuante abre/fecha janelas sem perder o mapa.
- [x] **SC-002:** Todos os testes do cliente (incluindo novos testes de atalhos e tooltip), Gauntlet (0 regressões), `tsc-ratchet` (0 erros) e `validate.mjs` passam.
