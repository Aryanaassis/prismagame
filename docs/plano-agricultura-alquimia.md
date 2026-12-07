# Agricultura e Alquimia: Spawns, Crescimento, Rendimento e Poções

Define o ciclo de agricultura (spawn, crescimento, colheita, pragas) e integra com alquimia (poções, reagentes, gating por tier).

## Spawns e Biomas
- `crop-spawn-config`: ajustar chances e `cropIds` por bioma com bandas por tier.
- Densidades: T1 1.0; T2 0.9; T3 0.85; T4 0.8; T5 0.75.
- Eventos: clima favorável aumenta chance em +10–20% por 15 min; pragas reduzem -10–15%.

## Crescimento e Mecânicas de Fazenda
- `cropGrowthConfigs`: tempos alvo por tier (T1 6–8 min; T2 10–14; T3 16–22; T4 24–32; T5 36–48).
- Irrigação: reduz em -10–15% o tempo; Fertilização: +8–12% de qualidade; ambos consomem insumos.
- Pragas: chance 6–10%; mitigáveis com sprays (consumo de ervas/poções).
- Upgrades de lote: mais slots, menor tempo, menos pragas; custos em ouro + materiais.

## Rendimento e Qualidade
- Fórmula base: rendimento = (semente_base * eficiência_fazenda) * (1 + fertilização) * (1 - pragas).
- Qualidade afeta alquimia: comum/forte/raro/exótico (multiplicadores 1.0/1.12/1.2/1.3).
- Chance de semente extra: 12% base; aumenta com perk e fertilização de qualidade.

## Alquimia: Categorias e Efeitos
- Poções Climáticas: resistência a frio/calor/veneno (durações 8–20 min, escaláveis por tier).
- Poções de Combate: dano elemental, crítico, velocidade de ataque; CDs e custos por tier.
- Suporte: cura por tempo, escudos, purificação; caminhos alternativos a builds defensivos.
- Catalisadores: usados em crafting avançado (aumentam qualidade/afinidades).

## Gating
- Sementes: drops por bioma e NPCs agrícolas; requer skill Agricultura para plantar.
- Alquimia: receita por tier com requisitos claros; livros/rolls via missões e elites.

## Economia e Sumidouros
- Consumo: fertilizantes, irrigação, sprays, frascos; geram demanda estável.
- Vendas: excedentes a NPCs com preços dinâmicos (evitar inflação por oversupply).

## Tuning Operacional
- Métricas: tempo total do ciclo, taxa de pragas, qualidade média, retorno por hora.
- Alavancas: tempos, chances de praga/semente, multiplicadores de qualidade, custos.
- Processo: manter agricultura como rota opcional viável, sem eclipsar caça/crafting.