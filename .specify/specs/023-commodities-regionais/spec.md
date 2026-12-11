# 023 — Commodities regionais e mercados locais — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** concluída em 2026-12-10 (DEC-84, DEC-85, DEC-89)
> **Fontes:** pedido do PO (2026-12-10): "não teremos fast-travel... só veículos e montarias, nunca portais. O mercado mundial deverá seguir a disponibilidade de recursos em cada região... commodities específicas de cada região, obrigando reinos, clãs e cidades a negociarem entre si"; Manifesto I (sistemas, não roteiros: a demanda sobe o preço); Manifesto IV 3.2 (taxa de 5%); spec 020 (moeda, livro-razão, Mercador da Orla); spec 022 (clãs, tesouraria, diplomacia).

## Contexto

- **Depende da spec 024 (geografia com lógica):** sem regiões com causa geográfica, a commodity regional é sorteio.

- Hoje o Mercador da Orla tem tabela fixa, e o mundo gerado tem biomas, mas nenhum produto é exclusivo de uma região.
- A direção do PO: viajar sempre custa tempo, e o comércio entre regiões é o motor social. Para isso, cada região precisa de algo que as outras não têm, e o preço de cada mercado precisa refletir o que existe (e falta) em volta dele.

## Regras de base (DEC-84, do PO)

1. **Sem viagem instantânea.** Nada teletransporta personagem ou item: nem portal, nem recall, nem mercado global que entregue à distância. Toda viagem é caminhada, montaria ou veículo, e custa tempo.
2. **Item só muda de lugar carregado.** O que se compra numa região só chega a outra no inventário de alguém (ou numa carroça/montaria) que fez a viagem. Não há banco ou baú compartilhado entre lugares.
3. **Mercados são locais.** Cada mercado (NPC hoje; de jogadores e de cidades depois) tem preço e estoque próprios.

## Escopo proposto

1. **Províncias.** O mundo se divide em províncias (células do mapa agregado, spec 012), cada uma com um perfil: a soma dos recursos dos seus biomas.
2. **Commodities (DEC-89).** 12 produtos específicos por bioma ligados às atividades centrais do jogo:
   - **Armas e ferramentas:** Minério de Ferro (montanha/colinas), Madeira de Lei (floresta/selva), Lasca de Obsidiana (vulcânico/badlands), Sílex Fino (estepe/planície);
   - **Armaduras:** Couro Grosso (tundra/taiga), Seda Fina (floresta/pântano), Lã das Colinas (colinas/savana);
   - **Poções:** Âmbar do Pântano (pântano), Erva Glacial (tundra/neve), Resina do Deserto (deserto/ermo);
   - **Comidas:** Sal Marinho (costa/praia), Especiarias (deserto/savana).
3. **Preço por escassez.** O mercado de cada povoado compra e vende pelo preço-base vezes um fator de escassez local: o que a província e as vizinhas produzem fica barato, o que vem de longe fica caro. O fator vem da distância até a fonte mais próxima e do estoque do mercado. Comprar baixa o estoque e sobe o preço; vender faz o contrário; o estoque volta ao normal com o tempo.
4. **Demanda das construções.** Receitas e construções de nível alto pedem commodities de outras regiões, então quem constrói precisa comprar de longe (Manifesto I).
5. **Transporte.** A carga é o limite: o peso do inventário trava quanto se leva. Montarias e veículos (próxima spec) aumentam a carga e a velocidade, mas nunca tornam a viagem instantânea.
6. **Informação.** O preço de um mercado só se sabe estando nele, ou por quem passou por lá: a tela guarda os últimos preços vistos, com a data.

## User Stories

- **US-1:** como comerciante viajante, compro Sal barato na costa, levo a pé (ou de carroça) para a montanha e vendo caro; quanto mais gente faz isso, menor a margem.
- **US-2:** como Líder de clã numa região de ferro, troco ferro com o clã da floresta por seda, porque nossas construções pedem as duas.
- **US-3:** como jogador, vejo no mercado de cada povoado o que é local (barato) e o que é importado (caro), e anoto os preços que vi pelo caminho.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Preço por escassez
  Given o Sal nasce só na província da costa
  When comparo o preço de compra do Sal no povoado da costa e no da montanha, a 50 hexágonos
  Then na montanha ele custa mais, na proporção da distância até a fonte

Scenario: O mercado reage ao volume
  Given o mercado da montanha compra Sal a 30
  When vendo 50 de Sal ali
  Then o preço de compra cai a cada unidade, e volta aos poucos com o tempo

Scenario: Nada viaja sozinho
  Given comprei Sal na costa
  When tento vender no mercado da montanha sem ter viajado
  Then é recusado (NOT_AT_LOCATION), porque o Sal está no meu inventário, comigo, na costa
```

## Functional Requirements (rascunho)

- **FR-001:** domínio: perfil de província (recursos e commodities pela semente), fator de escassez (distância à fonte e estoque) e preço; funções puras e determinísticas.
- **FR-002:** conteúdo: lista de commodities (id, nome, peso, biomas de origem, raridade) e preço-base; o validador recusa commodity sem origem possível.
- **FR-003:** mercados NPC em povoados gerados por província, com estoque por item (o contador compacto da spec 020) e a curva de preço.
- **FR-004:** HTTP e cliente: o mercado mostra preço local e a marca "local" ou "importado"; a tela guarda os últimos preços vistos em cada mercado.
- **FR-005:** contrato: nenhuma ação muda posição ou inventário à distância (SC-002).

## Perguntas abertas (decisão do PO)

- ~~Q1~~ **Respondida pelo PO em 2026-12-10 (DEC-85):** os portais para masmorras e exploração ficam como estão; são outra coisa, não viagem rápida.
- ~~Q2~~ **Respondida pelo PO em 2026-12-10 (DEC-89):** mais itens específicos por bioma ligados às atividades centrais (batalhas, armaduras, armas, ferramentas, poções, comidas) — 12 commodities na Alfa.
- ~~Q3~~ **Respondida pelo PO em 2026-12-10 (DEC-89):** sim, o mercado de jogadores (ordens de compra e venda) também é local por povoado.
- ~~Q4~~ **Respondida pelo PO em 2026-12-10 (DEC-89):** sim, cidades e reinos cobram imposto de importação ajustável pelo prefeito.

## Success Criteria (rascunho)

- [x] SC-001: dois mercados a 50 hexágonos um do outro têm preços diferentes para a mesma commodity, e a diferença cobre o tempo da viagem para quem leva carga cheia (arbitragem possível, mas não infinita: o preço converge com o volume).
- [x] SC-002: nenhum caminho do código move personagem ou item entre lugares sem passar pelo tempo de viagem (consulta e negociação à distância recusadas com `NOT_AT_LOCATION`).
- [x] SC-003: 12 commodities por bioma/atividade carregadas em `alpha.json`, validadas por `validateContent` e expostas em `/v1/catalog` e `/v1/characters/:id/markets/:merchantId`.
