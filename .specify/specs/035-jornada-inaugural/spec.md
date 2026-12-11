# Spec 035 — Jornada Inaugural Fluida (Fase III, Item III-7)

**Status:** concluída em 2026-12-11 (`DEC-98`)
**Decisões relacionadas:** DEC-55 (tela única), DEC-65, DEC-91 (cockpit desktop), DEC-97 (Social), DEC-98
**Fonte canônica:** Manifesto Capítulo III, Artigo 3 (A Jornada Inaugural — O Caminho do Neófito) e Capítulo VI (Fase III)

## Contexto

A Spec 004 implementou o primeiro minuto da Jornada Inaugural (`journey.ts`: brilho no hexágono vizinho → Inventário → Skills). Com o jogo agora completo (Forja, Caça, Mercador da Orla, Social e Clã) e com o novo cockpit desktop (Spec 028), esta spec torna os primeiros 15–30 minutos completamente fluidos: estende a máquina de estados da jornada para 5 marcos orgânicos, ativa os sinais de atenção também no `DesktopDock` e exibe uma placa discreta de 1 linha (**Primeiros Passos**) recolhível/dispensável, sem tutoriais forçados e mantendo `rolagemDaPagina === 0` (DEC-55).

## User Stories

### US-1 — Sinais de atenção no desktop e no celular
Como jogador novo no PC, quero ver os mesmos pulsos sutis de atenção nos ícones do dock (`Inventário`, `Skills`) que já existem no celular, guiando meu olhar sem texto intrusivo.

### US-2 — Progressão guiada em 5 passos orgânicos
Como jogador novo, quero acompanhar de forma discreta o próximo marco natural (Coletar → Inventário/Skills → Forjar → Caçar ou Negociar → Social/Clã), avançando automaticamente pelos eventos reais do servidor e podendo dispensar o guia a qualquer momento.

## Acceptance Scenarios

```gherkin
Scenario: Máquina de estados avança pelos 5 marcos a partir de eventos do servidor
  Given um personagem novo em JOURNEY_START
  When conclui coleta com ganho de skill, abre Inventário e Skills, conclui uma criação, conclui caça/troca e abre Social
  Then currentJourneyStep avança de 1/5 até 5/5 e retorna null ao concluir

Scenario: Dispensar o guia oculta a placa sem apagar o progresso
  Given o guia de Primeiros Passos visível no desktop
  When o jogador clica em "Dispensar guia"
  Then currentJourneyStep passa a retornar null e o estado persiste em localStorage

Scenario: DesktopDock exibe indicador de atenção e mantém zero rolagem
  Given atenção pendente em Inventário
  When o jogador está em 1280 × 800
  Then o botão Inventário no DesktopDock exibe o marcador data-attention="true" e rolagemDaPagina === 0
```

## Functional Requirements

- **FR-001 (Máquina de estados pura):** `src/lib/game-client/journey.ts` estende `JourneyState` de forma retrocompatível (`crafted`, `tradedOrHunted`, `socialized`, `dismissed`), adiciona `dismissJourney(state)` e `currentJourneyStep(state)` (5 passos → `null`).
- **FR-002 (Atenção no DesktopDock):** `DesktopDock` em `DesktopHud.tsx` recebe `attention` e destaca os ícones pendentes (`data-attention="true"`, pulso âmbar discreto).
- **FR-003 (Placa Primeiros Passos):** `JourneyGuide` em `DesktopHud.tsx` exibe 1 linha compacta com o passo atual (`N/5`) e botão dispensar (`×`), posicionada abaixo da barra superior esquerda sem colidir com nenhum controle.

## Success Criteria

- [x] **SC-001:** Testes unitários em `journey.test.ts` e `PlayScreen.test.tsx` cobrem os 5 passos, retrocompatibilidade de `parseJourney`, dispensa do guia e `data-attention` no desktop.
- [x] **SC-002:** Todos os portões passam (Jest cliente, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS, `next build` verde) e prova ao vivo em `1280 × 800` com `rolagemDaPagina === 0`.
