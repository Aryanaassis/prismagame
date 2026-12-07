# Atributos e Habilidades: Fórmulas, Sinergias e Progressão

Define as relações entre atributos base e estatísticas derivadas, a progressão de skills e perks e suas sinergias com combate e crafting.

## Atributos Base
- Força (STR): dano físico, carga, estabilidade contra empurrões.
- Destreza (DEX): precisão, taxa crítica, velocidade de ataque/projéteis.
- Inteligência (INT): dano mágico, mana, eficácia de poções/encantos.
- Vigor (VIT): vida, resistências físicas gerais, recuperação.
- Espírito (SPI): mana regen, resistências elementais, duração de buffs.

## Derivados (fórmulas referência)
- Vida: 100 + VIT*14 + STR*3.
- Mana: 60 + INT*12 + SPI*6.
- Stamina: 80 + VIT*8 + DEX*6.
- Armadura efetiva: base equipamento * (1 + VIT*0.015).
- Resist. elemental: base equipamento * (1 + SPI*0.02).
- Dano físico: base arma * (1 + STR*0.018 + DEX*0.008).
- Dano mágico: base foco * (1 + INT*0.02 + SPI*0.006).
- Crítico: 5% + DEX*0.15%; multiplicador: 1.5x + INT*0.004.
- Velocidade de ataque: base * (1 + DEX*0.006).
- Mana regen: base 3/s + SPI*0.15/s.

Valores podem ser ajustados por tier para manter as bandas de TTK alvo.

## Soft Caps e Diminuição Retornante
- A partir de 50 pontos em um atributo, aplicar DR progressivo (ex.: +60% do ganho original até 80; +40% até 110; +25% acima).
- Incentiva spreads e evita dominância de um único atributo.

## Skills e Progressão
- Skills: Combate (Armas, Magias, Defesa), Profissões (Coleta, Pesca, Alquimia, Ferraria, Carpintaria).
- Ganho de XP: por uso eficiente; aplicar bônus por risco (tier mais alto rende mais XP).
- Cap por fase: Fase 1 até 40; Fase 2 até 60; Fase 3 até 80; Endgame até 100.
- Perks a cada 10 níveis: escolhas que definem estilo (ex.: “Arqueiro Ágil”, “Encantador Metódico”).

## Sinergias
- STR + VIT: frontliners; DEX + INT: híbridos de controle; INT + SPI: suportes/encantadores.
- Profissões afetam eficiência de craft (menos custo, mais qualidade) e acesso a receitas.

## Gating por Skill
- Requisitos mínimos por receita/bioma/estação; comunicar claramente na UI.
- Ex.: Ferraria 30 para Aço; Alquimia 45 para poções exóticas.

## Tuning Operacional
- Métricas: distribuição de atributos, taxa de crítico média, tempo de kill por build, nível de skill por tier.
- Alavancas: coeficientes, soft caps, XP por ação, perks por faixa.
- Processo: manter variedade de builds efetivos e convergência às metas de combate/economia.