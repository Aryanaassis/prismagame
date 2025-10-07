// In-game exploration assistant
'use server';

/**
 * @fileOverview An in-game exploration assistant that suggests where to move and explore.
 *
 * - getExplorationTip - A function that provides tips on where to move and explore in the game world.
 * - ExplorationTipInput - The input type for the getExplorationTip function.
 * - ExplorationTipOutput - The return type for the getExplorationTip function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ExplorationTipInputSchema = z.object({
  currentTime: z
    .string()
    .describe(
      'The current server time in ISO format, e.g., 2024-01-01T12:00:00Z.'
    ),
  playerLocation: z
    .string()
    .describe('The player current location.'),
  nearbyPlayers: z
    .array(z.string())
    .describe('A list of nearby player names, if any.'),
  worldEvents: z
    .array(z.string())
    .describe('A list of current world events, if any.'),
});
export type ExplorationTipInput = z.infer<typeof ExplorationTipInputSchema>;

const ExplorationTipOutputSchema = z.object({
  suggestedLocation: z
    .string()
    .describe('The suggested location to explore.'),
  reason: z.string().describe('The reason for suggesting the location.'),
});
export type ExplorationTipOutput = z.infer<typeof ExplorationTipOutputSchema>;

export async function getExplorationTip(
  input: ExplorationTipInput
): Promise<ExplorationTipOutput> {
  return explorationTipFlow(input);
}

const explorationTipPrompt = ai.definePrompt({
  name: 'explorationTipPrompt',
  input: {schema: ExplorationTipInputSchema},
  output: {schema: ExplorationTipOutputSchema},
  prompt: `You are an in-game assistant providing exploration tips to players in a 2D MMORPG.
  Based on the current server time, the player's location, nearby players, and world events, suggest a location to explore and provide a reason.

Current Server Time: {{{currentTime}}}
Player Location: {{{playerLocation}}}
Nearby Players: {{#if nearbyPlayers}}{{#each nearbyPlayers}}- {{{this}}}
{{/each}}{{else}}No nearby players{{/if}}
World Events: {{#if worldEvents}}{{#each worldEvents}}- {{{this}}}
{{/each}}{{else}}No current world events{{/if}}

Suggest a location to explore and provide a reason for the suggestion.
`,
});

const explorationTipFlow = ai.defineFlow(
  {
    name: 'explorationTipFlow',
    inputSchema: ExplorationTipInputSchema,
    outputSchema: ExplorationTipOutputSchema,
  },
  async input => {
    const {output} = await explorationTipPrompt(input);
    return output!;
  }
);
