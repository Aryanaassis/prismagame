# 006 — Lei da Espada — Tarefas

> **Spec:** [`spec.md`](spec.md) · **Plano:** [`plan.md`](plan.md) · Cada tarefa fecha com evidência (teste vermelho antes, verde depois, ou prova ao vivo).

## Incremento 1 — Regras puras do combate

- [x] T-101: acerto, dano e mitigação (Cap. IV 1.1), com os limites [5%, 95%]
- [x] T-102: melhor arma e armadura do inventário, com o fator de qualidade (Q7, Q8); punhos sem arma (Q6)
- [x] T-103: simulação em *ticks* (Q2): vitória, derrota (vida 1, Q4), fuga; mesma semente → mesmo relato
- [x] T-104: regeneração a partir da hora (Q5) e validação do início (BUSY, CREATURE_NOT_HERE, TOO_WOUNDED, OVERWEIGHT)
- [x] T-105: resolução (loot só na vitória, ganho de Combate e Defesa) e faixa de risco (Q11); propriedades de monotonia
  - Evidência (2026-12-09): `server/src/domain/combat.ts` (novo, puro) e `test/domain/combat.test.ts` (24 testes) escritos antes; vermelho por módulo inexistente, depois verde. Cobertura de `combat.ts`: 100% linhas e funções. Propriedade de monotonia sobre 300 sementes contra o Filhote de Lobo: skill, dano, armadura ou defesa maiores nunca trocam vitória por fuga ou fuga por derrota (cada golpe consome um sorteio, então o caçador mais forte acerta em todos os sorteios em que o mais fraco acertou). Faixa de risco por 200 sementes fixas: Lança contra Javali = risco baixo; punhos contra Lobo = risco alto (2 de dano por golpe, 30 golpes necessários, 15 possíveis)
  - Refatoração: o ganho que cria a skill no primeiro ponto saiu de `craft.ts` para `skills.ts` (`gainOrCreateSkill`), usado pela Forja e pela caçada; testes da Forja intactos e verdes
  - Servidor 557 testes (32 pulados já existentes: PostgreSQL real e latência isolada), 99,09% linhas / 94,11% ramos; `tsc` limpo; `npm run ci` PASS (417), Gauntlet 0 regressões

## Incremento 2 — Conteúdo

- [ ] T-201: criaturas e itens de combate no esquema e no validador
- [ ] T-202: `alpha.json` (Q9) e alcançabilidade estendida (SC-003)

## Incremento 3 — Vida no servidor

- [ ] T-301: migração, adaptadores e contrato da vida com regeneração

## Incremento 4 — Ação HUNT no servidor

- [ ] T-401: job HUNT, início, resolução, cancelamento, eventos, rota, catálogo; conservação (SC-004)

## Incremento 5 — `/play`

- [ ] T-501: Caçar no menu, vida, Ações Ativas, diário; tela única medida

## Incremento 6 — Editor

- [ ] T-601: Editor de Criaturas e campos de combate no Editor de Itens, com auditoria

## Incremento 7 — Verificação

- [ ] T-701: SC-001 a SC-006
