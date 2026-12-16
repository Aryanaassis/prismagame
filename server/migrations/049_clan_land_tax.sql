-- Relógio do mundo (spec 058; DEC-127): o hexágono do clã paga o imposto semanal pela tesouraria, com extrato próprio.
ALTER TABLE clan_treasury_ledger DROP CONSTRAINT clan_treasury_ledger_kind_check;
ALTER TABLE clan_treasury_ledger
    ADD CONSTRAINT clan_treasury_ledger_kind_check CHECK (kind IN ('DEPOSIT', 'WITHDRAW', 'UPKEEP', 'WAR', 'LAND_TAX'));
