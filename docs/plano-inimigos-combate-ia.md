# Inimigos, Combate e IA: Orçamentos, Papéis e Comportamentos

Define metas de combate, papéis de inimigos, orçamentos de estatísticas por tier e padrões de IA para criar encontros variados e legíveis.

## Metas de Combate
- TTK por tier: T1 5–8s, T2 8–12s, T3 12–18s, T4 18–25s, T5 25–35s.
- Dano recebido por minuto (solo): manter 35–55% da vida em encontros medianos.
- Sinais claros: windups, telegrafia de controle, feedback de resistências/fragilidades.

## Dano e Resistências
- Tipos: físico (corte/perfuração/impacto), elemental (fogo/geada/veneno/arcano).
- Fragilidades comuns: gelo é fraco a fogo; veneno é fraco a purificação; físico varia por armadura.
- Orçamentos por tier (média por inimigo):
  - T1: dano base 8–12; vida 60–90; precisão 85%; resistência 0–5%.
  - T2: dano 12–18; vida 90–140; resistência 5–10%.
  - T3: dano 18–28; vida 140–220; resistência 10–15%.
  - T4: dano 28–40; vida 220–320; resistência 15–22%.
  - T5: dano 40–58; vida 320–450; resistência 22–30%.
- Status: sangramento (dano por tempo), congelamento (slow/raízes leves), corrosão (reduz armadura), medo (desorganiza), maldição (reduz dano causado).

## Papéis de Inimigos
- Frontliner: alta vida/armadura, controles curtos; ameaça em proximidade.
- Striker: alto dano burst, baixa vida; punir descuidos.
- Artillery: dano à distância/área, telegrafia longa.
- Support: cura, escudos, buffs; alvo prioritário.
- Controller: CCs, zonas, empurrões; define posicionamento.

## Padrões de IA
- Legibilidade: cada habilidade com canalização e efeitos visuais/sonoros distintos.
- Comportamentos:
  - Foco: preferir alvos com menor resistência ao tipo de dano do inimigo.
  - Distância ideal: manter-se na faixa preferida (melee/ranged).
  - Reação a status: recuar se com vida <25% e sem suporte; perseguir se vantagem numérica.
  - Sinergia: suporte prioriza buffar frontliner; artillery espera controle antes de ult.

## Elites e Chefes
- Elites: +35–50% vida; +18–25% dano; +1 mecânica única (ex.: escudos rotativos).
- Chefes: fases (2–3) com mudanças de padrões; adds gerenciáveis; checks de posicionamento.
- Recompensas: materiais raros, receitas exclusivas e chances maiores de raros.

## Escalonamento e Variantes
- Variantes por bioma: aplicar elementos ambientais (gelo na Tundra, veneno no Pântano).
- Escalonamento grupo: ajustar vida/dano em +12–18% por jogador adicional (diminuição marginal após 4).

## Tuning Operacional
- Métricas: TTK por espécie, mortes por encontro, dano recebido/cause por minuto, uso de poções, taxas de acerto.
- Alavancas: vida/dano base, resistências, cooldowns, telegrafias, número de habilidades ativas.
- Processo: microajustes semanais (±5–10%), revisões de padrões se TTK fora de bandas.