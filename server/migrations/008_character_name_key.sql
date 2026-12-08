-- 008 — Unicidade do nome de personagem por chave normalizada (rito tático RT03, achado S-12).
-- Antes: UNIQUE em char_name por igualdade exata ("Nome" e "NOME" eram nomes distintos). A chave é calculada pelo
-- servidor (domain/identity.ts characterNameKey: NFKC + caixa dobrada), não pelo banco, para que todos os
-- adaptadores decidam igual. Linhas anteriores recebem lower(char_name); se duas colidirem, a migração falha e
-- exige decisão manual (nada é renomeado em silêncio).

ALTER TABLE characters ADD COLUMN char_name_key TEXT;
UPDATE characters SET char_name_key = lower(char_name);
ALTER TABLE characters ALTER COLUMN char_name_key SET NOT NULL;
CREATE UNIQUE INDEX characters_name_key ON characters (char_name_key);
