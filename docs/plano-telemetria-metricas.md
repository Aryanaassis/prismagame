# Telemetria e Métricas: Instrumentação, Dashboards e Tuning

Estabelece o plano de observabilidade do balanceamento com eventos, KPIs e rotinas de análise.

## Instrumentação
- Eventos principais: combate (hit, dano, status, morte), loot (drops), crafting (start/end, insumos, resultado), economia (ouro in/out), missões (start/end), spawns, viagens.
- Contexto: tier/bioma, build (atributos/itens), tamanho de grupo, tempo do dia, buffs/debuffs.
- Amostragem: 100% para combate/crafting; 50–70% para eventos de baixa criticidade.

## KPIs por Sistema
- Combate: TTK por espécie, dano recebido/cause por minuto, uso de poções, mortes/hora.
- Economia: ouro/hora por atividade, preço médio por tier, volume de trades, custos.
- Crafting: taxa de crafts úteis, tempo por craft, taxa de rerolls, consumo de combustível.
- Biomas: densidade real, respawn efetivo, tempo em combate/exploração, drops/hora.
- Quests: taxa de conclusão, tempo por missão, recompensas por hora, reputação média.

## Dashboards
- Painéis por tema com bandas alvo e alertas quando KPIs saem do intervalo.
- Drill-down por bioma/tier e por tipo de build.

## AB Tests e Tunings
- Rodar testes com ±5–10% em alavancas (dano, vida, respawn, preços) por região/servidor.
- Duração curta (3–7 dias); avaliar métricas e decidir manutenção/rollback.

## Qualidade de Dados
- Validação de integridade (eventos esperados/recebidos); logs de erro/queda.
- Retenção e custo: manter agregados; amostrar detalhes; exportar para relatórios semanais.

## Processo
- Coleta contínua; revisão semanal; decisões registradas; comunicação de mudanças e efeitos.