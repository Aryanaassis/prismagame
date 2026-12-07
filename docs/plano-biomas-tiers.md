# Biomas e Tiers: Gating, Spawns e Ritmo

Este documento estabelece regras de gating, densidades de spawn e distribuição de recompensas por bioma/tier, garantindo uma progressão previsível e recompensadora.

## Metas por Bioma/Tier
- Claridade: requisitos mínimos visíveis (nível, gear score, skill, resistência ambiental).
- Coerência: identidade de risco/recompensa por bioma, sem overlap confuso.
- Ritmo: tempos alvo para exploração, combate e coleta dentro de bandas por tier.

## Gating Recomendado
- Floresta (T1): nível ≥1, gear score ≥10, skill coleta ≥5; densidade 1.0; recursos básicos (madeira, frutas), inimigos fracos.
- Planícies (T1–T2): nível ≥3, gear score ≥20; densidade 1.1; inimigos leves a médios, chance moderada de raros.
- Rios/Lagos (T2): nível ≥6, gear score ≥35, skill pesca ≥10; risco de afogamento e status frio; peixes e ervas aquáticas.
- Montanhas (T3): nível ≥12, gear score ≥60, resistência a frio; minérios intermediários; inimigos com empurrão, terreno difícil.
- Deserto (T3–T4): nível ≥18, gear score ≥90, resistência a calor; desidratação; ervas raras e areia encantada.
- Pântano (T4): nível ≥20, gear score ≥110, resistência a veneno; terreno lento; drops alquímicos e inimigos com dano corrosivo.
- Tundra (T5): nível ≥30, gear score ≥150, resistência a geada; recursos de alto tier; elites com controle de grupo.

Exibir gating na UI do mapa e tooltips de pontos de interesse (POIs), com mensagens de preparação (ex.: “Recomenda-se Poção Anti-Veneno para Pântano”).

## Densidades e Spawns
- Densidade base por bioma: Floresta 1.0, Planícies 1.1, Rios 0.9, Montanhas 0.85, Deserto 0.8, Pântano 0.9, Tundra 0.75.
- Tamanho de grupo: T1 1–2; T2 2–3; T3 3–4; T4 3–5; T5 4–6 (varia por espécie).
- Respawn: comum 90–120s; raro 240–360s; elite 600–900s; ajustado por densidade.
- Rare events: 0.5–1.5% chance/hora de eventos locais (migração, tempestade, enxame) alterando spawns por 10–20 min.

## HUNT_TABLES: Diretrizes de Expansão
- Floresta: introduces “wolf”, “bandit-scout”, “treant-sapling”.
- Planícies: “boar”, “bandit-raider”, “wind-sprite”.
- Rios/Lagos: “pike”, “river-naiad”, “drowned”.
- Montanhas: “stone-golemling”, “harpy”, “ridge-drake”.
- Deserto: “scarab-sentry”, “sand-wraith”, “jackal”.
- Pântano: “bog-lurker”, “mud-serpent”, “swamp-witch”, “rotting-slime”.
- Tundra: “ice-wolf”, “frost-wight”, “tundra-giant”, “blizzard-sprite”.

Para cada espécie: tier, papéis (melee/ranged/support/control), resistências/fragilidades e tabela de drops por tier (com sumidouros/fluxos econômicos mapeados).

## Recompensas e Ritmo
- TTK alvo por bioma/tier conforme documento de combate; usar contra-estratégias locais (ex.: venenos no pântano, fogo no gelo).
- Ouro/hora: Floresta 120–180; Planícies 160–220; Rios 180–260; Montanhas 220–300; Deserto 250–330; Pântano 280–360; Tundra 350–500.
- Itens: 1 útil/10–15 inimigos; 1 raro/60–90; elites dão materiais-chave de crafts do tier.

## Entrada e Saída
- POIs com requisitos visíveis; portal de região falha graciosamente com dicas (ex.: “falta resistência a frio”).
- Itens de preparação: poções climáticas, capas resistentes, ferramentas adequadas; vender em NPCs próximos às fronteiras.

## Segurança e Fricção
- Derrotas: perda controlada (durabilidade -3–5%; ouro seguro até limite; salvaguarda de itens missões).
- Rotas de fuga: pontos de segurança a cada 90–120s de caminhada; esconderijos e pontos de reagrupamento.

## Tuning Operacional
- Métricas por bioma: densidade real, TTK médio, mortes/hora, ouro/hora, taxa de drop, tempo em combate vs. exploração.
- Alavancas: spawn weights, group size, respawn, resistências, dano tipo, gating mínimo.
- Rotina: coleta diária, revisão semanal e ajustes pequenos (±5–10%) para evitar overshoot.