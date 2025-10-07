# **App Name**: Prismma Eternal

## Core Features:

- Dynamic Hexgrid World Generation: Procedurally generate a persistent world map based on a server-defined seed, saving modified hex data to Firestore. Generates only the visible tiles around a player to conserve resources.
- Asynchronous Event Processing: Utilize Firebase Cloud Functions to process player actions (events) via an event queue, ensuring secure and centralized game logic.
- Real-time Data Subscriptions: Implement dynamic data subscriptions to Firestore, delivering only the relevant data updates (player's immediate surroundings, clan info) to minimize client-side processing.
- Player Action Prediction and Reconciliation: Predict player actions on the client-side for instant feedback, then reconcile with the server's authoritative state upon confirmation from Firestore to mask latency.
- Emergent Narrative Engine: Use a scheduled Cloud Function to simulate world events, creating narrative opportunities for players, changing gameplay rules or biomes dynamically to trigger unique player interactions. This uses AI as a tool.
- Player-Driven Economy and Territories: Enable players to establish shops (buildings), form clans, and vie for control of map territories, with ownership data reflected on the map.
- In-Game Assistant: Provide the user with tips on where to move and explore, and the LLM will make use of the server time and world state as tools for determining interesting content or nearby players

## Style Guidelines:

- Primary color: Dusty teal (#6F8FAF), providing a subdued base evoking old scrolls and maps.
- Background color: Very light desaturated teal (#F0F2F5), to keep the attention on the more colorful map and game sprites.
- Accent color: Muted golden yellow (#BFA35F), analogous to the primary color for call to actions like ATTACK, EXPLORE, and QUEST.
- Body and headline font: 'Literata' (serif) for readability and a classic RPG feel. Suitable for both headlines and longer text, ensuring comfortable reading in panels like the action log and item descriptions.
- Pixel art style icons for UI elements and in-game sprites, maintaining a consistent retro aesthetic as shown in the example.
- Panel-based layout with distinct sections for player profile, stats, navigation, actions, equipment, inventory, and chat, mirroring the provided single-screen reference design.
- Subtle animations for player actions (e.g., resource collection, combat feedback) to enhance engagement and provide clear visual cues.