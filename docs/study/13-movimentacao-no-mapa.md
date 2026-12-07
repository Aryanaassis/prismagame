# Sistema de Movimentação: Estudo Aprofundado

Objetivo: consolidar diretrizes, fórmulas, dados e UI/UX para movimentação em duas camadas (Region e World), integrando progressão, economia e exploração. Este estudo cobre: atributo `speed`, estradas (Region/World), peso do inventário, itens/poções, terreno/bioma, pathfinding, path trace (estilo HoMM), montarias e veículos, além de fórmulas, métricas, persistência e roadmap.

## 1) Visão Geral
- Escopos: `Region View` (tiles locais) e `World View` (hexes globais) com regras convergentes e ajustes por escala.
- Filosofia: sistema profundo, legível e tunável; evita snowball via caps e penalidades; favorece planejamento e infraestrutura.
- Integração: progressão (gear/buffs), economia (custos de construção/manutenção), exploração (biomas/terrenos/clima).

## 2) Atributo Speed
- Definição: `speedMultiplier = max(0.25, Σ multiplicadores ativos)`, combinando fontes: equipamentos, buffs/poções, estrada, montaria/veículo, perks de facção.
- Aplicação: `duration_ms = floor(base_ms / speedMultiplier)` em cada passo de movimento.
- Fontes típicas de bônus:
  - Equipamentos: botas, amuletos, capas.
  - Buffs/poções: haste, vento favorável, óleo nas botas.
  - Infraestrutura: `roadTier` por tile/aresta.
  - Montaria/veículo: cavalo, barco, carruagem.
  - Facção/perks: trilhas internas, escolta.
- Caps sugeridos: `max_speedMultiplier_total = 2.5× (Region)`, `2.0× (World)`.

## 3) Estradas (Region e World)
- Road Tier:
  - `T0` Fundação: estado de obra; sem bônus.
  - `T1` Estrada simples: `region = 1.4×`, `world = 1.25×`.
  - `T2` Pavimentada: `region = 1.8×`, `world = 1.45×`.
  - `T3` Magistral/endgame: `region = 2.2×`, `world = 1.6×`.
- Aplicação por camada:
  - Region: cada tile tem `roadTier` que ajusta `duration_ms` daquele passo.
  - World: cada aresta/hex tem `roadTierEffective` (média ponderada da faixa ou grafo dedicado).
- Fórmula de ajuste: `duration_ms = floor(base_ms / (speedMultiplier * roadMultiplier))`.
- Restrições: biomas `allowedBiomes`; clima extremo reduz efetividade (`storm_penalty`).

## 4) Peso do Inventário (Encumbrance)
- Variáveis: `carryCapacity`, `currentWeight = Σ(item.weight * qty) + gear`.
- Penalidade contínua: `encumbrance = currentWeight / max(1, carryCapacity)`.
  - `encumbrancePenalty = clamp(0, k * max(0, encumbrance - 1), 0.50)` com `k ≈ 0.15`.
  - `effectiveMultiplier = speedMultiplier * (1 - encumbrancePenalty)`.
- Faixas opcionais:
  - Leve `<70%`: sem penalidade.
  - Média `70–100%`: -10% a -25%.
  - Pesada `100–130%`: -25% a -40%; proíbe sprint.
  - Super `>130%`: -50% e bloqueios (ex.: montanha íngreme).
- Montarias/veículos elevam `carryCapacity` e reduzem penalidades.

## 5) Itens e Poções
- Buffs:
  - `haste_potion`: `+20% speed` por `N min`.
  - `wind_charm`: `+10–30%` em planícies/deserto.
  - `snow_boots`: melhora em `tundra/snow`.
- Debuffs:
  - `mud`: -15% em `swamp` sem botas.
  - `storm`: -20% global; -40% no mar sem barco robusto.
- Stacking: somatório com caps; algumas poções não funcionam montado (balance).

## 6) Terreno e Bioma
- Custos base por tile/hex:
  - `plains = 1.0×`, `forest = 1.3×`, `mountain = 1.6×`, `desert = 1.4×`, `tundra = 1.4×`, `swamp = 1.5×`, `river crossing = 2.0×` sem ponte.
- Clima/condições:
  - `rain_heavy`: `+0.15×` em `forest/swamp`.
  - `snow`: `+0.20×` em `tundra/mountain`.
  - `wind_strong`: `-0.10×` a favor em planícies, `+0.10×` contra.
- Estrada anula parte do custo de terreno: aplicar `max(roadTierRatio, 1 / terrainPenalty)` por bioma.

## 7) Pathfinding
- Region: `A*` com heurística `hex_distance` e custo dinâmico por tile (`terrain`, `roadTier`, `weather`, `encumbrance`, `movementMode`).
- World: grafo de hexes/arestas ponderadas; `A*` com heurística `cube_distance`.
- Restrições de operação: `max_path_hex`, `max_path_minutes` por requisição; nós obrigatórios (ponte/porto/estrada T1+).
- Caminhos dinâmicos: replanejar se `weather/roadTier` mudarem significativamente; cache leve com TTL curto por `regionId`.
- API proposta:
  - `planPath({ from, to, mode, constraints }) -> PathPlan`.
  - `PathPlan.steps[] = { coord, cost_ms, terrain, roadTier }`, `PathPlan.total_ms`, `warnings[]`.

## 8) Path Trace (estilo Heroes of Might and Magic)
- Conceito: visualizar o caminho planejado com segmentos coloridos e custo por passo; manter histórico (últimos `N` passos).
- UI:
  - Overlay com números de ordem, micro-barras de tempo e `ETA`.
  - Lista de penalidades/bônus (estrada, terreno, buffs, montaria).
  - Interação: editar caminho, inserir waypoints, pausar/retomar.
- Execução: tick de progresso por passo; cancela/replaneja em eventos; World com linha geodésica, Region tile a tile.

## 9) Montarias e Veículos
- Montarias (cavalo, camelo, rena): `speed_bonus`, `carryCapacity_bonus`, restrições por bioma/terreno; `stamina` e `feed` opcional.
- Veículos (barco, carruagem): modos `sailing/wheeled`; regras de `embark/disembark`; carruagem exige estrada `T1+`.
- Troca de modo: `movementMode = foot|mounted|sailing|vehicle`.
- `getSpeedMultiplier` incorpora `mode` e restrições (`allowedTerrainsByMode`).
- Progressão: integrados ao endgame; manutenção e custo (ouro/recursos).

## 10) Fórmulas
- Region base: `base_region_ms_per_tile = 1000`.
  - `terrainRatio = terrain_cost[biome]`.
  - `modeMultiplier = mode_bonus[mode]`.
  - `duration_ms = floor(base_region_ms_per_tile * terrainRatio / (speedMultiplier * roadMultiplier * modeMultiplier))`.
- World base: `base_world_ms_per_hex = 2000` (mesma estrutura de cálculo).
- Encumbrance: `effectiveMultiplier = speedMultiplier * (1 - encumbrancePenalty)`.
- Caps: `min_duration_ms_per_step = 250`; `max_speedMultiplier_total` conforme seção 2.

## 11) Modelo de Dados (Proposto)
- Player
  - `speed: { base: number, bonuses: Bonus[] }`
  - `carryCapacity: number`, `currentWeight: number`
  - `movementMode: 'foot'|'mounted'|'sailing'|'vehicle'`
  - `mountId?: string`, `vehicleId?: string`
  - `activeBuffs: Buff[]`
- Buff: `{ id, type: 'speed'|'terrain'|'mode', value, expiresAt }`
- Mount: `{ id, name, speed_bonus, carryCapacity_bonus, allowedBiomes[], stamina }`
- Vehicle: `{ id, name, mode, speed_bonus, allowedTerrains[], embarkRules }`
- RoadNetwork: por camada; `roadTier` por tile/aresta.
- PathPlan: conforme API; `pathTrace` histórico leve.

## 12) UI/UX
- Indicadores: barra de movimento com `ETA`, `tiles/min`, penalidades; ícones de `roadTier`, `mode`, `encumbrance`.
- Tooltip detalhado: fatores ativos (estrada/terreno/buffs/montaria) e caps.
- Interação: planejamento com waypoints; editar arrastando; botões `embark/disembark`, `mount/dismount`.
- Preferências: toggle “Preferir estrada” no pathfinding; filtro visual por estrada/bioma.

## 13) Métricas e Observabilidade
- `avg_travel_time_ms` por bioma/camada; `travel_time_adjustment_ratio = adjusted/base`.
- `path_replans_total`, `embark_events_total`, `encumbrance_penalty_seconds_total`.
- Dash de tuning por região/bioma.

## 14) Persistência e Operação
- MVP client-side: estado local e `localStorage` (compatível com código atual).
- Replanejamento: TTL curto para caches, recalcular em mudanças relevantes (clima/estrada).
- Futuro backend: eventos `move_request`, rate limits, validações e sincronização.

## 15) Roadmap
- MVP:
  - Estender `getSpeedMultiplier` (`src/lib/player-speed.ts`) para incorporar `movementMode`, `buffs`, `roadTier` e `encumbrancePenalty`.
  - Introduzir pesos básicos dos itens e `carryCapacity`.
  - Path trace simples no Region; `A*` básico com custo de terreno/estrada.
- Iteração 2:
  - Montarias (cavalo T1) e barcos simples; `embark/disembark` com locais apropriados.
  - World pathfinding com grafo de arestas e opção “Preferir estrada”.
- Iteração 3:
  - Tiers de estrada (T1–T3), carruagem, clima/tempo.
  - UI avançada de path trace com edição de waypoints e estimativas.
- Endgame:
  - Perks de facção impactando estrada, escoltas e rede de portos/estradas.

## 16) Integração com o Código Atual
- Função central: `getSpeedMultiplier` (`src/lib/player-speed.ts`). Proposta de extensão:
  - Incorporar `movementMode`, `buffs`, `roadTier`, penalidades de `encumbrance` e caps.
- Region:
  - Substituir cálculos fixos (ex.: `moveDurationSeconds`) por fórmula tunável da seção 10.
- World:
  - Adicionar grafo de arestas com custos por hex; heurística de distância e preferência por estrada.
- UI:
  - Overlay de path trace no `RegionView` e indicador simples no `WorldView`.

---

Este documento serve como referência de design para implementação incremental da movimentação. Recomenda-se iniciar pela extensão de `getSpeedMultiplier` com `movementMode`, `buffs` e `encumbrance`, seguida de um path trace básico em Region e heurísticas de estrada no World.

## 17) Modelos Físicos e Biológicos (Energia, Fadiga, Ritmo Circadiano)
- Energia metabólica: cada modo de movimento consome `stamina` com taxa dependente de terreno/slope/encumbrance, influenciando `speedMultiplier` via curva de fadiga.
  - `staminaDrain = baseDrain * terrainRatio * (1 + encumbrancePenalty)`; `staminaRegen` aumenta parado ou com itens (ex.: tenda, fogueira).
  - Curva de fadiga: `fatigueFactor = 1 / (1 + e^(α*(stamina% - β)))` aplicada multiplicativamente.
- Ritmo circadiano: janelas de performance (`dayBoost`, `nightPenalty`) ajustadas por raça/perks; lanternas removem penalidade de visão noturna.
- Microdescanso e cadência: movimentos longos inserem pausas automáticas (moduláveis na UI) que equilibram `stamina` e mantêm velocidade média estável em viagens prolongadas.

## 18) Economia da Mobilidade e Estrutura Social
- Pedágios e taxas dinâmicas: estradas controladas por facções cobram `toll` variável por congestionamento/horário/clima; pagar reduz delays e risco.
- Manutenção e custo total de propriedade (TCO): 
  - Estradas T1–T3 possuem `maintenanceCost` periódico; ausência de manutenção causa degradação gradual do `roadTier` e da `roadMultiplier`.
  - Obras temporárias (“estradas sazonais”) expiram e deixam trilhas de uso (`trailEmergence`).
- Seguro e escolta: contratar escolta reduz risco de encontro, mas diminui velocidade por formação; apólices cobrem perdas e introduzem tomada de risco estratégica.
- Governança: facções podem publicar `mobility edicts` (limite de carga, prioridade de comboios), alterando parâmetros globais de movimento.

## 19) Inteligência de Navegação, Memória e Cartografia
- Familiaridade de rota: `familiarityLevel 0–1` por aresta/tile; aumenta com uso, decai com tempo/clima; concede `+5–15%` à velocidade e reduz erro de navegação.
- Cartografia: skill desbloqueia `map quality tiers` que reduzem custos de pathfinding e melhoram heurísticas (menor replanejamento).
- Navegação inerente: penalidades de “desorientação” fora de estrada sem ferramentas (bússola, sextante); buff de “guia local” remove penalidades na região.
- Sinalização e marcos: jogadores/assentamentos colocam placas que conferem bônus leve de familiaridade aos que as ativam; visível na UI como “bônus próximo”.

## 20) Vetores Ambientais Dinâmicos (Vento, Correntes, Inclinação)
- Slope/declividade: custo adicional baseado em gradiente entre tiles, dependente de modo (pé/carruagem) e condições (neve, lama).
- Vento e correntes: vetoriza custos em `sailing`; `windVector` e `currentVector` projetados no eixo de movimento; pathfinding segue campos vetoriais.
- Fricção/tração: parâmetro por bioma e modo; pneus/casco/solado interagem com lama/neve/areia.
- Microclima: bolsões de clima local (vales, falésias) alteram parâmetros; UI indica “corredores de vento” e “zonas abrigadas”.

## 21) Multiagentes, Tráfego e Formação
- Capacidade e largura de via: cada estrada possui `capacity` (unidades/min) e `laneWidth`; congestionamento gera delays e aumenta custo de passo.
- Formação de comboio: linha/coluna/escudo alteram velocidade e risco; “batedores” opcionais reduzem encontros, com pequeno custo de coordenação.
- Reservas e bloqueios: nós estreitos (pontes) aplicam fila; pathfinding usa “reservas temporais” para estimar espera com base em tráfego previsto.
- Colisões suaves: priorização por regras (pedágio, facção, prioridade humanitária) e negociação leve entre agentes em cruzamentos.

## 22) Infraestrutura Viva (Degradação, Manutenção, Emergência)
- Degradação por uso/clima: estradas acumulam desgaste; tráfego pesado acelera; clima extremo aplica “eventos de dano” que exigem reparo.
- Obras de emergência: construir `bypass` temporário contorna bloqueios com penalidades; expira (TTL) convertendo-se em trilha.
- Evolução orgânica: trilhas surgem por uso frequente e podem ser formalizadas em T1 via investimento; UI mostra “tendência de trilha”.

## 23) Risco, Stealth e Encontros
- Curva stealth vs velocidade: aumentar velocidade eleva “pegada sonora” e risco de encontro; reduzir velocidade ou usar camuflagem diminui.
- Hotspots de emboscada: biomas e topografias com bônus aos emboscadores; estrada magistral reduz muito risco mas aumenta pedágio.
- Inteligência adversária: criaturas e facções aprendem rotas frequentes (familiaridade inversa) e posicionam emboscadas; forçar variabilidade é benéfico.

## 24) Algoritmos e Arquitetura de Mobilidade
- Region:
  - `A*` com custo dinâmico por tile; cache de `edge costs` com TTL curto; detecção de mudanças aciona replanejamento incremental.
  - `Any-angle (Theta*)` opcional para suavização em terrenos abertos, respeitando restrições de modo.
- World:
  - `Contraction Hierarchies (CH)` para consultas rápidas em grafos grandes; pesos dinâmicos via “potenciais” de clima/tráfego.
  - `K-shortest paths` com `penalização de desvio` para alternativas plausíveis (UI pode oferecer escolhas).
- Tráfego e reserva:
  - `Time-expanded graph` para nós de capacidade e janelas de travessia; estimativa de espera via fila M/M/1 simplificada.
- Arquitetura de código:
  - `src/lib/movement/` (modelo e fórmulas), `src/lib/terrain/`, `src/lib/roads/`, `src/lib/pathfinding/` (Region/World), `src/lib/traffic/`.

## 25) UI/UX Avançado
- Path trace enriquecido: camadas de custo (terreno, estrada, clima, tráfego) com sliders para visualizar contribuição.
- “Roteador inteligente”: sugere 3 rotas (rápida, segura, econômica) com comparativo de `ETA`, risco, pedágio.
- Waypoints com restrições: “evitar ponte”, “preferir estrada”, “limite de pedágio”, “parar a cada N minutos”.
- Previsão e nowcasting: sobreposição temporal indicando como `ETA` muda com clima/fluxo; consumo opcional de recursos para projeções mais precisas.

## 26) Métricas, Telemetria e Tuning
- Heatmaps de movimento por bioma/estrada, `congestion_index` por nó, `maintenance_need_index` por segmento.
- Qualidade de rota: `route_quality_score` combinando tempo, risco, pedágio e conforto (slope/terreno).
- A/B de parâmetros: experimento de multiplicadores por bioma/estrada; impacto em retenção e tempo de viagem.
- Logs éticos e privacidade: agregação por região; opt-in para jogadores; minimização de dados pessoais.

## 27) Roadmap Plus (Estendido)
- MVP+: familiaridade, pedágio básico, tráfego simples (capacidade por ponte), UI de comparador de rotas.
- Iteração 2+: CH no World, reservas em nós, trilhas emergentes, obras temporárias.
- Iteração 3+: montarias com `stamina` e humor, veículos com física leve (aceleração/freio), fricção por bioma.
- Endgame+: governança de mobilidade, seguro, escolta, pedágio dinâmico, estrada magistral com manutenção profunda.

## 28) Ideias Não Usuais e Revolucionárias
- Mobilidade reputacional: “crédito de estrada” por contribuição a manutenção; buffs de velocidade em rede da facção.
- Leis de tráfego lúdicas: eventos de “patrulha” que premiam formação segura; infratores sofrem penalidades temporárias.
- Estradas cantantes: segmentos mágicos que afinam cadência e reduzem fadiga ao ritmo da música; sinergia com bardos.
- Bússola social: seguir “rotas populares” concede bônus de familiaridade rápido, mas aumenta risco de emboscada inteligente.
- Pontos de vista cênicos: rotas belas concedem buffs morais (pequena redução de fadiga) com custos maiores de tempo.
- Eco-feedback: trilhas degradam fauna/risco; facções ecológicas aplicam limites de tráfego com contrapartida de bônus.
- Cartas de navegação colecionáveis: desbloqueiam heurísticas de pathfinding especiais e atalhos limitados.

## 29) Integração com Economia e Endgame de Estradas
- Road kits endgame: custos altos justificam `roadTier` robusto e manutenção; pedágios financiam TCO.
- Incentivos de rede: construir conexões estratégicas desbloqueia bônus regionais (redução de risco, aumento de capacidade).
- Contratos públicos: leilões de manutenção/expansão com metas de `congestion_index` e recompensas.

## 30) API Detalhada (Proposta)
- `getSpeedMultiplier(ctx: MovementCtx): number` — incorpora modo, buffs, estrada, terreno, encumbrance, fadiga, clima.
- `planPath(req: PathRequest): PathPlan` — parâmetros de preferências e restrições; retorna alternativas com métricas.
- `estimateTraffic(segmentId, timeWindow): TrafficEstimate` — capacidade/espera prevista.
- `updateFamiliarity(segments[], delta): void` — atualiza memória de rota.
- `applyMaintenance(roadSegmentId, action): RoadState` — integra degradação e upgrades.

## 31) Testes e Validação
- Unit: fórmulas de `duration_ms`, encumbrance, fadiga, estrada por tier e bioma; casos de vento/corrente.
- Integration: pathfinding com mudanças de clima/estrada; reservas em nós; tráfego simulando congestionamento.
- UI: path trace e comparador de rotas; previsões consistentes.
- Balance: simulações por região/bioma; metas de `ETA mediana`, `congestion_index` e risco.