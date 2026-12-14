// Walkable world: a single tile map shared by the client renderer and the tests.
// Pure functions only (no DOM, no Express) so it stays isomorphic.

export const TILE = 32;
export const WORLD_W = 64;
export const WORLD_H = 44;

export type TileType =
  | 'grass' | 'flowers' | 'path' | 'dirt' | 'floor'
  | 'water' | 'tree' | 'rock' | 'roof' | 'wall' | 'door' | 'pillar' | 'sign';

const BLOCKED: ReadonlySet<TileType> = new Set<TileType>([
  'water', 'tree', 'rock', 'roof', 'wall', 'door', 'pillar', 'sign',
]);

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

/** The zone (location) a tile belongs to: a shop plaza if on one, else its region. */
export function zoneAt(tx: number, ty: number): ZoneId | null {
  for (const id of Object.keys(SHOPS) as ShopId[]) {
    if (inRect(SHOPS[id].plaza, tx, ty)) return id;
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

  // Village houses and pond
  building({ x: 18, y: 16, w: 4, h: 3 }, 19);
  building({ x: 4, y: 33, w: 4, h: 3 }, 5);
  building({ x: 18, y: 34, w: 4, h: 3 }, 19);
  fill({ x: 3, y: 23, w: 5, h: 4 }, 'water');
  fill({ x: 40, y: 34, w: 7, h: 6 }, 'water'); // forest pond

  // Scatter decoration, keeping a clear margin around roads and plazas
  const nearPath = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H && t[ny][nx] === 'path') return true;
      }
    }
    return false;
  };
  for (let y = 2; y < WORLD_H - 2; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const base = t[y][x];
      if (base !== 'grass' && base !== 'dirt' && base !== 'floor') continue;
      if (nearPath(x, y)) continue;
      const region = regionAt(x, y);
      const r = hash(x, y) % 100;
      if (region === 'forest') {
        if (r < 14) set(x, y, 'tree');
        else if (r < 16) set(x, y, 'rock');
        else if (r < 22) set(x, y, 'flowers');
      } else if (region === 'village') {
        if (r < 4) set(x, y, 'tree');
        else if (r < 12) set(x, y, 'flowers');
      } else if (region === 'training_grounds') {
        if (r < 4) set(x, y, 'rock');
      } else if (region === 'ruins') {
        if (r < 9) set(x, y, 'pillar');
        else if (r < 12) set(x, y, 'rock');
      }
    }
  }

  // Guarantee open ground around every spawn point
  for (const id of Object.keys(ZONE_SPAWN) as ZoneId[]) {
    const { x, y } = ZONE_SPAWN[id];
    const region = regionAt(x, y);
    const base: TileType = region === 'training_grounds' ? 'dirt' : region === 'ruins' ? 'floor' : 'grass';
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (t[y + dy][x + dx] !== 'path') set(x + dx, y + dy, base);
      }
    }
  }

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
