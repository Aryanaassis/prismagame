-- 039 — Mercado entre Jogadores local por cidade (spec 033; Manifesto IV 3.2; DEC-84, DEC-89, DEC-96).
CREATE TABLE market_orders (
    id             UUID PRIMARY KEY,
    city_id        UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    seller_id      UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    item_id        VARCHAR(50) NOT NULL,
    quality        VARCHAR(20) NOT NULL,
    quantity       INTEGER NOT NULL CHECK (quantity > 0),
    remaining      INTEGER NOT NULL CHECK (remaining >= 0),
    unit_price     INTEGER NOT NULL CHECK (unit_price > 0),
    status         VARCHAR(12) NOT NULL CHECK (status IN ('OPEN', 'FILLED', 'CANCELLED')),
    created_at     BIGINT NOT NULL
);

-- Índice parcial enxuto (DEC-80): só indexa ordens abertas por cidade.
CREATE INDEX market_orders_city_open ON market_orders (city_id, item_id, unit_price) WHERE status = 'OPEN';

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (
        reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE', 'P2P_TRADE')
    );
