# Auditoria dos Botões de Ação

Esta auditoria cobre a experiência dos botões de ação (Mover, Coletar, Caçar, Atacar, Negociar, Conversar) no mapa de Região e verifica o fluxo completo do clique até os efeitos no estado e feedback na UI.

## Sintomas reportados
- “Os botões de ação continuam não funcionando” — ao clicar, nada aparente acontece.

## Achados principais
- Desabilitação genérica: `TileActions.tsx` desabilita todos os botões com `!canInteract` quando o jogador está sem HP, com `currentAction` ativo ou `travel` ativo. Se qualquer um destes estiver verdadeiro, todos os botões ficam desabilitados.
- Gating de prontidão: `gating.ts` define `evaluateReadiness` que retorna `severity` ('ok' | 'warn' | 'block'). `GameProvider.tsx` usa este gating em `handleStartHunting` e `handleStartHarvesting`; se `severity === 'block'`, retorna imediatamente e exibe um toast.
- Botões de Coletar/Caçar agora refletem bloqueio de prontidão no `disabled` e mostram tooltip explicativa. Antes, o clique era permitido e o provedor bloqueava internamente, causando a percepção de “não funciona”.
- Popover fechando: o popover de ações fechava após Caçar mesmo quando bloqueado, ocultando feedback. Isto foi ajustado: só fecha se a prontidão não for 'block'.
- Progresso: `PlayerProfilePanel.tsx` atualiza a barra de progresso a cada 200ms em ações (`currentAction`) e viagem (`travel`). Quando uma ação inicia corretamente, o progresso aparece.
- Thresholds de prontidão: `evaluateReadiness` bloqueia abaixo de 50% e avisa entre 50–80%. Com jogador inicial (nível baixo, equipamento básico), diversos biomas ficam “block”, especialmente fora de T1/T2.

## Correções implementadas
- `TileActions.tsx`: desabilitados botões de `Coletar` e `Caçar` quando `readinessBlocked === true`; mantida tooltip informativa.
- `RegionView.tsx`: garantido que o popover não fecha quando a prontidão for 'block' (feedback permanece visível).
- Servidor dev executado e preview validado: botões de Caçar/Coletar agora aparecem desabilitados em bloqueio; em `ok/warn` iniciam ação e a barra de progresso é exibida.

## Próximos ajustes recomendados
- Calibrar thresholds de prontidão: considerar `block < 40%`, `warn 40–75%`, `ok ≥ 75%` para onboarding mais suave.
- Revisar `TierRequirements` dos biomas de início para reduzir bloqueio no early game.
- Adicionar testes de UI para estados `disabled` e tooltips em `TileActions` cobrindo mineração, coleta, caça em biomas de diferentes tiers.

## Arquivos relevantes
- `src/components/game/TileActions.tsx`: lógica de botões, cálculo de `canInteract`, `readiness`, tooltips.
- `src/components/game/RegionView.tsx`: handlers que chamam o provedor e controlam o popover.
- `src/components/game/GameProvider.tsx`: implementação real de ações, gating, toasts, logs, progresso e limpeza de `currentAction`.
- `src/lib/gating.ts`: heurísticas de prontidão.