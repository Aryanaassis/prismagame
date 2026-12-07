# Runbook — Backup e Restauração do Servidor Autoritativo

Escopo: o servidor da Fase I (`server/`). Responde ao alerta M360 M03 × POV 26 (`docs/auditoria_mestre_multidimensional_360.md`).

## O que proteger (e o que não)

| Componente | Fonte de verdade? | Backup | Motivo |
| :--- | :---: | :---: | :--- |
| PostgreSQL | **Sim** | **Obrigatório** | Contas, personagens, inventário, mundo, jobs, outbox, trilha de auditoria. |
| Redis (BullMQ) | Não | Não | É só gatilho. Perdido, o reconciliador resolve os jobs vencidos a partir do banco (testado: `pg-unit-of-work.test.ts`, "o reconciliador recupera ação cujo gatilho se perdeu"). |
| Conteúdo (`server/content/*.json`) | Sim | Git | Versionado; carregado de forma idempotente na partida. |
| Segredos | — | Gerenciador do orquestrador | Nunca em dump nem no repositório. |

## Metas propostas (decisão do PO)

- **RPO ≤ 5 min** (quanto dado se aceita perder): exige arquivamento contínuo de WAL (PITR).
- **RTO ≤ 1 h** (quanto tempo fora do ar): restauração ensaiada e cronometrada (ver "Ensaio").
- Retenção: 7 diários, 4 semanais, 12 mensais; cópia cifrada fora da região principal.

## Como fazer

1. **Preferido:** PostgreSQL gerenciado com PITR nativo (o provedor arquiva o WAL). Ativar retenção ≥ 7 dias e cópia entre regiões.
2. **Sem gerenciado:** `pg_dump -Fc` diário mais arquivamento contínuo de WAL (ex.: wal-g) para armazenamento de objetos com versionamento e bloqueio contra exclusão (WORM). Cifrar em repouso.

## Ensaio (obrigatório: backup que nunca foi restaurado não conta)

- **Automático na CI:** `server/scripts/backup-drill.sh`, no job `system`, roda depois do smoke e da carga. Ele para o servidor, faz `pg_dump -Fc`, restaura num banco novo, compara as contagens de todas as tabelas de verdade e confere que o trigger append-only da auditoria voltou. Mede o tempo total. *Estado: escrito e validado sintaticamente; só executa quando a CI rodar (depende do push).*
- **Manual, mensal, em produção:** restaurar o backup mais recente num ambiente isolado, cronometrar e registrar o tempo como evidência do RTO.

## Procedimento de restauração

1. Parar o servidor (todas as instâncias) para evitar escrita durante a troca.
2. Restaurar (PITR para o instante desejado, ou `pg_restore --exit-on-error` de um dump).
3. **Revogar todas as sessões**: `UPDATE sessions SET revoked_at = NOW() WHERE revoked_at IS NULL;`. Sessões revogadas depois do ponto restaurado voltariam a valer; todos entram de novo.
4. **Reaplicar as eliminações LGPD posteriores ao ponto restaurado** (ver "Riscos").
5. Subir o servidor. As migrações são idempotentes e só aplicam o que falta. O reconciliador resolve os jobs vencidos e o relay reenvia o outbox não publicado (at-least-once; o cliente deduplica por `eventId`).
6. Verificar: `GET /v1/admin/audit/verify` deve devolver `{"intact": true}`, e o smoke (`node scripts/smoke.mjs`) deve passar.

## Riscos conhecidos

- **Eliminações LGPD posteriores ao backup ressuscitam na restauração.** Hoje a eliminação (DEC-17) não deixa registro próprio para reaplicar. Plano: tabela append-only `erasure_log (player_id, erased_at)`, mantida fora do escopo do restore ou replicada à parte, e reaplicada no passo 4. Até existir, o passo 4 depende do registro do atendimento ao titular.
- **Ensaio automático nunca executado** (sem Docker local; a CI depende do push).
