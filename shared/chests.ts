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
  { id: 'village_east_bank', x: 25, y: 17, region: 'village', reward: { gold: 40, items: [{ id: 'health_potion', quantity: 1 }] } },
  { id: 'village_far_bank', x: 24, y: 36, region: 'village', reward: { gold: 120 } },
  { id: 'training_corner', x: 3, y: 5, region: 'training_grounds', reward: { gold: 25, items: [{ id: 'herb', quantity: 2 }] } },
  { id: 'forest_north', x: 47, y: 5, region: 'forest', reward: { gold: 90, items: [{ id: 'herb', quantity: 3 }] } },
  { id: 'forest_southwest', x: 31, y: 38, region: 'forest', reward: { gold: 60, items: [{ id: 'health_potion', quantity: 2 }] } },
  { id: 'forest_east', x: 48, y: 27, region: 'forest', reward: { gold: 220 } },
  { id: 'ruins_north', x: 53, y: 4, region: 'ruins', reward: { gold: 250, items: [{ id: 'elixir', quantity: 1 }] } },
  { id: 'ruins_south', x: 60, y: 40, region: 'ruins', reward: { gold: 420 } },
  { id: 'ruins_west', x: 53, y: 38, region: 'ruins', reward: { gold: 180, items: [{ id: 'magic_scroll', quantity: 1 }] } },
];

export const chestById = (id: string): Chest | undefined => CHESTS.find(c => c.id === id);
