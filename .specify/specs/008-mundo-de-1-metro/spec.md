# 008 — Mundo de 1 metro, com chão, objeto e caverna — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-09 · **Status:** DONE em 2026-12-09 · APPROVED em 2026-12-09 (DEC-64)
> **Fontes:** Manifesto Cap. II Art. 1 (HexTiles), Art. 2 (Fluxo de Ação), Art. 3 (coordenadas axiais, viewport); DEC-57 (o hexágono é a menor unidade); DEC-61 (1 m, 1 × 1 km), DEC-62 (chão + objeto, superfície + caverna), DEC-63 (estudo 21 aprovado).
> **Origem:** [estudo 21](../../../docs/study/21-mundo-de-1-metro.md), primeira spec da sequência 008 a 013. Revisa as specs 002 (mundo) e 003 (movimento).

## Contexto

Medido hoje com o gerador da spec 002 e o conteúdo `alpha.json`:

| Raio | Hexágonos | Tempo de geração | Memória a mais |
|---|---|---|---|
| 42 (hoje) | 5.419 | 0,1 s | 1 MB |
| 620 (1 × 1 km) | 1.155.061 | 14,0 s | 588 MB |

- A geração em raio 620 é viável uma vez, na carga do conteúdo. Com dois níveis, dobra.
- O estoque de recursos hoje é **por bioma**, igual em todo hexágono (ex.: Floresta 200 de madeira). Em 1 m isso daria 200 de madeira em cada metro de floresta.
- Atravessar um hexágono leva 3 s (`moveTimeMs`). Em 1 m, o passo humano é ~0,71 s.
- O personagem guarda só `(q, r)`; não há nível.

## Escopo desta spec

Esta spec troca a **fundação**: o tamanho do mundo, as camadas do hexágono e os dois níveis. O jogo continua jogável com as regras de hoje, adaptadas:
- a coleta continua pelo estoque do hexágono (`resources`), que agora vem do **objeto** e não mais do bioma;
- o movimento continua de vizinho em vizinho, com o tempo do passo humano, e passa a respeitar objetos sólidos;
- a caverna é gerada e gravada, mas ainda não se desce a ela.

Andar até um destino (009), coleta por objeto com regeneração (010), construir (011), zoom por nível de detalhe (012) e caça por área (013) ficam para as specs seguintes.

## User Stories

- **P1** — Como jogador, eu quero um mundo de 1 × 1 km em que cada hexágono é 1 m de chão, para o mundo ter escala humana.
- **P1** — Como jogador, eu quero ver no mapa o que está sobre cada metro (árvore, arbusto, pedra), e não só o bioma.
- **P1** — Como jogador, eu quero andar no passo humano e não atravessar árvores e pedras.
- **P2** — Como PO, eu quero a caverna já gerada embaixo de todo o mundo, pronta para as specs de descer e minerar.
- **P2** — Como operador, eu quero que a carga e a regeneração do mundo grande caibam no servidor e sejam medidas.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Mundo de 1 × 1 km em dois níveis
  Given o conteúdo da Alfa carregado num banco vazio
  Then o nível 0 (superfície) e o nível −1 (caverna) têm, cada um, todos os hexágonos do raio do mundo (~620)
  And world_meta registra o gerador, os parâmetros e a contagem dos dois níveis

Scenario: Chão e no máximo um objeto
  Given qualquer hexágono gravado
  Then ele tem exatamente um chão
  And tem no máximo um objeto, com o seu estado (ex.: estoque de madeira de uma árvore)

Scenario: Objetos da superfície seguem o bioma
  Given o mundo gerado
  Then a fração de hexágonos com árvore numa mancha de Floresta fica perto da densidade de árvore da Floresta no conteúdo
  And nenhum hexágono de Água tem objeto

Scenario: Caverna de rocha com galerias e veios
  Given o nível −1 gerado
  Then a maioria dos hexágonos tem o objeto Rocha
  And há galerias sem objeto, contínuas por dezenas de metros
  And há veios de minério dentro da rocha
  And o chão da caverna acompanha o bioma de cima, pelas regras do conteúdo

Scenario: Coleta pelo estoque do objeto
  Given um personagem com machado ao lado de um hexágono com uma Árvore de estoque 5 de madeira
  When ele coleta Madeira
  Then o estoque da árvore cai, como na spec 001
  And quando chega a 0 a árvore sai do hexágono e fica só o chão

Scenario: Passo humano
  Given o personagem num hexágono de Planície
  When ele anda a um vizinho de Planície (custo 1)
  Then o job dura moveTimeMs = 714 ms

Scenario: Objeto sólido bloqueia o passo
  Given um vizinho com Árvore, Pedra, Rocha ou Veio
  When o jogador tenta andar até ele
  Then o servidor recusa com o motivo BLOCKED
  And um vizinho com Arbusto aceita o passo

Scenario: Viewport no nível do personagem
  Given um personagem na superfície
  When o cliente pede o viewport de raio 20
  Then recebe 1.261 hexágonos do nível 0, com chão e objeto
  And a resposta sai em menos de 200 ms no PostgreSQL local

Scenario: Personagens existentes depois da regeneração
  Given personagens no mundo antigo
  When o operador roda regenerate-world --confirm
  Then todos ficam no nível 0, num hexágono de terra sem objeto sólido
  And a regeneração é auditada, como na spec 002
```

## Functional Requirements

- **FR-001 Escala.** `worldRadius` passa a 620 na Alfa. Um hexágono mede 1 m entre centros (DEC-61). As frequências do gerador caem na proporção do raio (42 → 620), para os biomas formarem manchas de dezenas a centenas de metros; os valores finais são parâmetros de conteúdo.
- **FR-002 Hexágono com nível, chão e objeto.** `hex_tiles` ganha `level` (0 superfície, −1 caverna), `floor` (o antigo `terrain_type`) e `object` (id de objeto ou nulo). `resources` passa a ser o estado do objeto. A chave vira `(level, q, r)`. Amplia o Códice (IMM-001) pela DEC-62.
- **FR-003 Catálogo de objetos.** O conteúdo ganha `objects`: id, nome, se bloqueia o passo e o estoque inicial (ex.: Árvore `{wood: 5}`, Arbusto `{fruit: 3}`, Pedra `{stone: 5}`, Rocha `{stone: 3}`, Veio `{stone: 2}`). Parede, Bancada e Passagem entram no catálogo pelas specs 009 e 011.
- **FR-004 Objetos da superfície.** Cada bioma ganha `objects`: a densidade (0 a 1) de cada objeto natural. Um ruído próprio, da semente, decide por hexágono se há objeto e qual; o mesmo conteúdo e a mesma semente dão o mesmo mundo. Água e Rio não têm objeto. O campo `resources` por bioma deixa de existir.
- **FR-005 Caverna.** O nível −1 é gerado com o mesmo raio. Cada hexágono tem Rocha, salvo nas galerias (ruído "em crista", como os rios) e nas câmaras. Veios aparecem dentro da Rocha por um ruído próprio. O chão da caverna vem de uma regra do conteúdo, a partir do bioma de cima (ex.: Geleira → Caverna gelada; o resto → Caverna de pedra). Biomas novos de caverna entram no catálogo.
- **FR-006 Carga em lotes.** O loader grava o mundo num banco vazio em lotes, numa transação, e a regeneração (`regenerate-world --confirm`) faz o mesmo. O tempo total e o pico de memória são medidos e anotados.
- **FR-007 Nascimento livre.** O nascimento e a recolocação escolhem um hexágono de terra sem objeto sólido, no nível 0. O gerador abre uma clareira de raio 2 em volta do ponto de nascimento. O nível do personagem (coluna `level`) entra com a descida à caverna, na spec 009: até lá, todo personagem está na superfície.
- **FR-008 Passo humano e bloqueio.** `moveTimeMs` passa a 714 (1 m a 1,4 m/s). Andar a um hexágono com objeto que bloqueia é recusado com `BLOCKED`. O resto da spec 003 continua.
- **FR-009 Viewport e editor.** O viewport e a região do editor leem a superfície (nível 0, o único com personagens até a spec 009) e devolvem chão e objeto. O editor (Cap. V) edita chão e objeto de um hexágono.
- **FR-010 Cliente.** O mapa pinta o chão com a textura do bioma (spec 007) e desenha o objeto por cima, com um ícone vetorial provisório. O menu do hexágono mostra o chão e o objeto. Vizinhos bloqueados não oferecem "Mover".
- **FR-012 Coleta ao alcance da mão.** Como árvore, pedra, rocha e veio bloqueiam o passo (FR-008), ninguém pisa no hexágono deles. A coleta passa a alcançar 1 m: o próprio hexágono ou um vizinho. Longe disso, `NOT_AT_LOCATION`. Consequência direta da DEC-63 Q6, anotada na implementação.
- **FR-013 Identidade do mundo.** O mundo gravado passa a ser identificado também pelas densidades de objeto, pela caverna e pelo nascimento (que decide a clareira), e o gerador muda de versão (`noise-rank-v2-layers`). Um banco com o mundo antigo é recusado na carga até a regeneração explícita.
- **FR-011 Desenvolvimento leve.** O adaptador em memória guarda só a superfície (a caverna não é visível por nenhuma porta até a spec 009) e aceita um raio pequeno no conteúdo de teste; só a Alfa usa 620.

## Fora de escopo

- Descer à caverna, andar até um destino e interromper o caminho (spec 009).
- Regeneração de objetos e coleta "do objeto" com ações próprias (cortar, minerar) (spec 010).
- Construir paredes, pisos, bancadas e passagens (spec 011).
- Zoom com Região e Continente (spec 012).
- Caça por área (spec 013): até lá, as criaturas continuam por bioma do hexágono.
- Arte final de objetos.

## Perguntas ao PO

| # | Pergunta | Proposta provisória |
|---|---|---|
| Q1 | Densidades de objeto por bioma | Floresta: árvore 0,35, arbusto 0,10; Selva: árvore 0,50; Planície: arbusto 0,05, pedra 0,02; Montanha: pedra 0,30; Deserto: pedra 0,03. As demais, na mesma linha, a partir do estoque de hoje. |
| Q2 | Estoque por objeto | Árvore 5 madeira; Arbusto 3 fruta; Pedra 5 pedra; Rocha 3 pedra; Veio 2 pedra (até haver minério no catálogo). |
| Q3 | Quanto da caverna é galeria? | ~15 % dos hexágonos, em túneis de 2 a 4 m de largura e algumas câmaras. |
| Q4 | Biomas de caverna | Caverna de pedra, Caverna gelada, Caverna de cristal e Caverna de fungos, conforme o bioma de cima. |
| Q5 | Personagens da Alfa | Recolocados pelo `regenerate-world --confirm`, perto do centro, como hoje. |

## Success Criteria

- [x] SC-001: a carga da Alfa num banco vazio termina em menos de 3 min e com pico de memória abaixo de 2 GB. Medido no PGlite (`server/scripts/measure-world.mjs`): 2.310.122 hexágonos em 103,5 s, pico de 1.531 MB. A segunda carga confere o mundo e não gera nada: 0,6 s.
- [x] SC-002: o viewport de raio 20 responde em menos de 200 ms (mediana de 20 chamadas). Medido no PGlite: mediana 35,5 ms, máximo 58,4 ms, 1.261 hexágonos por resposta. **No PostgreSQL 16.6 nativo** (2026-12-10, `MEASURE_DATABASE_URL`, binários portáteis): mediana 7,5 ms, máximo 13,2 ms; carga do mundo em 61,7 s, `hex_tiles` com 251 MB.
- [x] SC-003: `hex_tiles` com índices ocupa 232 MB (159 MB de dados). Superfície: 137.562 objetos em 1.155.061 hexágonos (11,9 %, com o mar). Caverna: 15,5 % aberta.
- [x] SC-004: ciclo da Alfa ao vivo no servidor de desenvolvimento, com o mundo de raio 620 e conta de teste aleatória: nasceu numa clareira de Montanha; andou 3 m até uma árvore; o passo para dentro dela foi recusado com `BLOCKED`; coletou madeira ao lado (a árvore ficou com 4) e pedra (5 → 3); forjou o Martelo de Pedra; andou 122 m até a Floresta em 187 s e caçou o Javali. Foto em 390×844: mapa de 683 px, rolagem 0.
- [x] SC-005: servidor 683 testes (99,06 % linhas, 94,59 % ramos); cliente 451 testes; Gauntlet 0 regressões; catraca de tipos 64 (sem subir); `next build` verde.

## Achados da prova ao vivo

- **Lentidão do adaptador em memória (corrigido).** Cada transação copiava o mapa de 1,15 milhão de hexágonos: ~1,8 s por leitura. Agora a transação escreve numa camada sobre o mapa (cópia sob escrita), aplicada no commit.
- **Nascimento longe da caça (resolvido, DEC-66).** A Floresta mais próxima do nascimento (0, 0) ficava a 122 m (~3 min a pé). O PO escolheu nascer à beira de uma Floresta: o nascimento foi para (21, −122).
- **Motivos de textura que parecem objetos (para a arte).** Com 1 m por hexágono, motivos como os picos da Montanha e as árvores da Floresta se confundem com os objetos desenhados por cima. Proposta: chão com motivos de solo (pedrisco, folhas, grama baixa) na arte final.
