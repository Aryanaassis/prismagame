-- 032 — Diplomacia entre clãs (spec 022 I5; DEC-83): Aliança e Pacto com aceite, Hostil unilateral.
-- Par ordenado (clan_a < clan_b): garante no máximo uma relação ativa ou pendente entre dois clãs.
CREATE TABLE clan_relations (
    clan_a      UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    clan_b      UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    kind        VARCHAR(10) NOT NULL CHECK (kind IN ('ALLY', 'NAP', 'HOSTILE')),
    status      VARCHAR(10) NOT NULL CHECK (status IN ('PENDING', 'ACTIVE')),
    proposed_by UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    updated_at  TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (clan_a, clan_b),
    CHECK (clan_a < clan_b)
);
CREATE INDEX clan_relations_b ON clan_relations (clan_b);

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'DEV_GRANT', 'CLAN_TREASURY', 'CLAN_DIPLOMACY'));
