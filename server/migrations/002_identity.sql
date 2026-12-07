-- 002 — Sessões e papéis (spec 001 FR-001, FR-013; OWASP ASVS V3).
-- Papel explícito por conta (menor privilégio). Sessões guardam só o SHA-256 do token opaco.

ALTER TABLE players
    ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin'));

ALTER TABLE players
    ADD CONSTRAINT players_status_check CHECK (status IN ('active', 'banned', 'pending_verification'));

CREATE TABLE sessions (
    id          UUID PRIMARY KEY,
    player_id   UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    token_hash  CHAR(64) UNIQUE NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    CHECK (expires_at > created_at)
);
CREATE INDEX sessions_player ON sessions (player_id);
