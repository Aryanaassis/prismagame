# Autenticação e Contas

Perfis de jogadores, progressão (XP/níveis), equipamento e segurança básica.

## Objetivo
- Acesso seguro e gestão de progresso.

## Fluxos
- Login via OAuth/email; tokens de sessão; proteção contra bots.
- Perfis: XP, nível, talentos, slots de equipamento.

## Unidades e Limites
- Rate limit de login: `req/min` por IP e por `player_id`.
- Cooldown de tentativas falhas: `seconds` por tentativa; lockout após `N` em `15min`.
- Sessão: `session_ttl_minutes` (minutos) e renovação por `refresh_ttl_days` (dias).
- OAuth tokens: expiração em `seconds`/`hours`; clock-skew tolerado `seconds`.
- Reset de senha: janela de validade do link `minutes`; limite `requests/min`.
- Auditoria: retenção de logs `days`; correlação via `correlation_id` em eventos.
- Política de senha: comprimento mínimo (`chars`) e complexidade por tiers.
- CAPTCHA/confiança: gates por `events/min` e score threshold.

### Meta‑campos Comuns (Globais)
- `content_version`: versão de contrato/política (ex.: `auth@1.0.0`).
- `created_at_ms`: timestamp de criação em milissegundos.
- `partition_key`: chave de partição (ex.: `player_id`, `ip_hash`).
- `expires_at`: expiração ISO8601 (links de reset, tokens com TTL).
- `ttl_minutes`/`ttl_days`: tempo de vida aplicável (sessão/refresh/links/OTP).
- `rate_limit_hint`: sugestão de limite (ex.: `"req/min"`, `"password_reset/day"`).
- `source_subsystem`: origem (ex.: `auth-service`).
- `correlation_id`: auditoria e rastreabilidade cruzada.
- `audit_retention_days`: retenção mínima recomendada (≥ 90 dias).

### Notas de Unidades (Detalhamento)
- Sessão: `session_ttl_minutes`, `refresh_ttl_days`, tolerância de clock `accepted_clock_skew_seconds`.
- Tokens: `access_token_ttl_seconds`, `refresh_token_ttl_days`, rotação `minutes`.
- OTP/2FA: validade `otp_ttl_minutes`; tentativas `N`; cooldown `seconds`.
- Rate limits adicionais: `password_reset_requests/day`, `profile_updates/min`.
- Auditoria: `audit_retention_days ≥ 90`; `correlation_id` obrigatório em ações sensíveis.
- Confiança: `risk_score_percent` com limiares por ação; desafio adicional se `> threshold`.

### Métricas e SLOs
- `login_attempts_total{player}` e `login_rate_limited_total{ip}`.
- `password_reset_requests_total{player}` e `password_reset_link_expirations_total`.
- `otp_failures_total{player}` e `lockouts_total{player}`.
- `auth_latency_ms_p95` (< 300 ms intra‑região) e `token_issue_failures_total`.
- `profile_updates_rate{player}` e `risk_challenge_triggers_total{player}`.

## Dependências
- [Segurança e Anti-cheat](./security.md)
- [App Next.js/React](./client-app.md)
