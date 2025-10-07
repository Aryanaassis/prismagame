
'use server';

import { getExplorationTip, ExplorationTipInput, ExplorationTipOutput } from '@/ai/flows/in-game-exploration-assistant';
import { generateEvent, GenerateEventInput, GenerateEventOutput } from '@/ai/flows/emergent-narrative-events';

type ServerResponse<T> = { success: true; data: T } | { success: false; error: string };

export async function fetchExplorationTip(input: ExplorationTipInput): Promise<ServerResponse<ExplorationTipOutput>> {
  try {
    // In a real app, you would dynamically get the player and world state.
    const tip = await getExplorationTip(input);
    return { success: true, data: tip };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error('Error fetching exploration tip:', errorMessage);
    return { success: false, error: 'Failed to get an exploration tip. The realm is silent.' };
  }
}

export async function triggerWorldEvent(input: GenerateEventInput): Promise<ServerResponse<GenerateEventOutput>> {
  try {
    // In a real app, you would dynamically get the game state.
    const event = await generateEvent(input);
    return { success: true, data: event };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error('Error generating world event:', errorMessage);
    return { success: false, error: 'Failed to conjure a world event. The threads of fate are tangled.' };
  }
}
