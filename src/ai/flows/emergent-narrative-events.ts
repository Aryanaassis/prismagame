'use server';

/**
 * @fileOverview Generates regional and global events that dynamically modify game rules or biomes, creating emergent narratives and unique player interactions.
 *
 * - generateEvent - A function to generate a world event.
 * - GenerateEventInput - The input type for the generateEvent function.
 * - GenerateEventOutput - The return type for the generateEvent function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateEventInputSchema = z.object({
  currentGameState: z.string().describe('A summary of the current state of the game world, including player activities, resource levels, and political dynamics.'),
  recentEvents: z.string().describe('A summary of recent events that have occurred in the game world.'),
  serverTime: z.string().describe('The current server time.'),
});
export type GenerateEventInput = z.infer<typeof GenerateEventInputSchema>;

const GenerateEventOutputSchema = z.object({
  eventName: z.string().describe('The name of the event.'),
  eventDescription: z.string().describe('A detailed description of the event, including its impact on the game world and potential player interactions.'),
  affectedRegions: z.string().describe('The regions or areas of the game world that are affected by the event.'),
  ruleChanges: z.string().describe('Any changes to game rules or mechanics as a result of the event.'),
  biomeChanges: z.string().describe('Any changes to the biomes or environments in the affected regions.'),
});
export type GenerateEventOutput = z.infer<typeof GenerateEventOutputSchema>;

export async function generateEvent(input: GenerateEventInput): Promise<GenerateEventOutput> {
  return generateEventFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateEventPrompt',
  input: {schema: GenerateEventInputSchema},
  output: {schema: GenerateEventOutputSchema},
  prompt: `You are a game master AI responsible for creating dynamic and engaging events in a 2D MMORPG sandbox.

  Your goal is to generate events that:
  - Create emergent narratives based on the current game state.
  - Modify game rules or biomes to create unique player interactions.
  - Make the game world feel alive and unpredictable.

  Consider the following information when generating the event:
  Current Game State: {{{currentGameState}}}
  Recent Events: {{{recentEvents}}}
  Server Time: {{{serverTime}}}

  Generate an event that is appropriate for the current game state and will create interesting opportunities for players.

  Ensure the output is valid according to the GenerateEventOutputSchema Zod schema, which contains descriptions of the output fields for correct formatting. Here is the schema description:
  ${JSON.stringify(GenerateEventOutputSchema.describe)}
`,
});

const generateEventFlow = ai.defineFlow(
  {
    name: 'generateEventFlow',
    inputSchema: GenerateEventInputSchema,
    outputSchema: GenerateEventOutputSchema,
  },
  async input => {
    const {output} = await prompt(input, {temperature: 0.7});
    return output!;
  }
);
