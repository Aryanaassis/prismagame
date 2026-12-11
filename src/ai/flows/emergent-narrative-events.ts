'use server';

/**
 * Protótipo legado de eventos narrativos emergentes (sem dependência do Genkit).
 */

import { z } from 'zod';

const GenerateEventInputSchema = z.object({
  currentGameState: z.string(),
  recentEvents: z.string(),
  serverTime: z.string(),
});
export type GenerateEventInput = z.infer<typeof GenerateEventInputSchema>;

const GenerateEventOutputSchema = z.object({
  eventName: z.string(),
  eventDescription: z.string(),
  affectedRegions: z.string(),
  ruleChanges: z.string(),
  biomeChanges: z.string(),
});
export type GenerateEventOutput = z.infer<typeof GenerateEventOutputSchema>;

export async function generateEvent(input: GenerateEventInput): Promise<GenerateEventOutput> {
  const parsed = GenerateEventInputSchema.parse(input);
  return GenerateEventOutputSchema.parse({
    eventName: 'Ventos de Mudança',
    eventDescription: `O mundo segue em equilíbrio tranquilo (${parsed.serverTime}).`,
    affectedRegions: 'Terras Fronteiriças',
    ruleChanges: 'Nenhuma alteração de regra ativa.',
    biomeChanges: 'Nenhuma alteração de bioma ativa.',
  });
}
