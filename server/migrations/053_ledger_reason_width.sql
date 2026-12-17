-- 053 — O motivo do lançamento cabia em 10 letras, e LAND_REFUND (spec 067) tem 11: cobrir um lance falhava.
ALTER TABLE coin_ledger ALTER COLUMN reason TYPE VARCHAR(20);
