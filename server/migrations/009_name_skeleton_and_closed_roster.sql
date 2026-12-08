-- 009 — Rito tático RT04.
-- S-16: esqueleto visual do nome (domain/identity.ts characterNameSkeleton: letras cirílicas e gregas confundíveis
--       trocadas pela latina, depois a dobra de caixa), único no mundo ao lado da chave. Calculado pelo servidor.
--       Linhas anteriores recebem a própria chave; se colidirem, a migração falha e exige decisão manual.
-- S-20: rol de personagens fechado pela eliminação da conta: depois de apagar os personagens, nenhuma criação
--       em curso grava personagem órfão.

ALTER TABLE characters ADD COLUMN char_name_skeleton TEXT;
UPDATE characters SET char_name_skeleton = char_name_key;
ALTER TABLE characters ALTER COLUMN char_name_skeleton SET NOT NULL;
CREATE UNIQUE INDEX characters_name_skeleton ON characters (char_name_skeleton);

ALTER TABLE players ADD COLUMN characters_closed BOOLEAN NOT NULL DEFAULT FALSE;
