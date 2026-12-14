import type { ZoneId } from '@shared/world';

/**
 * Live, non-React game state shared between the canvas loop, the HUD, the full map
 * and the tutorial. The canvas loop writes it every frame; React reads it on a timer.
 */
export interface RuntimeEnemy { uid: string; id: string; name: string; x: number; y: number; boss: boolean }

export const runtime = {
  ready: false,
  px: 0,
  py: 0,
  moving: false,
  /** Camera rectangle in world pixels (what the player can see). */
  cam: { x: 0, y: 0, w: 640, h: 448 },
  zone: 'village' as ZoneId,
  enemies: [] as RuntimeEnemy[],
  /** World pixel position the quest tracker points at, if any. */
  waypoint: null as { x: number; y: number; label: string } | null,
  /** NPC (id) the player is standing close enough to talk to. */
  nearNpc: null as string | null,
  /** Chest (id) the player is standing next to. */
  nearChest: null as string | null,
  /** Shop (id) whose door the player is standing at. */
  nearDoor: null as string | null,
  openedChests: new Set<string>(),
  /** Counters the tutorial listens to. */
  stats: { steps: 0, clicksToTravel: 0, talked: 0, fights: 0 },
  /** Set by the HUD to ask the canvas loop to do something. */
  request: { interact: false, potion: false },
};

export function resetRuntime() {
  runtime.ready = false;
  runtime.enemies = [];
  runtime.waypoint = null;
  runtime.nearNpc = null;
  runtime.nearChest = null;
  runtime.nearDoor = null;
  runtime.openedChests = new Set();
  runtime.stats = { steps: 0, clicksToTravel: 0, talked: 0, fights: 0 };
}
