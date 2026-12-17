-- 059 — Contratos do Relicário (spec 077; DEC-162): a moeda paga pela entrega nasce com motivo próprio no livro-razão.
ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (
        reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE', 'P2P_TRADE', 'LAND_BID', 'LAND_REFUND', 'CONTRACT')
    );
