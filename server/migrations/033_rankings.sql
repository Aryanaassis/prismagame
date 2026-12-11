-- 033 — Pontos e ranking de personagens e clãs (spec 022 I6; FR-004; SC-004).
-- Recalculados periodicamente por um processo do servidor (a cada 10 min), nunca a cada leitura.
ALTER TABLE characters ADD COLUMN buildings_count INT NOT NULL DEFAULT 0 CHECK (buildings_count >= 0);

CREATE TABLE character_rankings (
    character_id UUID PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
    char_name    VARCHAR(50) NOT NULL,
    clan_tag     VARCHAR(5),
    points       INT NOT NULL DEFAULT 0,
    rank         INT NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX character_rankings_rank ON character_rankings (rank);

CREATE TABLE clan_rankings (
    clan_id      UUID PRIMARY KEY REFERENCES clans(id) ON DELETE CASCADE,
    clan_name    VARCHAR(50) NOT NULL,
    tag          VARCHAR(5) NOT NULL,
    member_count INT NOT NULL DEFAULT 0,
    points       INT NOT NULL DEFAULT 0,
    rank         INT NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX clan_rankings_rank ON clan_rankings (rank);
