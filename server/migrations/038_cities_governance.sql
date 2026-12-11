-- 038 — Cidades, Prefeito, Eleições Mensais e Impostos (spec 032; Manifesto IV 1.4, 3.2 e 4.2; DEC-95).
CREATE TABLE cities (
    id                UUID PRIMARY KEY,
    name              VARCHAR(40) NOT NULL UNIQUE,
    center_q          INTEGER NOT NULL,
    center_r          INTEGER NOT NULL,
    radius            INTEGER NOT NULL DEFAULT 10 CHECK (radius > 0),
    mayor_id          UUID REFERENCES characters(id) ON DELETE SET NULL,
    land_tax_pct      INTEGER NOT NULL DEFAULT 0 CHECK (land_tax_pct BETWEEN 0 AND 25),
    market_tax_pct    INTEGER NOT NULL DEFAULT 5 CHECK (market_tax_pct BETWEEN 0 AND 25),
    sanctuary         BOOLEAN NOT NULL DEFAULT FALSE,
    election_cycle    INTEGER NOT NULL DEFAULT 1 CHECK (election_cycle >= 1),
    election_ends_at  BIGINT NOT NULL,
    founded_at        BIGINT NOT NULL
);

CREATE TABLE city_candidates (
    city_id        UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    election_cycle INTEGER NOT NULL,
    character_id   UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    registered_at  BIGINT NOT NULL,
    PRIMARY KEY (city_id, election_cycle, character_id)
);

-- Manifesto IV 4.2: 1 voto por conta de Player (player_id), impedindo manipulação com múltiplos personagens.
CREATE TABLE city_votes (
    city_id        UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    election_cycle INTEGER NOT NULL,
    player_id      UUID NOT NULL,
    candidate_id   UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    voted_at       BIGINT NOT NULL,
    PRIMARY KEY (city_id, election_cycle, player_id)
);

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (
        reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE')
    );
