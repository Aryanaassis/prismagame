# 006 — Lei da Espada — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-09 · **Status:** IN_PROGRESS
> Decisões: DEC-47, DEC-48, DEC-27, DEC-55, DEC-56, DEC-58, DEC-59.

## Estratégia

Sete incrementos, cada um entregável sozinho, com TDD e prova. A regra de combate é pura, no anel 0 do servidor (`server/src/domain/combat.ts`). Os casos de uso só orquestram a transação. O cliente só desenha e pede.

1. **Regras puras do combate** (FR-003 a FR-009, Q1–Q8, Q11). Acerto, dano, mitigação (Cap. IV 1.1); melhor arma e armadura do inventário com o fator de qualidade; simulação em *ticks* semeada pelo job; vitória, derrota e fuga; regeneração da vida a partir da hora; validação do início; resolução (loot, ganho de Combate e Defesa); faixa de risco por simulação de várias sementes. Propriedades: mesma semente → mesmo relato; skill, arma ou armadura maiores nunca pioram a chance de vitória.
2. **Conteúdo** (FR-001, FR-009, FR-010, Q9, Q13). Criaturas no esquema e no validador; itens com `weaponDamage`/`attribute` e `armorValue`; skills Combate e Defesa no personagem novo; Lança de Pedra e Gibão de Couro; alcançabilidade estendida (criatura → loot → receita), verde no `alpha.json` e vermelha num exemplo impossível.
3. **Vida no servidor** (FR-006). Migração: `health_updated_at` para a regeneração sem *timer*; adaptadores memória e PostgreSQL, contrato; a vida sai no estado do personagem já regenerada.
4. **Ação HUNT no servidor** (FR-002, FR-007, FR-011, FR-012). Migração: job HUNT com a criatura do início guardada; `start-hunt`, resolução idempotente (loot, skill, vida, evento), cancelamento sem loot; rota `POST /v1/characters/:id/actions/hunt`; criaturas e risco no catálogo. Teste de conservação (SC-004).
5. **`/play`** (FR-013). "Caçar" no menu do hexágono com as criaturas do bioma e o risco; vida na barra de status com o tempo até encher; Ações Ativas, relato no diário e notificação; dano e armadura no detalhe do item. Medição da tela única (DEC-55).
6. **Editor** (FR-014, FR-009). Editor de Criaturas com auditoria e mundo vivo; campos de combate no Editor de Itens.
7. **Verificação** (SC-001 a SC-006).
