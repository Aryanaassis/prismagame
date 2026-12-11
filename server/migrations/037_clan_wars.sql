-- 037 — Guerra de Clãs, Torres de Controle e Trégua (spec 031; Manifesto IV 4.3; DEC-94).
CREATE TABLE clan_wars (
    id               UUID PRIMARY KEY,
    attacker_clan_id UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    defender_clan_id UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    declared_at      BIGINT NOT NULL,
    starts_at        BIGINT NOT NULL,
    ends_at          BIGINT NOT NULL,
    score_attacker   INTEGER NOT NULL DEFAULT 0 CHECK (score_attacker >= 0),
    score_defender   INTEGER NOT NULL DEFAULT 0 CHECK (score_defender >= 0),
    status           VARCHAR(12) NOT NULL CHECK (status IN ('WARMUP', 'ACTIVE', 'ENDED')),
    winner_clan_id   UUID REFERENCES clans(id) ON DELETE SET NULL,
    truce_until      BIGINT NOT NULL DEFAULT 0 CHECK (truce_until >= 0),
    CHECK (attacker_clan_id <> defender_clan_id)
);
CREATE INDEX clan_wars_attacker ON clan_wars (attacker_clan_id, status);
CREATE INDEX clan_wars_defender ON clan_wars (defender_clan_id, status);

CREATE TABLE control_towers (
    q_coord    INTEGER NOT NULL,
    r_coord    INTEGER NOT NULL,
    clan_id    UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    health     INTEGER NOT NULL CHECK (health > 0),
    max_health INTEGER NOT NULL CHECK (max_health > 0),
    value      INTEGER NOT NULL CHECK (value > 0),
    built_at   BIGINT NOT NULL,
    PRIMARY KEY (q_coord, r_coord)
);
CREATE INDEX control_towers_clan ON control_towers (clan_id);

ALTER TABLE clan_treasury_ledger DROP CONSTRAINT clan_treasury_ledger_kind_check;
ALTER TABLE clan_treasury_ledger
    ADD CONSTRAINT clan_treasury_ledger_kind_check CHECK (kind IN ('DEPOSIT', 'WITHDRAW', 'UPKEEP', 'WAR'));
