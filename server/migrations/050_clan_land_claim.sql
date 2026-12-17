-- A terra do clã sai da tesouraria, com extrato próprio (DEC-134), como a Torre de Controle e o imposto do clã.
ALTER TABLE clan_treasury_ledger DROP CONSTRAINT clan_treasury_ledger_kind_check;
ALTER TABLE clan_treasury_ledger
    ADD CONSTRAINT clan_treasury_ledger_kind_check CHECK (kind IN ('DEPOSIT', 'WITHDRAW', 'UPKEEP', 'WAR', 'LAND_TAX', 'LAND_CLAIM'));
