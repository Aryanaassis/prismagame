# Segurança e Anti-cheat

Proteções contra exploração, automação abusiva e manipulação de mercado.

## Objetivo
- Manter jogo justo e servidor autoritativo.

## Medidas
- Rate limiting, verificação de integridade, validação server-side.
- Detectar padrões anômalos (spoofing, wash trading, macros).
- Logs auditáveis e bans graduais.
 - Honeypots e missões isca para detectar bots.
 - Sandbox de suspeitos com restrições; escalonamento de confiança.
 - Fingerprinting de dispositivos e correlação de sessões.

## Unidades e Janelas
- Rate limit de comandos: `cmds/min` por jogador/sessão; janela em segundos (`s`).
- Burst permitido: contagem (`N`) por janela com cooldown em minutos (`min`).
- Reconexão: limite de `resend_request` em `req/min` e backoff exponencial (`s`).
- Mercado (anti-manipulação): ordens por minuto (`orders/min`) e profundidade mínima em `coins`.
- Alertas operacionais: thresholds explícitos em janelas de 5–15min.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de política/contratos (ex.: `security@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `player_id`, `session_id`).
- `expires_at`: expiração ISO8601 (ex.: sandbox, bans, desafios).
- `ttl_minutes`/`ttl_hours`/`ttl_days`: tempos de vida conforme ação (CAPTCHA, sandbox, ban).
- `rate_limit_hint`: sugestão (ex.: `"cmds/min"`, `"orders/min"`).
- `source_subsystem`: origem (ex.: `security-engine`).
- `correlation_id`: auditoria e rastreabilidade.
- `audit_retention_days`: retenção mínima recomendada (≥ 90 dias).

### Detalhamento de Unidades e Limites
- Janelas de detecção: `min` (5/15) para agregação; latência de decisão `seconds`.
- Entropia temporal: `variance_ms` por ação; limiar mínimo por tipo.
- Fingerprinting: `device_hash` estabilidade por `days`; correlação cruzada em `sessions/day`.
- Reconexão: `ack_timeout_seconds`, `resend_backoff_seconds`, max `N` tentativas.
- Sandbox: `sandbox_ttl_hours` com restrições por `features/allowed`; revisão `hours`.
- Bans: `ban_duration_hours/days` escalonados; auditoria `≥ 90 days`.
- CAPTCHAs discretos: `challenge_rate_per_day` e janela `minutes` de validade.

### Métricas e Alertas
- `command_rate_limited_total{player}` e `burst_cooldown_violations_total{player}`.
- `resend_request_flood_total{session}` e `ack_timeout_security_total{session}`.
- `market_manipulation_suspicions_total{region,item}` e `sandbox_entries_total{player}`.
- `captcha_challenges_total{player}` e `captcha_failures_total{player}`.
- `ban_events_total{player}` e `ban_review_latency_hours_p95`.

## Modelo de Ameaça
- Botting/macros: ciclos de colheita/movimento perfeitos e padrões de tempo.
- Teleport/position spoof: tentativas de mover fora de adjacência/custos válidos.
- Dupes/inventário: repetição de comandos, inconsistências de deltas e crafting.
- Exploração de mercado: spoofing/layering, wash trading, abuso de alts.
- Reconexão maliciosa: flood de `resend_request` e corrida de versões.

## Sinais e Detecção
- Entropia de tempo de ações; variação mínima suspeita.
- Taxa de comandos por janela; picos e bursts.
- Inconsistência entre previsão do cliente e estado autoritativo.
- Anomalias de preço/volume por item/região.
- Correlação de dispositivos/sessões e sobreposição de IPs.

## Resposta e Aplicação
- Escalonamento: avisos → sandbox → restrição de features → ban.
- Limites dinâmicos por confiança; desafios adicionais (CAPTCHAs discretos).
- Auditoria automática de eventos críticos; logs com `correlation_id`.

## Programas e Simulações
- Bug bounty com escopo para duplicação e reconexão.
- Red team em staging: simular ataques de reconexão, flood e dupes.

## Dependências
- [Autenticação](./authentication-and-accounts.md)
- [Economia](./economy.md)
