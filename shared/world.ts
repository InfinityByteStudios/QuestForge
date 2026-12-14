// Walkable world: a single tile map shared by the client renderer and the tests.
// Pure functions only (no DOM, no Express) so it stays isomorphic.

export const TILE = 32;
export const WORLD_W = 64;
export const WORLD_H = 44;

import { NPCS } from './npcs';
import { CHESTS } from './chests';

export type TileType =
  | 'grass' | 'flowers' | 'path' | 'dirt' | 'floor'
  | 'water' | 'tree' | 'rock' | 'roof' | 'wall' | 'door' | 'pillar' | 'sign'
  | 'sand' | 'bridge' | 'fence' | 'well' | 'bush' | 'mushroom' | 'statue' | 'lantern'
  | 'crate' | 'barrel' | 'campfire' | 'tallgrass' | 'cobble' | 'stump' | 'banner'
  | 'grave' | 'torch' | 'chest' | 'crop' | 'bones';

const BLOCKED: ReadonlySet<TileType> = new Set<TileType>([
  'water', 'tree', 'rock', 'roof', 'wall', 'pillar', 'sign',
  'fence', 'well', 'bush', 'statue', 'lantern', 'crate', 'barrel', 'campfire',
  'stump', 'banner', 'grave', 'torch', 'chest',
]);

/** Where the Bone King waits on his dais in the ruins. */
export const BOSS_SPAWN = { x: 58, y: 5 };

export type RegionId = 'village' | 'training_grounds' | 'forest' | 'ruins';
export type ShopId = 'village_shop' | 'dark_forest_shop' | 'ruins_shop';
export type ZoneId = RegionId | ShopId;

export interface Rect { x: number; y: number; w: number; h: number }

const inRect = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Regions partition the whole map. Region ids match the server's location ids. */
export const REGIONS: Record<RegionId, Rect> = {
  training_grounds: { x: 0, y: 0, w: 28, h: 13 },
  village: { x: 0, y: 13, w: 28, h: 31 },
  forest: { x: 28, y: 0, w: 24, h: 44 },
  ruins: { x: 52, y: 0, w: 12, h: 44 },
};

/** Shops: a building plus the plaza in front of it. Standing on the plaza means "in the shop". */
export const SHOPS: Record<ShopId, { region: RegionId; building: Rect; plaza: Rect; label: string }> = {
  village_shop: { region: 'village', building: { x: 8, y: 17, w: 4, h: 3 }, plaza: { x: 8, y: 20, w: 4, h: 3 }, label: 'SHOP' },
  dark_forest_shop: { region: 'forest', building: { x: 34, y: 8, w: 4, h: 3 }, plaza: { x: 34, y: 11, w: 4, h: 3 }, label: 'SHOP' },
  ruins_shop: { region: 'ruins', building: { x: 56, y: 12, w: 4, h: 3 }, plaza: { x: 56, y: 15, w: 4, h: 3 }, label: 'CAMP' },
};

/** Where the player appears when entering a zone from outside the map (load, respawn). */
export const ZONE_SPAWN: Record<ZoneId, { x: number; y: number }> = {
  village: { x: 13, y: 29 },
  village_shop: { x: 9, y: 21 },
  training_grounds: { x: 13, y: 8 },
  forest: { x: 30, y: 29 },
  dark_forest_shop: { x: 35, y: 12 },
  ruins: { x: 54, y: 21 },
  ruins_shop: { x: 57, y: 16 },
};

/** Fallback display data; the API's location data takes priority when available. */
export const ZONE_INFO: Record<ZoneId, { name: string; minLevel: number }> = {
  village: { name: 'Village Center', minLevel: 1 },
  village_shop: { name: 'Village Shop', minLevel: 1 },
  training_grounds: { name: 'Training Grounds', minLevel: 1 },
  forest: { name: 'Dark Forest', minLevel: 5 },
  dark_forest_shop: { name: 'Dark Forest Shop', minLevel: 5 },
  ruins: { name: 'Ancient Ruins', minLevel: 15 },
  ruins_shop: { name: 'Ruins Camp', minLevel: 15 },
};

export const SIGNS: Array<{ x: number; y: number; text: string }> = [
  { x: 11, y: 15, text: 'TRAINING' },
  { x: 25, y: 27, text: 'DARK FOREST LV5' },
  { x: 49, y: 19, text: 'RUINS LV15' },
  { x: 16, y: 31, text: 'VILLAGE' },
  { x: 37, y: 31, text: 'SHOP' },
  { x: 53, y: 19, text: 'BEWARE' },
];

export function isZoneId(id: string): id is ZoneId {
  return Object.prototype.hasOwnProperty.call(ZONE_INFO, id);
}

export function regionAt(tx: number, ty: number): RegionId | null {
  for (const id of Object.keys(REGIONS) as RegionId[]) {
    if (inRect(REGIONS[id], tx, ty)) return id;
  }
  return null;
}

/** The walkable door tile of a shop building: step on it (or press E beside it) to go inside. */
export function shopDoor(id: ShopId): { x: number; y: number } {
  const b = SHOPS[id].building;
  return { x: b.x + 1, y: b.y + b.h - 1 };
}

/** The shop whose door tile is exactly (tx, ty), if any. */
export function shopDoorAt(tx: number, ty: number): ShopId | null {
  for (const id of Object.keys(SHOPS) as ShopId[]) {
    const d = shopDoor(id);
    if (d.x === tx && d.y === ty) return id;
  }
  return null;
}

/** The zone (location) a tile belongs to: a shop plaza if on one, else its region. */
export function zoneAt(tx: number, ty: number): ZoneId | null {
  for (const id of Object.keys(SHOPS) as ShopId[]) {
    if (inRect(SHOPS[id].plaza, tx, ty) || (tx === shopDoor(id).x && ty === shopDoor(id).y)) return id;
  }
  return regionAt(tx, ty);
}

export function regionOfZone(zone: ZoneId): RegionId {
  return zone in SHOPS ? SHOPS[zone as ShopId].region : (zone as RegionId);
}

// ---------------------------------------------------------------------------
// Map generation (deterministic)
// ---------------------------------------------------------------------------

function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function build(): TileType[][] {
  const t: TileType[][] = Array.from({ length: WORLD_H }, () => Array<TileType>(WORLD_W).fill('grass'));
  const set = (x: number, y: number, v: TileType) => {
    if (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H) t[y][x] = v;
  };
  const fill = (r: Rect, v: TileType) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set(x, y, v);
  };
  const building = (r: Rect, doorX: number) => {
    fill(r, 'wall');
    fill({ x: r.x, y: r.y, w: r.w, h: 1 }, 'roof');
    set(doorX, r.y + r.h - 1, 'door');
  };

  fill(REGIONS.training_grounds, 'dirt');
  fill(REGIONS.ruins, 'floor');

  // Outer border
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (x >= WORLD_W - 2) set(x, y, 'rock');
      else if (x < 2 || y < 2 || y >= WORLD_H - 2) set(x, y, x >= 52 ? 'rock' : 'tree');
    }
  }

  // Region dividers, each with one gate
  fill({ x: 0, y: 12, w: 28, h: 2 }, 'tree');
  fill({ x: 26, y: 0, w: 2, h: WORLD_H }, 'tree');
  fill({ x: 50, y: 0, w: 2, h: WORLD_H }, 'rock');
  fill({ x: 12, y: 12, w: 4, h: 2 }, 'path'); // village <-> training
  fill({ x: 26, y: 28, w: 2, h: 4 }, 'path'); // village <-> forest
  fill({ x: 50, y: 20, w: 2, h: 4 }, 'path'); // forest <-> ruins

  // Roads
  fill({ x: 12, y: 6, w: 4, h: 6 }, 'path');
  fill({ x: 12, y: 14, w: 4, h: 28 }, 'path');
  fill({ x: 12, y: 28, w: 16, h: 4 }, 'path');
  fill({ x: 28, y: 28, w: 9, h: 4 }, 'path');
  fill({ x: 35, y: 11, w: 2, h: 20 }, 'path');
  fill({ x: 36, y: 20, w: 16, h: 4 }, 'path');
  fill({ x: 52, y: 20, w: 6, h: 4 }, 'path');
  fill({ x: 56, y: 15, w: 2, h: 6 }, 'path');

  // Shops
  for (const id of Object.keys(SHOPS) as ShopId[]) {
    fill(SHOPS[id].plaza, 'path');
    building(SHOPS[id].building, SHOPS[id].building.x + 1);
  }

  // Village houses, ponds and the river
  building({ x: 18, y: 16, w: 4, h: 3 }, 19);
  building({ x: 4, y: 33, w: 4, h: 3 }, 5);
  building({ x: 18, y: 34, w: 4, h: 3 }, 19);
  fill({ x: 3, y: 23, w: 5, h: 4 }, 'water');
  fill({ x: 40, y: 34, w: 7, h: 6 }, 'water'); // forest pond
  fill({ x: 22, y: 14, w: 2, h: 28 }, 'water'); // river through the village
  fill({ x: 22, y: 28, w: 2, h: 4 }, 'bridge');

  // Training arena: a cobbled ring in the middle of the dirt
  fill({ x: 9, y: 4, w: 10, h: 5 }, 'cobble');

  // Ruins: boss road and dais (carved before scatter so nothing blocks it)
  fill({ x: 58, y: 20, w: 4, h: 4 }, 'cobble');
  fill({ x: 60, y: 9, w: 2, h: 11 }, 'cobble');
  fill({ x: 54, y: 2, w: 8, h: 7 }, 'cobble');

  // Reserve open ground around spawn points, NPCs, chests and the boss: nothing is scattered here
  const protect = new Set<number>();
  const reserve = (cx: number, cy: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) protect.add((cy + dy) * WORLD_W + (cx + dx));
  };
  for (const id of Object.keys(ZONE_SPAWN) as ZoneId[]) reserve(ZONE_SPAWN[id].x, ZONE_SPAWN[id].y);
  for (const n of NPCS) reserve(n.x, n.y);
  for (const c of CHESTS) reserve(c.x, c.y);
  reserve(BOSS_SPAWN.x, BOSS_SPAWN.y);

  const OPEN_GROUND: ReadonlySet<TileType> = new Set<TileType>(['grass', 'flowers', 'dirt', 'floor', 'tallgrass', 'bones']);
  const NEVER_OVERWRITE: ReadonlySet<TileType> = new Set<TileType>(['water', 'wall', 'roof', 'door', 'path', 'bridge']);
  const inside = (x: number, y: number) => x >= 2 && y >= 2 && x < WORLD_W - 2 && y < WORLD_H - 2;
  /** Places decoration only on plain ground, so roads, water and buildings are never overwritten. */
  const decor = (x: number, y: number, v: TileType) => {
    if (!inside(x, y) || protect.has(y * WORLD_W + x)) return;
    if (OPEN_GROUND.has(t[y][x])) t[y][x] = v;
  };
  /** Like decor, but may also replace cobbles (used on the boss dais). */
  const place = (x: number, y: number, v: TileType) => {
    if (!inside(x, y) || protect.has(y * WORLD_W + x)) return;
    if (!NEVER_OVERWRITE.has(t[y][x])) t[y][x] = v;
  };

  // Scatter decoration, keeping a clear margin around roads and plazas
  const nearPath = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H) {
          const n = t[ny][nx];
          if (n === 'path' || n === 'bridge' || n === 'cobble') return true;
        }
      }
    }
    return false;
  };
  for (let y = 2; y < WORLD_H - 2; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const base = t[y][x];
      if (base !== 'grass' && base !== 'dirt' && base !== 'floor') continue;
      if (nearPath(x, y) || protect.has(y * WORLD_W + x)) continue;
      if (x >= 24 && x <= 25 && y >= 14 && y < WORLD_H - 2 && regionAt(x, y) === 'village') continue; // east bank walkway
      const region = regionAt(x, y);
      const r = hash(x, y) % 100;
      if (region === 'forest') {
        if (r < 18) set(x, y, 'tree');
        else if (r < 20) set(x, y, 'rock');
        else if (r < 24) set(x, y, 'bush');
        else if (r < 27) set(x, y, 'mushroom');
        else if (r < 29) set(x, y, 'stump');
        else if (r < 34) set(x, y, 'flowers');
        else if (r < 46) set(x, y, 'tallgrass');
      } else if (region === 'village') {
        if (r < 4) set(x, y, 'tree');
        else if (r < 8) set(x, y, 'bush');
        else if (r < 16) set(x, y, 'flowers');
        else if (r < 26) set(x, y, 'tallgrass');
      } else if (region === 'training_grounds') {
        if (r < 3) set(x, y, 'rock');
        else if (r < 6) set(x, y, 'tallgrass');
      } else if (region === 'ruins') {
        if (r < 6) set(x, y, 'pillar');
        else if (r < 8) set(x, y, 'rock');
        else if (r < 10) set(x, y, 'grave');
        else if (r < 11) set(x, y, 'statue');
        else if (r < 16) set(x, y, 'bones');
      }
    }
  }

  // Sandy shores around the ponds
  const shore = (r: Rect) => {
    for (let y = r.y - 1; y <= r.y + r.h; y++) {
      for (let x = r.x - 1; x <= r.x + r.w; x++) {
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
        if (t[y][x] === 'water') continue;
        const b = t[y][x];
        if (b === 'grass' || b === 'flowers' || b === 'tallgrass' || b === 'tree' || b === 'bush' || b === 'rock') t[y][x] = 'sand';
      }
    }
  };
  shore({ x: 3, y: 23, w: 5, h: 4 });
  shore({ x: 40, y: 34, w: 7, h: 6 });

  // --- Village details
  decor(18, 24, 'well');
  decor(17, 24, 'flowers'); decor(19, 24, 'flowers');
  for (let x = 17; x <= 21; x++) decor(x, 20, 'fence'); // garden fence below the elder's house
  decor(7, 18, 'barrel'); decor(7, 19, 'crate'); // by the shop
  decor(7, 20, 'lantern'); decor(7, 22, 'lantern');
  // Farm with crops, fenced on all sides except a gate at the top
  fill({ x: 5, y: 39, w: 5, h: 2 }, 'crop');
  for (let x = 4; x <= 10; x++) { if (x !== 7) decor(x, 38, 'fence'); decor(x, 41, 'fence'); }
  for (let y = 38; y <= 41; y++) { decor(4, y, 'fence'); decor(10, y, 'fence'); }
  decor(11, 37, 'barrel'); decor(3, 37, 'crate');
  decor(24, 24, 'lantern'); decor(24, 33, 'lantern'); // east bank
  for (const y of [15, 16]) decor(18 - 1, y, 'bush');

  // --- Training arena
  for (let x = 4; x <= 23; x++) { decor(x, 3, 'fence'); decor(x, 10, 'fence'); }
  for (let y = 3; y <= 10; y++) { decor(4, y, 'fence'); decor(23, y, 'fence'); }
  for (const [x, y] of [[4, 3], [23, 3], [4, 10], [23, 10]] as const) place(x, y, 'banner');
  decor(5, 5, 'barrel'); decor(6, 4, 'crate'); decor(22, 4, 'barrel'); decor(21, 4, 'crate');
  decor(11, 11, 'torch'); decor(16, 11, 'torch');

  // --- Forest details
  decor(39, 12, 'campfire');
  decor(41, 12, 'stump'); decor(39, 14, 'stump'); decor(37, 15, 'barrel');
  decor(33, 11, 'lantern'); decor(38, 11, 'lantern');
  decor(44, 8, 'statue'); decor(43, 8, 'flowers'); decor(45, 8, 'flowers'); decor(44, 9, 'flowers');
  decor(30, 27, 'bush'); decor(30, 32, 'bush'); decor(32, 33, 'mushroom'); decor(33, 33, 'mushroom');

  // --- Ruins details
  for (const [x, y] of [[54, 3], [61, 3], [54, 7], [61, 7], [59, 10]] as const) place(x, y, 'torch');
  for (const [x, y] of [[56, 2], [59, 2], [56, 8], [59, 8]] as const) place(x, y, 'statue');
  for (const [x, y] of [[56, 4], [60, 4], [56, 6], [60, 6]] as const) place(x, y, 'pillar');
  decor(54, 15, 'campfire'); decor(53, 14, 'crate'); decor(53, 16, 'barrel');
  decor(55, 26, 'grave'); decor(57, 27, 'grave'); decor(56, 29, 'statue');

  // Chests sit on reserved ground
  for (const c of CHESTS) t[c.y][c.x] = 'chest';

  for (const s of SIGNS) set(s.x, s.y, 'sign');

  return t;
}

export const TILES: TileType[][] = build();

export function tileAt(tx: number, ty: number): TileType | null {
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return null;
  return TILES[ty][tx];
}

export function isBlockedTile(tx: number, ty: number): boolean {
  const t = tileAt(tx, ty);
  return t === null || BLOCKED.has(t);
}

/** True if a square of half-size `half` (pixels) centred on (px, py) overlaps a blocked tile. */
export function collidesBox(px: number, py: number, half: number): boolean {
  const x0 = Math.floor((px - half) / TILE), x1 = Math.floor((px + half) / TILE);
  const y0 = Math.floor((py - half) / TILE), y1 = Math.floor((py + half) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (isBlockedTile(tx, ty)) return true;
    }
  }
  return false;
}

export const zoneAtPx = (px: number, py: number): ZoneId | null =>
  zoneAt(Math.floor(px / TILE), Math.floor(py / TILE));

/** Zones touched by a square of half-size `half` centred on (px, py). */
export function zonesOverlapping(px: number, py: number, half: number): Array<ZoneId | null> {
  const out: Array<ZoneId | null> = [];
  for (const ox of [-half, half]) {
    for (const oy of [-half, half]) out.push(zoneAtPx(px + ox, py + oy));
  }
  return out;
}

export function tileCenter(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

// ---------------------------------------------------------------------------
// Reachability and enemy spawn placement
// ---------------------------------------------------------------------------

let reachableCache: Set<number> | null = null;

/** Every walkable tile reachable on foot from the village spawn, keyed y * WORLD_W + x. */
export function reachableTiles(): Set<number> {
  if (reachableCache) return reachableCache;
  const seen = new Set<number>();
  const start = ZONE_SPAWN.village;
  const queue: Array<[number, number]> = [[start.x, start.y]];
  seen.add(start.y * WORLD_W + start.x);
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      const key = ny * WORLD_W + nx;
      if (seen.has(key) || isBlockedTile(nx, ny)) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  reachableCache = seen;
  return seen;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks open, reachable tiles inside a region for enemies to live on. Deterministic
 * for a given seed, avoids roads and wall-hugging tiles, and keeps picks apart.
 */
export function pickSpawnTiles(region: RegionId, count: number, seed: number): Array<{ x: number; y: number }> {
  const reach = reachableTiles();
  const home = ZONE_SPAWN[region];
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (!reach.has(y * WORLD_W + x)) continue;
      if (zoneAt(x, y) !== region) continue; // excludes shop plazas
      if (TILES[y][x] === 'path') continue;
      if (Math.max(Math.abs(x - home.x), Math.abs(y - home.y)) < 5) continue;
      let open = true;
      for (let dy = -1; dy <= 1 && open; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (isBlockedTile(x + dx, y + dy)) { open = false; break; }
      }
      if (open) candidates.push({ x, y });
    }
  }
  const rng = mulberry32(seed);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const picked: Array<{ x: number; y: number }> = [];
  for (const sep of [4, 2, 0]) {
    for (const c of candidates) {
      if (picked.length >= count) break;
      if (picked.includes(c)) continue;
      if (picked.every(p => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) >= sep)) picked.push(c);
    }
    if (picked.length >= count) break;
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Click-to-travel pathfinding
// ---------------------------------------------------------------------------

/**
 * Shortest 4-way walking route between two tiles (excluding the start tile).
 * If the target itself is blocked (a tree, an NPC's building, a chest) the route
 * ends on an open tile next to it. `allow` can veto tiles, e.g. level-gated zones.
 * Returns null when nothing reachable is found.
 */
export function findPath(
  sx: number, sy: number, tx: number, ty: number,
  allow?: (x: number, y: number) => boolean,
  maxNodes = 6000,
): Array<{ x: number; y: number }> | null {
  if (sx === tx && sy === ty) return [];
  const key = (x: number, y: number) => y * WORLD_W + x;
  const prev = new Map<number, number>([[key(sx, sy), -1]]);
  const queue: number[] = [key(sx, sy)];
  const targetBlocked = isBlockedTile(tx, ty);
  let goal = -1;
  for (let qi = 0; qi < queue.length && qi < maxNodes; qi++) {
    const k = queue[qi];
    const x = k % WORLD_W, y = Math.floor(k / WORLD_W);
    const done = targetBlocked ? Math.abs(x - tx) + Math.abs(y - ty) === 1 : x === tx && y === ty;
    if (done) { goal = k; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      const nk = key(nx, ny);
      if (prev.has(nk) || isBlockedTile(nx, ny)) continue;
      if (allow && !allow(nx, ny)) continue;
      prev.set(nk, k);
      queue.push(nk);
    }
  }
  if (goal < 0) return null;
  const out: Array<{ x: number; y: number }> = [];
  for (let k = goal; k !== key(sx, sy); k = prev.get(k)!) out.push({ x: k % WORLD_W, y: Math.floor(k / WORLD_W) });
  return out.reverse();
}
