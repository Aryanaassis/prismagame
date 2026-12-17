-- 052 — Ritos da cidade e da guerra, e leilão de terra (specs 066 e 067; Manifesto IV 1.4, 4.1, 4.2 e 4.3; DEC-149, DEC-150).

-- Santuário é poder de Prefeito eleito: cidade que já passou por uma eleição conta como eleita.
ALTER TABLE cities ADD COLUMN mayor_elected BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE cities SET mayor_elected = TRUE WHERE election_cycle > 1 AND mayor_id IS NOT NULL;
-- "Porto Alvo" e "porto alvo" são a mesma cidade, como na memória.
CREATE UNIQUE INDEX cities_name_ci ON cities (lower(name));

-- O hexágono da torre derrubada é disputado até o fim da guerra; depois, é do vencedor por um prazo.
CREATE TABLE war_spoils (
    q_coord  INTEGER NOT NULL,
    r_coord  INTEGER NOT NULL,
    war_id   UUID NOT NULL REFERENCES clan_wars(id) ON DELETE CASCADE,
    clan_id  UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    taken_at BIGINT NOT NULL,
    PRIMARY KEY (q_coord, r_coord)
);

-- Um leilão por hexágono; o maior lance já saiu do bolso de quem o deu.
CREATE TABLE land_auctions (
    q_coord   INTEGER NOT NULL,
    r_coord   INTEGER NOT NULL,
    bidder_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    amount    BIGINT NOT NULL CHECK (amount > 0),
    ends_at   BIGINT NOT NULL,
    PRIMARY KEY (q_coord, r_coord)
);
CREATE INDEX land_auctions_due ON land_auctions (ends_at);
CREATE INDEX land_auctions_bidder ON land_auctions (bidder_id);

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (
        reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE', 'P2P_TRADE', 'LAND_BID', 'LAND_REFUND')
    );

-- Atos de registro obrigatório (Manifesto V 1.2): posse de terra, derrota em PvP e venda no mercado.
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'CLAN_TREASURY', 'CLAN_DIPLOMACY', 'DEV_GRANT',
        'TILE_OWNER', 'PVP_DEFEAT', 'MARKET_TRADE'));
