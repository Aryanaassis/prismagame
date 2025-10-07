# Runbook Rápido de Incidentes (1-pager)

Checklist operacional para resposta a incidentes no mundo procedural.

## Sinais (Alertas)
- Latência p95 > SLO em eventos críticos.
- Backlog por partição acima do limiar.
- Aumento de DLQ ou falha em snapshots/compactions.

## Unidades, Janelas e Thresholds
- Latência p95: segundos (`s`) com janelas de 5/15min.
- Backlog: itens por partição; thresholds por `N` e crescimento por minuto.
- DLQ: entradas/min; acionar se > 0 por 3min.
- Snapshots: idade em dias (`d`); compaction em minutos (`min`) e mínimo de alterações (`N`).
- Tempo real: `req/min`, `cmds/min`; reconexões por minuto com backoff.

## Diagnóstico
- Ver métricas: latência por tipo de evento, backlog, taxa de erro.
- Logs com `correlation_id`/`event_id` e `region_id`.
- Traces: caminho do evento (ingestão → aplicação → emissão).

## Ações Imediatas
- Aplicar backpressure; escalar consumidores em partições afetadas.
- Esvaziar filas quentes com prioridade; pausar features não críticas se necessário.
- Reprocessar DLQ após corrigir invariantes; proteger contra repetição não idempotente.

## Snapshots/Compaction
- Reexecutar snapshot com locks; validar integridade; restaurar último válido se falhar.
- Compaction: ajustar janela/limiar; monitorar impacto em consulta.

## Reconexão/Tempo Real
- Verificar `state_version` e janela de replay; aumentar temporariamente TTL.
- Auditar `ack`/`resend` e quedas de conexão; ajustar backoff.

## Comunicação
- Status page interna; mensagem breve no cliente se afetar UX.
- Post-mortem com causa raiz, aprendizado e ação preventiva.

## Referências
- [Operações e Observabilidade](../subsystems/operations-and-observability.md)
- [Persistência e Armazenamento](../subsystems/persistence-and-storage.md)
- [Tempo Real](../subsystems/real-time-and-sync.md)