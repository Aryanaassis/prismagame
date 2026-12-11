'use server';

/**
 * Protótipo legado de assistente de exploração (sem dependência do Genkit).
 */

import { z } from 'zod';

const ExplorationTipInputSchema = z.object({
  currentTime: z.string(),
  playerLocation: z.string(),
  nearbyPlayers: z.array(z.string()),
  worldEvents: z.array(z.string()),
});
export type ExplorationTipInput = z.infer<typeof ExplorationTipInputSchema>;

const ExplorationTipOutputSchema = z.object({
  suggestedLocation: z.string(),
  reason: z.string(),
});
export type ExplorationTipOutput = z.infer<typeof ExplorationTipOutputSchema>;

export async function getExplorationTip(
  input: ExplorationTipInput
): Promise<ExplorationTipOutput> {
  const parsed = ExplorationTipInputSchema.parse(input);
  return ExplorationTipOutputSchema.parse({
    suggestedLocation: 'Arredores de ' + parsed.playerLocation,
    reason: 'Explore os hexágonos vizinhos em busca de recursos e rotas seguras.',
  });
}
