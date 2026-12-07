# Plano Completo de Progressão e Equilíbrio (Prismma MMO)

Este conjunto de documentos define metas, princípios e alavancas de balanceamento para evoluir a progressão e o equilíbrio do Prismma como um MMORPG. Ele foi pensado para ser operacional, mensurável e iterativo, conectando catálogo de jogo, economia, combate, crafting e conteúdo.

## Objetivos
- Claridade de progressão por tier e bioma, com gating explícito e justo.
- Risco vs. recompensa consistente: quanto mais difícil, melhor o retorno esperado.
- Economia estável: fontes e sumidouros de ouro equilibrados por fase.
- Diversidade de builds e papéis: atributos, habilidades e itens com sinergias claras.
- Ritmo saudável: metas de TTK, tempo de missão e tempos de crafting controlados.
- Observabilidade: métricas diretas para tunar, sem depender de feeling.

## Princípios de Design
- Gating sistêmico por tier (nível, gear score, skill, estação, bioma).
- Orçamentos de poder por tier (dano, resistência, utilidade) e por papel.
- Recompensar preparação e leitura de contexto (resistências, status, dano tipo).
- Loops de jogo coesos (caça -> crafting -> missão -> avanço) sem pontos mortos.
- Feedback claro (UI, tooltips, requisitos, mensagens) reduzindo fricção.
- Tuning orientado a dados (telemetria, AB e thresholds alvo por fase).

## Resultados Esperados (metas de referência)
- TTK alvo por tier: T1 5–8s, T2 8–12s, T3 12–18s, T4 18–25s, T5+ 25–35s.
- Ouro líquido por hora: fase inicial 120–180, média 250–350, endgame 400–600.
- Taxa de crafting útil: 60–80% dos crafts resultam em upgrade ou utilidade.
- Taxa de queda relevante: 1 item útil/10–15 inimigos; 1 raro/60–90.
- Tempo de missão típica (solo): 6–10 min; (grupo): 12–18 min.

## Estrutura do Plano (documentos)
- Biomas e Tiers: `plano-biomas-tiers.md`
- Inimigos, Combate e IA: `plano-inimigos-combate-ia.md`
- Recursos, Itens e Crafting: `plano-recursos-itens-crafting.md`
- Atributos e Habilidades: `plano-atributos-habilidades.md`
- Agricultura e Alquimia: `plano-agricultura-alquimia.md`
- Economia e Ouro: `plano-economia.md`
- NPCs, Quests e Fações: `plano-npcs-quests-facoes.md`
- Telemetria e Métricas: `plano-telemetria-metricas.md`
- Roadmap por Fases: `plano-roadmap-fases.md`

## Guia de Uso
1) Consuma a visão por tema; 2) ajuste catálogos/configs correspondentes; 3) instrumente métricas; 4) rode sessões de teste; 5) compare com metas; 6) aplique tuning incremental; 7) repita.

## Dependências técnicas
- Catálogo unificado: `src/lib/game-catalog.ts` (itens, receitas, inimigos, biomas, recursos).
- Dados: `src/lib/data.ts` (itens, receitas, inimigos, tiers, HUNT_TABLES).
- Tipos: `src/lib/types.ts` (interfaces de Item, Enemy, Recipe, Skill, Player, etc.).
- Spawn configs: `src/lib/crop-spawn-config.ts`, `src/lib/herb-spawn-config.ts`, `src/lib/creature-spawn-config.ts`.
- Farming e crescimento: `src/lib/farming-config.ts` (requisitos, ferramentas, growth configs).
- Testes de integridade: `hunt-tables-integrity.test.ts`, `enemy-tiers.test.ts`, `game-catalog.test.ts`.

## Critérios de Sucesso
- Alcance das metas de TTK e ouro por hora por tier em sessões controladas.
- Curva de progressão previsível e sem saltos injustos.
- Variedade de builds efetiva em PvE, sem dominância absoluta.
- Economia sem inflação/desvalorização fora das bandas definidas por fase.
- Telemetria cobrindo 90%+ dos loops principais com dashboards úteis.

## Próximos Passos
- Siga o índice e aplique recomendações por subsistema.
- Estruture uma rotina de tuning semanal com telemetria e decisões objetivas.
- Mantenha changelog de balanceamento por fase para rastreabilidade.