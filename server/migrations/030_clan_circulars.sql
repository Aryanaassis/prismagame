-- 030 — Circulares do clã (spec 022 I3; DEC-83): mensagens enviadas a todos os membros, guardadas as 50 últimas por clã.
CREATE TABLE clan_circulars (
    id          BIGSERIAL PRIMARY KEY,
    clan_id     UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    author_id   UUID REFERENCES characters(id) ON DELETE SET NULL,
    author_name VARCHAR(50) NOT NULL,
    body        VARCHAR(1000) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX clan_circulars_clan ON clan_circulars (clan_id, id DESC);
