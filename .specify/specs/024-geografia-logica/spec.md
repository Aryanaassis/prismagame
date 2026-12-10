# 024 — Geografia com lógica — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (Q1 respondida; Q2 e Q3 em decisão provisória: os 30 biomas ficam, cada um com causa; província = célula do mapa de Região) (pedido do PO em 2026-12-10: "precisamos de biomas com lógica, para o comércio funcionar"; pré-requisito da spec 023)
> **Fontes:** pedido do PO; DEC-84 e spec 023 (comércio regional); spec 008/012 (gerador do mundo e mapa agregado); `server/src/domain/world-gen.ts`.

## Diagnóstico do gerador atual

- **Umidade é ruído solto:** não chove mais perto do mar nem menos atrás das montanhas, então deserto encosta em selva sem motivo.
- **Temperatura:** só 30% vem da latitude, e a altitude não esfria nada.
- **Rios são curvas de nível de um ruído:** não nascem na serra, não descem e não chegam ao mar.
- **Biomas fantásticos** caem onde um ruído "estranheza" manda, sem causa no terreno.
- Resultado: não há regiões com cara própria. Sem isso, "commodity da região" vira sorteio, e o comércio da spec 023 não tem lógica para o jogador aprender.

## Escopo proposto (gerador novo, determinístico pela semente)

1. **Relevo:** o de hoje (fbm e máscara de ilha) mais cordilheiras (ruído em crista ao longo de linhas de falha), para ter serras contínuas e não picos soltos.
2. **Temperatura:** latitude (peso alto) menos altitude (o gradiente: cada faixa de altura esfria), mais um pouco de ruído.
3. **Vento e chuva:** um vento dominante por faixa de latitude. A umidade nasce no mar e é levada pelo vento; sobre terra ela cai aos poucos, e cai muito ao subir uma serra. O lado de lá da serra fica seco (sombra de chuva → estepe e deserto).
4. **Rios de verdade:** cada hexágono escoa para o vizinho mais baixo; o fluxo acumula; onde passa do limite vira rio, que sempre termina no mar ou num lago (as depressões viram lagos). Rio deixa as margens úmidas (várzea).
5. **Costa:** terra encostada no mar vira faixa costeira (praia, mangue se quente e úmido, falésia se alta).
6. **Biomas pela tabela clima × relevo (Whittaker):** temperatura × umidade dão o bioma comum; altitude dá colina, montanha, geleira.
7. **Fantásticos com causa:** vulcânico e obsidiana nas linhas de falha; cristal no coração das serras; pântano assombrado em várzea velha e fechada; ilhas flutuantes só sobre o mar alto. Raros e em manchas, não salpicados.
8. **Províncias:** o mapa agregado (spec 012) ganha o resumo de cada célula: bioma dominante, rio, costa, serra. É a base das commodities da spec 023 (sal na costa, ferro na serra, peixe no rio, especiaria no quente e seco…).

## User Stories

- **US-1:** como jogador, olho o mapa de Continente e entendo o mundo: serras, rios que descem para o mar, deserto atrás das montanhas, floresta úmida na costa ao vento.
- **US-2:** como comerciante, sei onde procurar sal, ferro ou seda pela geografia, sem tabela secreta.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Rio que chega ao mar
  Given um mundo gerado por qualquer semente
  When sigo um rio hexágono a hexágono, sempre para o vizinho mais baixo
  Then chego ao mar ou a um lago, nunca a um beco

Scenario: Sombra de chuva
  Given uma serra perpendicular ao vento dominante
  When comparo a umidade média dos dois lados
  Then o lado a sotavento é mais seco

Scenario: Altitude esfria
  Given dois hexágonos na mesma latitude
  When um está bem mais alto
  Then ele é mais frio
```

## Functional Requirements (rascunho)

- **FR-001:** domínio puro e determinístico: campos (relevo, temperatura, vento, umidade, fluxo), classificação e províncias. Medido: tempo e memória da geração do mundo inteiro (DEC-80).
- **FR-002:** conteúdo: a tabela clima × relevo e as causas dos fantásticos; o validador recusa bioma inalcançável.
- **FR-003:** propriedades testadas sobre várias sementes: rio sempre desce e termina; sombra de chuva; altitude esfria; todo bioma aparece; nada fantástico sem causa.
- **FR-004:** ferramenta de pré-visualização (imagem do mundo por semente) para o PO escolher a semente.

## Perguntas abertas (decisão do PO)

- ~~Q1 — o mundo atual~~ **Respondida pelo PO em 2026-12-10 (DEC-85):** mundo novo do zero; estamos em desenvolvimento.
- **Q2:** manter todos os 30 biomas de hoje ou enxugar para os que têm causa geográfica clara?
- **Q3:** a escala: quantos hexágonos de 1 m (spec 008) por província? A proposta é a célula do mapa de Região.

## Success Criteria

- [x] SC-001: as propriedades da FR-003 sobre 20 sementes. Prova: `WORLD_SEEDS=20 npm test -- test/domain/world-climate.test.ts` (7/7; 6 sementes no dia a dia). A sombra de chuva conta só as faixas com vento dominante (peso > 0,8): na transição sopram os dois e não há sotavento; a altitude conta só faixas com planalto (terço alto ≥ 0,64).
- [x] SC-002: a geração do mundo inteiro dentro do orçamento de tempo e memória medido antes (sem regressão, DEC-80). Medido em 1.155.061 hexes: antes 26.029 ms / 542 MB; depois 15.255 ms / 286 MB (o perfil apontou `rankNormalize`: ordenação com comparador trocada por Float64Array nativa + busca binária; vizinhos em tabela).
- [ ] SC-003: o PO aprova a pré-visualização de uma semente (`node scripts/world-preview.mjs --seed N --out mundo.png`, após `npm run build`).
