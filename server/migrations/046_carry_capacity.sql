-- Spec 055 (Carga coerente; DEC-124): a capacidade é a base do personagem mais o bônus do transporte que ele carrega
-- (spec 027). O CHECK com a base contradizia essa regra (a compra de 100 kg com a carroça quebrava aqui);
-- a aplicação confere a capacidade efetiva em toda entrada de itens. O peso continua nunca negativo.
ALTER TABLE characters DROP CONSTRAINT IF EXISTS characters_check;
