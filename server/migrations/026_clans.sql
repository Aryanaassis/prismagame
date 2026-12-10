-- 026 — Clãs básicos (spec 021 FR-002; Manifesto II 1.6): um clã por personagem, três ranks, convites pendentes.
-- O nome é único pela chave e pelo esqueleto (as regras do nome de personagem); a tag, em maiúsculas.
CREATE TABLE clans (
    id            UUID PRIMARY KEY,
    clan_name     VARCHAR(50) NOT NULL,
    name_key      VARCHAR(200) NOT NULL,
    name_skeleton VARCHAR(200) NOT NULL,
    tag           VARCHAR(5) NOT NULL CHECK (tag ~ '^[A-Z0-9]{2,5}$'),
    founder_id    UUID NOT NULL,
    description   VARCHAR(500) NOT NULL DEFAULT '',
    motd          VARCHAR(500) NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL,
    CONSTRAINT clans_name_key_unique UNIQUE (name_key),
    CONSTRAINT clans_name_skeleton_unique UNIQUE (name_skeleton),
    CONSTRAINT clans_tag_unique UNIQUE (tag)
);

CREATE TABLE clan_members (
    character_id UUID PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
    clan_id      UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    clan_rank    VARCHAR(10) NOT NULL CHECK (clan_rank IN ('LEADER', 'OFFICER', 'MEMBER')),
    joined_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX clan_members_clan ON clan_members (clan_id);
-- um Líder só por clã
CREATE UNIQUE INDEX clan_members_one_leader ON clan_members (clan_id) WHERE clan_rank = 'LEADER';

CREATE TABLE clan_invites (
    clan_id      UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    invited_by   UUID NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (clan_id, character_id)
);
CREATE INDEX clan_invites_character ON clan_invites (character_id);

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger ADD CONSTRAINT coin_ledger_reason_check CHECK (reason IN ('SELL', 'BUY', 'FEE', 'CLAN'));

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE'));
