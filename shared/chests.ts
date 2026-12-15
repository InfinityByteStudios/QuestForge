// Hidden treasure. Positions are tile coordinates; opened chests are saved per character.
import type { RegionId } from './world';

export interface Chest {
  id: string;
  x: number;
  y: number;
  region: RegionId;
  reward: { gold: number; items?: Array<{ id: string; quantity: number }> };
}

export const CHESTS: Chest[] = [
  // Village
  { id: 'village_east_bank', x: 42, y: 27, region: 'village', reward: { gold: 40, items: [{ id: 'health_potion', quantity: 1 }] } },
  { id: 'village_far_bank', x: 42, y: 70, region: 'village', reward: { gold: 120 } },
  { id: 'village_graveyard', x: 11, y: 40, region: 'village', reward: { gold: 70, items: [{ id: 'herb', quantity: 2 }] } },
  // Training grounds
  { id: 'training_corner', x: 4, y: 5, region: 'training_grounds', reward: { gold: 25, items: [{ id: 'herb', quantity: 2 }] } },
  { id: 'training_camp', x: 42, y: 9, region: 'training_grounds', reward: { gold: 45, items: [{ id: 'health_potion', quantity: 1 }] } },
  // Dark Forest
  { id: 'forest_north', x: 82, y: 17, region: 'forest', reward: { gold: 90, items: [{ id: 'herb', quantity: 3 }] } },
  { id: 'forest_southwest', x: 52, y: 74, region: 'forest', reward: { gold: 60, items: [{ id: 'health_potion', quantity: 2 }] } },
  { id: 'forest_east', x: 79, y: 46, region: 'forest', reward: { gold: 220 } },
  { id: 'forest_island', x: 75, y: 64, region: 'forest', reward: { gold: 160, items: [{ id: 'elixir', quantity: 1 }] } },
  // Ancient Ruins
  { id: 'ruins_north', x: 95, y: 3, region: 'ruins', reward: { gold: 250, items: [{ id: 'elixir', quantity: 1 }] } },
  { id: 'ruins_south', x: 114, y: 74, region: 'ruins', reward: { gold: 420 } },
  { id: 'ruins_west', x: 94, y: 50, region: 'ruins', reward: { gold: 180, items: [{ id: 'magic_scroll', quantity: 1 }] } },
  { id: 'ruins_garden', x: 114, y: 19, region: 'ruins', reward: { gold: 200, items: [{ id: 'health_potion', quantity: 2 }] } },
  { id: 'ruins_throne_east', x: 115, y: 3, region: 'ruins', reward: { gold: 300, items: [{ id: 'magic_scroll', quantity: 1 }] } },
];

export const chestById = (id: string): Chest | undefined => CHESTS.find(c => c.id === id);
