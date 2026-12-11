# Spec 036 — Telas de Mundo: Cidades, Mercado P2P e Guerra de Clãs (Fase III, Item III-8)

**Status:** concluída em 2026-12-11 (`DEC-99`); SC-001 e SC-002 cumpridos
**Decisões relacionadas:** DEC-55 (tela única), DEC-65, DEC-91 (cockpit desktop), DEC-94 (guerra), DEC-95 (cidades), DEC-96 (mercado P2P), DEC-97 (social), DEC-99
**Fonte canônica:** Manifesto Capítulo III (Interface com o Real, 5 ícones na barra principal, texto primeiro) e Capítulo VI (Fase III — Polimento de UI)

## Contexto

As Specs 031, 032 e 033 entregaram o backend completo e os métodos de API de **Guerra de Clãs**, **Cidades/Prefeito** e **Mercado entre Jogadores**. Esta spec entrega as telas visuais no cliente para todas essas mecânicas, preservando a barra canônica de 5 ícones e a regra de tela única (DEC-55):
- **Cidades** e **Mercado P2P** entram como abas dentro da tela **Social** (`Chat | Cidades | Mercado`);
- **Guerra** entra como aba dentro da tela de **Clã** (`Membros | ... | Guerra`).

## User Stories

### US-1 — Gerir Cidades, Eleições e Políticas do Prefeito pela interface
Como jogador, quero ver a lista de cidades, fundar uma nova cidade no meu hexágono, me candidatar/votar na eleição mensal e (se for Prefeito) ajustar impostos e Santuário diretamente pela tela **Social → Cidades**.

### US-2 — Publicar, comprar e cancelar ordens no Mercado P2P pela interface
Como jogador numa cidade, quero abrir **Social → Mercado**, listar as ordens locais, publicar um item do meu inventário para venda, comprar de outro jogador ou cancelar minhas ordens.

### US-3 — Acompanhar e conduzir Guerras de Clãs pela interface
Como membro de um clã, quero abrir **Clã → Guerra** para ver o placar das guerras em andamento, declarar guerra (50.000 moedas) ou erguer uma Torre de Controle (500 moedas) no hexágono do clã.

## Acceptance Scenarios

```gherkin
Scenario: Painel de Cidades exibe cidades, permite fundar e mostra controles de política apenas ao Prefeito
  Given o jogador na aba Social → Cidades
  When a lista de cidades carrega
  Then cidades existentes exibem nome, taxas, Santuário e botões Candidatar-se / Votar
  And o formulário de Política (taxas 0–25% e Santuário) aparece apenas quando mayorId === character.id

Scenario: Painel de Mercado P2P permite publicar ordem de venda, comprar e cancelar
  Given uma cidade selecionada na aba Social → Mercado
  When o jogador preenche item, quantidade e preço e envia
  Then postSellOrder é chamado e a lista de ordens é atualizada

Scenario: Painel de Guerra lista guerras, declara guerra e constrói Torre de Controle
  Given o jogador num clã na aba Clã → Guerra
  When clica em "Erguer Torre (500 moedas)" ou envia o ID do clã rival
  Then buildControlTower ou declareWar é chamado
```

## Functional Requirements

- **FR-001 (Tipagem estrita):** `protocol.ts` define `CityData`, `MarketOrderData` e `ClanWarData`; `api.ts` e `useGame.ts` substituem `unknown` pelos tipos estritos.
- **FR-002 (`CitiesPanel.tsx`):** Lista cidades, formulário de fundação (10.000 moedas), ações de candidatura/voto e edição de política (Prefeito).
- **FR-003 (`P2pMarketPanel.tsx`):** Seletor de cidade, lista rolável de ordens abertas, compra/cancelamento e formulário de publicação de venda.
- **FR-004 (`WarPanel.tsx`):** Lista guerras do clã com status (`WARMUP`, `ACTIVE`, `ENDED`) e placar, formulário de declaração (50.000) e botão de Torre de Controle (500).
- **FR-005 (Integração tela única):** `SocialScreen.tsx` oferece abas `Chat | Cidades | Mercado`; `ClanScreen.tsx` oferece a aba `Guerra`, mantendo `rolagemDaPagina === 0` (DEC-55).

## Success Criteria

- **SC-001:** Testes unitários em `WorldPanels.test.tsx` cobrem `CitiesPanel`, `P2pMarketPanel` e `WarPanel`.
- **SC-002:** Todos os portões passam (Jest cliente, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS e `next build` verde).
