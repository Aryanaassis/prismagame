# Estudo 27 — Abrir clareiras: construir onde há árvore ou arbusto

> **Origem:** dúvida aberta na spec 063. Diretriz do PO: toda dúvida gera um estudo profundo (`DEC-144`).
> **Estatuto:** estudo (`DEC-04`). A solução aplicada é provisória (`DEC-147`) e reversível pelo conteúdo.
> **Método:** Manifesto e código relidos, medição do planeta com [`server/scripts/measure-clearings.mjs`](../../server/scripts/measure-clearings.mjs) e busca de casos em outros jogos.

---

## 1. Resposta curta

1. **É uma incoerência com a Lei, não uma escolha livre.** O Manifesto (Cap. I) diz: "Uma floresta pode ser desmatada para dar lugar a uma fazenda". O jogo impedia.
2. **O toco e o arbusto colhido passam a ceder à obra.** Minério e planta rara continuam guardando o lugar.
3. **Se a obra for desmontada, a natureza retoma o chão:** volta o toco, e a árvore em 24 h. Antes, o chão ficava morto para sempre.

## 2. Como era

- Construir exige hexágono sem objeto (`placementProblem`, spec 011).
- A árvore cortada vira Toco, e o Toco vira Árvore em 24 h (spec 010). O lugar nunca fica vazio. O mesmo vale para o Arbusto.
- Desmontar parede, piso ou bancada deixa o hexágono sem objeto e sem hora de renascer: nada volta a nascer ali.

## 3. Medição

Chance de um terreno sorteado estar todo livre (a pedra conta como livre, porque se quebra). 400 mil sorteios no planeta:

| Bioma | Hexágono livre | 7 m² | 19 m² | 37 m² | 37 m² com clareira |
|---|---|---|---|---|---|
| Selva | 31,3% | 0,1% | 0,0% | 0,0% | 32,2% |
| Floresta | 53,1% | 1,2% | 0,0% | 0,0% | 50,6% |
| Taiga | 65,8% | 5,6% | 0,0% | 0,0% | 62,9% |
| Bosque de Sequoias | 66,6% | 5,5% | 0,0% | 0,0% | 99,4% |
| Planície | 94,2% | 65,6% | 31,5% | 10,8% | 72,6% |
| Colinas | 93,2% | 60,6% | 26,0% | 7,2% | 73,0% |

A partir do nascimento, que fica numa Floresta:

| Terreno livre mais próximo | Antes | Com clareira |
|---|---|---|
| 7 m² | 11 m | no próprio lugar |
| 19 m² | 95 m | no próprio lugar |
| 37 m² | 97 m | no próprio lugar |

Na prática, **não se fazia uma casa de 19 m² em floresta nenhuma**, e o jogador nasce numa.

## 4. Custo e abuso

- Derrubar uma árvore leva 62 s com skill 10, 22 s com skill 50 e 10 s com skill 100. O piso de madeira custa 2 madeiras e 5 s de base.
- Uma casa de 37 m² na Floresta tira cerca de 13 árvores de um total de 390 mil no raio de 1 km do nascimento.
- **O abuso possível:** pavimentar e desmontar mataria a floresta para sempre, por uma madeira por árvore. A retomada pela natureza fecha essa porta: só fica sem árvore o chão que tem obra de pé.
- **Jazidas:** se o resto do ferro ou do âmbar cedesse à obra, um clã apagaria a riqueza de uma região com piso. Por isso eles ficam fora.

## 5. O que outros jogos fazem

| Fonte | O que relata | Uso aqui |
|---|---|---|
| [Northbeach Games, "Regrowing Trees"](https://northbeachgames.freshdesk.com/support/solutions/articles/154000222073-regrowing-trees) | a árvore volta enquanto o toco existe; destruir o toco a remove; perto da base ela não volta | a mesma ideia: a obra limpa o toco |
| [Wurmpedia, "Stump"](https://wurmpedia.com/index.php/Stump) | o toco é enfeite e não impede terraformar nem replantar | o toco não deve travar o terreno |

São poucas fontes, lidas pelo resumo da busca. Elas ilustram o padrão; quem decide o caso é o Manifesto.

## 6. Opções

| Opção | A favor | Contra |
|---|---|---|
| A. Deixar como está | nada a fazer | contraria o Manifesto; floresta sem casas |
| **B. O toco cede à obra e a natureza retoma** (aplicada) | reusa a regra do Cascalho; sem ferramenta nem tela novas | pátio sem piso não fica limpo: a árvore volta em 24 h |
| C. Ação própria de arrancar o toco | chão limpo sem piso | ação, tempo e ferramenta novos; desmatamento permanente sem obra |
| D. B só em terra com dono | menos abuso | casa de novato exigiria comprar terra; hoje se constrói em terra livre |

## 7. Limites

- A conta de terreno ignora inclinação, dono e vizinhos.
- A fazenda do Manifesto ainda não existe no jogo: a clareira só abre o espaço para ela.
- Chão terraformado não recebe de volta a planta do bioma antigo.
- O que foi desmontado antes desta versão continua vazio.

## 8. Pergunta ao PO (não bloqueia)

1. **Q1:** confirma a opção B? Para desfazer, basta tirar `clearable` do Toco e do Arbusto colhido no conteúdo.

**Resposta do PO (2026-12-17):** "sim, confirmo". A `DEC-147` deixa de ser provisória.
