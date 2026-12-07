-- 005 — Cadeia de hash SHA-256 na trilha de auditoria (WORM à prova de adulteração; DEC-15).
-- NOT NULL sem default de propósito: se já houver registros sem hash, a migração FALHA (fail-fast),
-- em vez de criar uma cadeia com elos falsos. (Nenhum ambiente tinha registros até aqui.)

ALTER TABLE admin_audit ADD COLUMN previous_hash CHAR(64) NOT NULL;
ALTER TABLE admin_audit ADD COLUMN entry_hash CHAR(64) NOT NULL UNIQUE;
