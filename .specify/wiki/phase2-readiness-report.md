# Relatório de Prontidão — Fase II (II-7 e II-8)

> Gerado em 2026-12-11 a partir de `server/content/alpha.json` (alpha-16).

## 1. Integridade e alcançabilidade (DEC-48 / II-7)

- Validação completa do conteúdo: **OK (0 violações)**
- Biomas de superfície: **31** (incluindo `LAKE`)
- Receitas alcançáveis a partir de personagem novo: **5/5**
- Criaturas vencíveis a partir de personagem novo: **4/4**
- Commodities regionais cadastradas: **12**

## 2. Transporte e arbitragem regional (specs 023 e 027)

| Modo | Tempo/passo (base 714 ms) | 50 hexágonos | Capacidade total |
|---|---:|---:|---:|
| A pé | 714 ms | 35.7 s | 30 kg |
| Mula de Carga | 643 ms | 32.1 s | 80 kg |
| Cavalo de Montaria | 428 ms | 21.4 s | 50 kg |
| Carroça de Madeira | 607 ms | 30.4 s | 150 kg |

- Exemplo de arbitragem (`iron-ore`): compra na origem **22** moedas → venda a 50 hexes (com 5% de imposto de importação) **44** moedas (margem bruta **+22** moedas/unid.).

## 3. Massa de moeda pelo livro-razão (II-8)

| Motivo | Lançamentos | Emitido | Sumidouro | Líquido |
|---|---:|---:|---:|---:|
| BUY | 2 | 0 | 120 | -120 |
| CLAN | 1 | 0 | 100 | -100 |
| DEV_GRANT | 1 | 200 | 0 | 200 |
| FEE | 9 | 0 | 18 | -18 |
| SELL | 7 | 176 | 0 | 176 |

- Saldo em personagens: **138** · Tesouraria de clãs: **0** · Soma do livro-razão: **138**
- Conservação de moeda (DEC-48): **ÍNTEGRA (diferença 0)**
