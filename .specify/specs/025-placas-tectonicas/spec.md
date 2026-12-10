# 025 — Placas tectônicas, deriva e relevo erodido — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (o PO aprovou as prévias v15–v17: "perfeito!"; DEC-86)
> **Fontes:** pedidos do PO em 2026-12-10 ao ver as prévias; spec 024 (geografia com lógica); DEC-85 (mundo novo); `server/src/domain/world-tectonics.ts`, `world-gen.ts`, `world-climate.ts`; `server/scripts/world-preview.mjs`.

## Diagnóstico (depois da spec 024)

- **Um continente só e formas ovais:** o relevo era ruído fbm com máscara de ilha, então as costas eram ovais e havia sempre uma massa central.
- **Rios semirretos:** a drenagem desempatava sempre do mesmo jeito.
- **Montanhas em domo:** a serra era um ruído de crista largo, borrado, sem vales.
- **Neve e biomas estranhos em anéis ovais:** a temperatura tinha 40% de ruído em manchas grandes, e os biomas estranhos saíam de limiares sobre um ruído suave.
- **Só um polo frio:** a temperatura era uma reta do norte ao sul.

## Escopo

1. **Placas antes do continente:** um supercontinente sobre placas irregulares; cada placa anda.
   - Onde as placas se afastam, nasce crosta oceânica (dorsal ou rifte).
   - Onde continentes colidem, a crosta engrossa e sobe cordilheira.
   - Onde o oceano mergulha sob o continente, nasce um arco vulcânico.
   - A erosão gasta as cordilheiras velhas.
2. **Deriva longa, simulação fechada:** a grade da simulação é um toro (a crosta que sai por um lado entra pelo oposto). A deriva roda em fases; a cada fase as placas são redesenhadas com direções novas, e a última fase é a ruptura que espalha os continentes.
3. **Água a 50%** (DEC-86; a faixa da spec 002 passa a 30–50%).
4. **Costa e detalhe:** deformação do domínio em várias escalas e ruído de erosão costeira (golfos, penínsulas, ilhas). O fundo do mar é mais liso que a terra, para os morros do fundo não soldarem continentes.
5. **Erosão fluvial em rodadas:** a drenagem é calculada, cada rio escava o vale pela raiz da área drenada (mais na montanha), nunca abaixo do mar. A drenagem é refeita sobre o relevo escavado, 4 vezes.
6. **Cristas em várias escalas** só onde a tectônica ergueu montanha; montanhas mais altas e em maior área.
7. **Temperatura pelo sol e pela altitude:** máxima no equador, mínima nos dois polos (85% do peso); o resto é ruído local. A neve segue as curvas de nível.
8. **Biomas estranhos por sub-bacia:** cada sub-bacia herda o valor do ponto onde deságua. As fronteiras caem nos divisores de água e nos rios.
9. **Prévia:** o PNG da semente com recorte (`--crop q,r,raio`) e relevo alto exagerado só na imagem.

## User Stories

- **US-1:** como jogador, vejo continentes e ilhas com costas recortadas, serras velhas e novas, e entendo por que estão ali.
- **US-2:** como jogador, sigo um vale de montanha e encontro um rio que o escavou; a neve está nos picos e nos polos.
- **US-3:** como PO, gero a prévia de uma semente e julgo o mundo antes de publicá-lo.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Deriva sem perda na borda
  Given a simulação das placas numa grade fechada (toro)
  When a deriva roda por muitas épocas
  Then todo hex tem 6 vizinhos recíprocos e a crosta continental não some na borda

Scenario: Vários continentes
  Given o mundo da Alfa em escala menor, em 6 sementes
  When conto as massas de terra com 4% ou mais da terra
  Then em ao menos 5 sementes há 2 ou mais continentes

Scenario: Rio sem trecho reto longo
  Given as mesmas sementes
  When sigo cada rio
  Then nenhum corre mais de 14 hexes na mesma direção

Scenario: Biomas estranhos pelas bacias
  Given um mundo gerado
  When comparo a estranheza de um hex com a do vizinho para onde ele escoa
  Then na maioria dos casos é a mesma (mesma sub-bacia)

Scenario: Neve no alto e no frio
  Given um mundo gerado
  When olho os hexes de terra mais frios
  Then a elevação média deles está bem acima da média da terra
```

## Functional Requirements

- **FR-001:** `hexGrid(raio, wrap)` com vizinhança de toro (6 centros espelhados); recíproca em qualquer raio.
- **FR-002:** placas contínuas que cobrem a grade (inundação por custo de ruído em três escalas).
- **FR-003:** supercontinente com a fração pedida da área.
- **FR-004:** velocidades das placas de soma zero; em fases, com mais espalhamento na última.
- **FR-005:** deriva determinística, que move a crosta, sem borda, e ergue cordilheira na crosta continental.
- **FR-006:** parâmetros inválidos (velocidade fora de (0, 1], menos de 2 placas) são recusados.
- **FR-007:** amostrador contínuo (altura e montanha finitas em todo o plano).
- **FR-008:** erosão fluvial em rodadas (`climate.erosion`), com o mar como nível de base.
- **FR-009:** temperatura pelo sol (sen da latitude) e pela altitude.
- **FR-010:** estranheza por sub-bacia (`climate.basinArea`), com o posto da âncora para a bacia inteira.
- **FR-011:** o gerador muda de versão (`geo-v5-plates`) e o mundo ao vivo é regenerado (DEC-85).

## Success Criteria

- **SC-001:** 2+ continentes em ao menos 5 de 6 sementes (medido: 5 de 6; a semente 42 fica com uma massa).
- **SC-002:** maior trecho reto de rio ≤ 14 hexes (medido: 7–12).
- **SC-003:** estranheza constante ao longo da drenagem em mais de 60% dos passos.
- **SC-004:** a terra mais fria é bem mais alta que a média.
- **SC-005:** o mundo inteiro (raio 620) gera em ~25 s na prévia; medido antes: 15 s (spec 024). O custo é só de geração, uma vez por mundo.

## Fora do escopo

- A arte pintada do mapa no cliente (árvores, montanhas e texturas desenhadas): esforço à parte, só com inspiração das referências do PO.
- Lagos como bioma próprio.
