// Walkable world: a single tile map shared by the client renderer and the tests.
// Pure functions only (no DOM, no Express) so it stays isomorphic.
//
// The map is 120x80 tiles. West to east it runs Training Grounds / Village (stacked),
// the Dark Forest, then the Ancient Ruins. Each border between regions is a solid wall
// of trees or rock with exactly one gate, so the level gates cannot be walked around.

export const TILE = 32;
export const WORLD_W = 120;
export const WORLD_H = 80;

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

/** Where the Bone King waits on his dais in the great hall of the ruins. */
export const BOSS_SPAWN = { x: 106, y: 5 };

export type RegionId = 'village' | 'training_grounds' | 'forest' | 'ruins';
export type ShopId = 'village_shop' | 'dark_forest_shop' | 'ruins_shop';
export type ZoneId = RegionId | ShopId;

export interface Rect { x: number; y: number; w: number; h: number }

const inRect = (r: Rect, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Regions partition the whole map. Region ids match the server's location ids. */
export const REGIONS: Record<RegionId, Rect> = {
  training_grounds: { x: 0, y: 0, w: 46, h: 22 },
  village: { x: 0, y: 22, w: 46, h: 58 },
  forest: { x: 46, y: 0, w: 44, h: 80 },
  ruins: { x: 90, y: 0, w: 30, h: 80 },
};

/** The one opening in each wall between regions (walkable tiles; everything else is solid). */
export const GATES: Record<'training' | 'forest' | 'ruins', { between: [RegionId, RegionId]; rect: Rect }> = {
  training: { between: ['training_grounds', 'village'], rect: { x: 22, y: 20, w: 4, h: 2 } },
  forest: { between: ['village', 'forest'], rect: { x: 44, y: 50, w: 2, h: 4 } },
  ruins: { between: ['forest', 'ruins'], rect: { x: 88, y: 36, w: 2, h: 4 } },
};

/** Shops: a building plus the plaza in front of it. Standing on the plaza means "in the shop". */
export const SHOPS: Record<ShopId, { region: RegionId; building: Rect; plaza: Rect; label: string }> = {
  village_shop: { region: 'village', building: { x: 14, y: 36, w: 6, h: 5 }, plaza: { x: 14, y: 41, w: 6, h: 3 }, label: 'SHOP' },
  dark_forest_shop: { region: 'forest', building: { x: 58, y: 8, w: 6, h: 5 }, plaza: { x: 58, y: 13, w: 6, h: 3 }, label: 'SHOP' },
  ruins_shop: { region: 'ruins', building: { x: 92, y: 26, w: 6, h: 5 }, plaza: { x: 92, y: 31, w: 6, h: 3 }, label: 'CAMP' },
};

/** Where the player appears when entering a zone from outside the map (load, respawn). */
export const ZONE_SPAWN: Record<ZoneId, { x: number; y: number }> = {
  village: { x: 24, y: 56 },
  village_shop: { x: 15, y: 42 },
  training_grounds: { x: 23, y: 17 },
  forest: { x: 49, y: 51 },
  dark_forest_shop: { x: 60, y: 14 },
  ruins: { x: 92, y: 38 },
  ruins_shop: { x: 93, y: 32 },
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

/** Wooden signposts. Each one is a solid tile that sits beside a road, never on it. */
export const SIGNS: Array<{ x: number; y: number; text: string }> = [
  { x: 21, y: 23, text: 'TRAINING' },
  { x: 21, y: 15, text: 'ARENA' },
  { x: 21, y: 63, text: 'FARM' },
  { x: 43, y: 48, text: 'DARK FOREST LV5' },
  { x: 61, y: 30, text: 'SHOP' },
  { x: 87, y: 35, text: 'RUINS LV15' },
  { x: 91, y: 35, text: 'BEWARE' },
  { x: 104, y: 29, text: 'GREAT HALL' },
];

/** Floating name tags for landmarks. (x, y) is the tile the text hovers above. */
export const LABELS: Array<{ x: number; y: number; text: string }> = [
  { x: 8, y: 44, text: 'INN' },
  { x: 8, y: 55, text: 'SMITHY' },
  { x: 7, y: 24, text: 'CHAPEL' },
  { x: 8, y: 31, text: 'GRAVEYARD' },
  { x: 8, y: 14, text: 'BARRACKS' },
  { x: 31, y: 14, text: 'ARCHERY RANGE' },
  { x: 31, y: 24, text: 'ELDER HOUSE' },
  { x: 28, y: 65, text: 'BARN' },
  { x: 23, y: 44, text: 'MARKET SQUARE' },
  { x: 8, y: 64, text: 'MILL POND' },
  { x: 53, y: 60, text: 'HUNTER CABIN' },
  { x: 80, y: 14, text: 'ANCIENT GROVE' },
  { x: 79, y: 42, text: 'OLD WATCHPOST' },
  { x: 75, y: 56, text: 'GLASS LAKE' },
  { x: 55, y: 69, text: 'SPIDER DEN' },
  { x: 106, y: 30, text: 'COURTYARD' },
  { x: 106, y: 2, text: 'BONE KING HALL' },
  { x: 97, y: 44, text: 'WEST WING' },
  { x: 106, y: 60, text: 'THE CRYPT' },
  { x: 113, y: 15, text: 'SUNKEN GARDEN' },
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

/** Per-tile random in [0, 1). `k` picks an independent stream. */
const rnd = (x: number, y: number, k = 0) => (hash(x + k * 977, y + k * 131) % 1000) / 1000;

/** Smooth value noise in [0, 1): big soft blobs, used for groves, meadows and clearings. */
function noise(x: number, y: number, scale: number, seed = 0): number {
  const fx = x / scale, fy = y / scale;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const l = (a: number, b: number) => (hash(a + seed * 131, b + seed * 71) % 10000) / 10000;
  const a = l(ix, iy), b = l(ix + 1, iy), c = l(ix, iy + 1), d = l(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function build(): TileType[][] {
  const t: TileType[][] = Array.from({ length: WORLD_H }, () => Array<TileType>(WORLD_W).fill('grass'));
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
  const set = (x: number, y: number, v: TileType) => { if (inb(x, y)) t[y][x] = v; };
  const fill = (r: Rect, v: TileType) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set(x, y, v);
  };
  const outline = (r: Rect, v: TileType) => {
    for (let x = r.x; x < r.x + r.w; x++) { set(x, r.y, v); set(x, r.y + r.h - 1, v); }
    for (let y = r.y; y < r.y + r.h; y++) { set(r.x, y, v); set(r.x + r.w - 1, y, v); }
  };
  /** Filled ellipse centred on a tile; rx/ry are the radii in whole tiles. */
  const ellipse = (cx: number, cy: number, rx: number, ry: number, v: TileType) => {
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        const dx = (x - cx) / (rx + 0.5), dy = (y - cy) / (ry + 0.5);
        if (dx * dx + dy * dy <= 1) set(x, y, v);
      }
    }
  };
  const building = (r: Rect, doorX: number) => {
    fill(r, 'wall');
    fill({ x: r.x, y: r.y, w: r.w, h: r.h >= 5 ? 2 : 1 }, 'roof');
    set(doorX, r.y + r.h - 1, 'door');
  };

  // Tiles that scatter and hand-placed decoration must leave alone
  const protect = new Set<number>();
  const key = (x: number, y: number) => y * WORLD_W + x;
  const reserve = (cx: number, cy: number, r = 1) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) protect.add(key(cx + dx, cy + dy));
  };
  const reserveRect = (r: Rect) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) protect.add(key(x, y));
  };
  /** A clearing: ground painted in an ellipse and kept free of scatter. */
  const clearing = (cx: number, cy: number, rx: number, ry: number, ground: TileType) => {
    ellipse(cx, cy, rx, ry, ground);
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        const dx = (x - cx) / (rx + 0.5), dy = (y - cy) / (ry + 0.5);
        if (dx * dx + dy * dy <= 1) protect.add(key(x, y));
      }
    }
  };
  /** A one-tile-wide walkway through axis-aligned waypoints. Never cuts through buildings or water. */
  const LANE_SKIP: ReadonlySet<TileType> = new Set<TileType>(['water', 'wall', 'roof', 'door', 'bridge']);
  const lane = (pts: Array<[number, number]>, v: TileType = 'path') => {
    for (let i = 0; i < pts.length - 1; i++) {
      let [x, y] = pts[i];
      const [x1, y1] = pts[i + 1];
      for (;;) {
        if (inb(x, y) && !LANE_SKIP.has(t[y][x])) { t[y][x] = v; protect.add(key(x, y)); }
        if (x === x1 && y === y1) break;
        if (x !== x1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y);
      }
    }
  };

  // ---------------------------------------------------------------- ground
  fill(REGIONS.training_grounds, 'dirt');
  fill(REGIONS.ruins, 'floor');

  // Outer border (trees in the west, rock in the ruins)
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (x >= WORLD_W - 2) set(x, y, 'rock');
      else if (x < 2 || y < 2 || y >= WORLD_H - 2) set(x, y, x >= 90 ? 'rock' : 'tree');
    }
  }

  // Region walls, each with a single gate
  fill({ x: 0, y: 20, w: 46, h: 2 }, 'tree');   // training | village
  fill({ x: 44, y: 0, w: 2, h: WORLD_H }, 'tree'); // west | forest
  fill({ x: 88, y: 0, w: 2, h: WORLD_H }, 'rock'); // forest | ruins
  for (const g of Object.values(GATES)) fill(g.rect, 'path');

  // ---------------------------------------------------------------- water
  fill({ x: 36, y: 22, w: 3, h: 56 }, 'water');         // the village river
  ellipse(8, 69, 4, 4, 'water');                         // mill pond
  ellipse(75, 64, 9, 8, 'water');                        // Glass Lake
  ellipse(52, 30, 3, 2, 'water');                        // forest pond
  ellipse(84, 50, 2, 2, 'water');                        // little tarn
  ellipse(112, 51, 3, 3, 'water');                       // reflecting pool in the ruins
  // Bridges
  fill({ x: 36, y: 50, w: 3, h: 4 }, 'bridge');          // main bridge
  fill({ x: 36, y: 34, w: 3, h: 2 }, 'bridge');          // footbridge
  fill({ x: 36, y: 61, w: 3, h: 2 }, 'bridge');          // south bridge
  fill({ x: 8, y: 69, w: 5, h: 1 }, 'bridge');           // fishing dock
  fill({ x: 66, y: 64, w: 6, h: 1 }, 'bridge');          // causeway to the lake island
  // The island in the lake
  ellipse(75, 64, 3, 2, 'grass');

  // ---------------------------------------------------------------- roads
  // Village
  fill({ x: 22, y: 22, w: 4, h: 40 }, 'path');           // main avenue
  fill({ x: 4, y: 50, w: 32, h: 4 }, 'path');            // main street (west of the river)
  fill({ x: 39, y: 50, w: 5, h: 4 }, 'path');            // main street (east bank)
  fill({ x: 4, y: 61, w: 32, h: 2 }, 'path');            // south street
  fill({ x: 26, y: 34, w: 10, h: 2 }, 'path');           // footbridge road
  fill({ x: 39, y: 26, w: 2, h: 50 }, 'path');           // east bank walk
  fill({ x: 15, y: 44, w: 18, h: 16 }, 'cobble');        // market square
  fill(SHOPS.village_shop.plaza, 'path');
  // Training grounds
  fill({ x: 22, y: 14, w: 4, h: 6 }, 'path');
  fill({ x: 12, y: 4, w: 26, h: 9 }, 'cobble');          // the arena floor
  // Forest
  fill({ x: 46, y: 50, w: 17, h: 4 }, 'path');           // gate road
  fill({ x: 62, y: 16, w: 2, h: 51 }, 'path');           // north-south forest road
  fill({ x: 62, y: 36, w: 28, h: 4 }, 'path');           // road to the ruins
  fill(SHOPS.dark_forest_shop.plaza, 'path');
  // Ruins
  fill({ x: 90, y: 36, w: 14, h: 4 }, 'cobble');         // approach
  fill({ x: 100, y: 30, w: 14, h: 14 }, 'cobble');       // courtyard
  fill({ x: 105, y: 12, w: 4, h: 18 }, 'cobble');        // boss road
  fill({ x: 94, y: 2, w: 22, h: 10 }, 'cobble');         // great hall
  fill({ x: 105, y: 44, w: 4, h: 31 }, 'cobble');        // causeway to the crypt
  fill({ x: 94, y: 34, w: 2, h: 2 }, 'cobble');          // camp link
  fill(SHOPS.ruins_shop.plaza, 'path');

  // ------------------------------------------------------------- buildings
  for (const id of Object.keys(SHOPS) as ShopId[]) building(SHOPS[id].building, SHOPS[id].building.x + 1);
  // Village
  building({ x: 14, y: 24, w: 5, h: 4 }, 16); lane([[16, 28], [21, 28]]);
  building({ x: 14, y: 30, w: 5, h: 4 }, 16); lane([[13, 34], [21, 34]]);
  building({ x: 28, y: 24, w: 6, h: 5 }, 30); lane([[30, 29], [26, 29]]);   // Elder's house
  building({ x: 28, y: 30, w: 5, h: 4 }, 30);
  building({ x: 28, y: 37, w: 5, h: 4 }, 30); lane([[30, 41], [26, 41]]);
  building({ x: 5, y: 44, w: 8, h: 6 }, 6);                                  // the inn, doors onto Main Street
  building({ x: 5, y: 55, w: 6, h: 5 }, 6);                                  // blacksmith
  building({ x: 4, y: 24, w: 7, h: 6 }, 7);                                  // chapel
  building({ x: 25, y: 65, w: 6, h: 5 }, 26); lane([[26, 70], [24, 70]]);    // barn
  // Training grounds
  building({ x: 4, y: 14, w: 7, h: 5 }, 5); lane([[5, 19], [21, 19]]);       // barracks
  // Forest
  building({ x: 50, y: 60, w: 6, h: 5 }, 51); lane([[51, 65], [61, 65]]);    // hunter's cabin

  // ------------------------------------------------- reserved open ground
  for (const id of Object.keys(ZONE_SPAWN) as ZoneId[]) reserve(ZONE_SPAWN[id].x, ZONE_SPAWN[id].y);
  for (const n of NPCS) reserve(n.x, n.y);
  for (const c of CHESTS) reserve(c.x, c.y);
  reserve(BOSS_SPAWN.x, BOSS_SPAWN.y, 2);
  for (const id of Object.keys(SHOPS) as ShopId[]) reserveRect(SHOPS[id].plaza);

  const OPEN_GROUND: ReadonlySet<TileType> = new Set<TileType>(['grass', 'flowers', 'dirt', 'floor', 'tallgrass', 'bones']);
  const NEVER_OVERWRITE: ReadonlySet<TileType> = new Set<TileType>(['water', 'wall', 'roof', 'door', 'path', 'bridge']);
  const inside = (x: number, y: number) => x >= 2 && y >= 2 && x < WORLD_W - 2 && y < WORLD_H - 2;
  /** Places decoration only on plain ground, so roads, water and buildings are never overwritten. */
  const decor = (x: number, y: number, v: TileType) => {
    if (!inside(x, y) || protect.has(key(x, y))) return;
    if (OPEN_GROUND.has(t[y][x])) t[y][x] = v;
  };
  /** Like decor, but may also replace cobbles and fences (used on plazas and halls). */
  const place = (x: number, y: number, v: TileType) => {
    if (!inside(x, y) || protect.has(key(x, y))) return;
    if (!NEVER_OVERWRITE.has(t[y][x])) t[y][x] = v;
  };
  const ring = (cx: number, cy: number, r: number, n: number, v: TileType, fn = decor) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      fn(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), v);
    }
  };

  // =========================================================== VILLAGE ===
  // Market square: flowerbed and statue at the crossroads, stalls along the edges
  for (let y = 50; y <= 52; y++) for (let x = 23; x <= 25; x++) place(x, y, 'flowers');
  place(24, 51, 'statue');
  for (const [x, y] of [[22, 49], [26, 49], [22, 53], [26, 53], [16, 46], [31, 46], [16, 57], [31, 57]] as const) place(x, y, 'lantern');
  place(17, 45, 'banner'); place(18, 45, 'crate'); place(19, 45, 'crate'); place(20, 45, 'barrel'); place(21, 45, 'banner');
  place(27, 45, 'banner'); place(28, 45, 'barrel'); place(29, 45, 'crate'); place(30, 45, 'crate'); place(31, 45, 'banner');
  place(17, 58, 'tree'); place(30, 58, 'tree'); place(18, 58, 'flowers'); place(29, 58, 'flowers');
  place(15, 55, 'bush'); place(32, 55, 'bush'); place(15, 48, 'bush'); place(32, 48, 'bush');
  // Lanterns down the avenue and street
  for (const y of [26, 32, 38, 42, 60]) { decor(21, y, 'lantern'); decor(26, y, 'lantern'); }
  for (const x of [8, 12, 34]) { decor(x, 49, 'lantern'); }
  // Shop: stock by the door
  decor(20, 37, 'barrel'); decor(20, 39, 'crate'); // stock beside the shop (the x=13 gap must stay open)
  decor(13, 42, 'lantern'); decor(20, 42, 'lantern');
  // Inn: barrels and a hedge
  decor(4, 46, 'barrel'); decor(4, 47, 'crate'); decor(13, 46, 'barrel');
  for (let x = 5; x <= 12; x++) if (x !== 6) decor(x, 43, 'bush');
  // Smithy forge
  decor(12, 56, 'campfire'); decor(12, 55, 'crate'); decor(13, 55, 'barrel'); decor(11, 57, 'crate'); decor(13, 57, 'barrel');
  for (const [x, y] of [[4, 56], [4, 57], [4, 58]] as const) decor(x, y, 'crate');
  // Chapel and graveyard
  outline({ x: 3, y: 31, w: 10, h: 11 }, 'fence');
  reserveRect({ x: 3, y: 31, w: 10, h: 11 });
  lane([[7, 30], [7, 39]]); lane([[8, 31], [8, 39]]); lane([[12, 34], [9, 34]]);
  for (const y of [33, 35, 37, 39]) {
    for (const x of [4, 5, 6, 9, 10, 11]) if (hash(x, y) % 7 !== 0) decor(x, y, 'grave');
  }
  decor(7, 40, 'statue'); decor(8, 40, 'statue');
  decor(3, 31, 'torch'); decor(12, 31, 'torch'); decor(3, 41, 'torch'); decor(12, 41, 'torch');
  decor(4, 29, 'lantern'); decor(10, 29, 'lantern'); decor(6, 30, 'flowers'); decor(9, 30, 'flowers');
  // Gardens and hedges around the houses
  for (const [x, y] of [[13, 25], [13, 26], [19, 25], [19, 26], [13, 31], [13, 32], [19, 31], [19, 32]] as const) decor(x, y, 'bush');
  for (const [x, y] of [[15, 29], [17, 29], [15, 35], [17, 35], [27, 30], [27, 33], [27, 25], [27, 27]] as const) decor(x, y, 'flowers');
  for (let x = 28; x <= 33; x++) decor(x, 22, 'fence');
  for (let x = 28; x <= 33; x++) decor(x, 23, 'flowers');
  for (let x = 27; x <= 33; x++) { decor(x, 36, 'fence'); }
  decor(34, 25, 'well'); decor(34, 26, 'barrel'); decor(34, 31, 'crate');
  for (const [x, y] of [[27, 38], [27, 39], [33, 38], [33, 39]] as const) decor(x, y, 'bush');
  // Pond life
  decor(15, 70, 'stump'); decor(14, 67, 'bush'); decor(13, 66, 'flowers'); decor(2, 66, 'bush'); decor(3, 72, 'bush');
  // Farm: fenced field with crops, an aisle and a barn
  outline({ x: 14, y: 64, w: 19, h: 13 }, 'fence');
  reserveRect({ x: 14, y: 64, w: 19, h: 13 });
  fill({ x: 22, y: 63, w: 2, h: 14 }, 'path');                       // gate and aisle
  fill({ x: 16, y: 66, w: 6, h: 2 }, 'crop'); fill({ x: 16, y: 69, w: 6, h: 2 }, 'crop'); fill({ x: 16, y: 72, w: 6, h: 2 }, 'crop');
  fill({ x: 25, y: 72, w: 7, h: 2 }, 'crop'); fill({ x: 25, y: 75, w: 7, h: 1 }, 'crop');
  decor(31, 66, 'crate'); decor(31, 67, 'barrel'); decor(24, 66, 'crate'); decor(15, 75, 'barrel'); decor(32, 70, 'lantern');
  decor(21, 64, 'lantern'); decor(24, 64, 'lantern');
  // East bank: an orchard and a shrine of lanterns
  for (let y = 28; y <= 74; y += 3) { decor(42, y, 'tree'); decor(43, y + 1, 'bush'); decor(41, y + 1, 'flowers'); }
  for (const y of [30, 44, 58, 72]) decor(41, y, 'lantern');
  decor(41, 56, 'well'); decor(43, 46, 'statue');
  // Sunflower patch and haystacks west of the farm road
  for (let x = 3; x <= 12; x++) { decor(x, 76, 'flowers'); decor(x, 75, 'tallgrass'); }

  // ===================================================== TRAINING GROUNDS ===
  outline({ x: 11, y: 3, w: 28, h: 11 }, 'fence');
  fill({ x: 22, y: 13, w: 4, h: 1 }, 'path');        // south entrance
  set(11, 8, 'path'); set(38, 8, 'path');             // west and east gates
  for (const [x, y] of [[11, 3], [38, 3], [11, 13], [38, 13]] as const) { t[y][x] = 'banner'; }
  t[13][21] = 'torch'; t[13][26] = 'torch'; t[3][24] = 'torch'; t[3][19] = 'torch'; t[3][29] = 'torch';
  // The arena: pillars and weapon racks inside
  for (const [x, y] of [[14, 6], [14, 10], [35, 6], [35, 10], [24, 5], [24, 11]] as const) place(x, y, 'pillar');
  for (const [x, y] of [[13, 4], [36, 4], [13, 12], [36, 12]] as const) place(x, y, 'barrel');
  for (const [x, y] of [[12, 4], [37, 4], [12, 12], [37, 12]] as const) place(x, y, 'crate');
  // Barracks yard
  for (const [x, y] of [[3, 14], [3, 16], [11, 15], [12, 17]] as const) decor(x, y, 'crate');
  decor(3, 18, 'barrel'); decor(12, 14, 'barrel'); decor(8, 19, 'lantern'); decor(14, 18, 'torch');
  // Obstacle course west of the arena
  for (const [x, y] of [[5, 5], [8, 5], [6, 7], [4, 9], [8, 9], [6, 11], [9, 12]] as const) decor(x, y, 'stump');
  for (let x = 3; x <= 9; x++) { decor(x, 8, 'fence'); }
  for (let x = 4; x <= 10; x++) { decor(x, 10, 'fence'); }
  decor(3, 4, 'banner'); decor(9, 4, 'banner');
  // Camp east of the arena
  decor(41, 6, 'campfire'); decor(40, 6, 'stump'); decor(42, 6, 'stump'); decor(41, 8, 'stump');
  decor(40, 3, 'crate'); decor(42, 3, 'barrel'); decor(40, 11, 'crate'); decor(42, 11, 'barrel'); decor(41, 12, 'torch');
  decor(39, 5, 'lantern'); decor(39, 11, 'lantern');
  // Archery range
  for (const y of [15, 17]) for (let x = 29; x <= 42; x++) decor(x, y, 'fence');
  for (let y = 14; y <= 18; y++) decor(43, y, 'fence');
  decor(41, 14, 'crate'); decor(41, 16, 'crate'); decor(41, 18, 'crate');
  decor(28, 14, 'lantern'); decor(28, 18, 'lantern');
  decor(26, 16, 'bush'); decor(27, 17, 'flowers');

  // ============================================================== FOREST ===
  // Forest-side road decoration at the gate
  decor(47, 48, 'lantern'); decor(47, 55, 'lantern'); decor(45, 49, 'torch'); decor(45, 54, 'torch');
  // Dark Forest shop camp
  clearing(67, 12, 5, 4, 'dirt');
  decor(67, 12, 'campfire'); decor(65, 12, 'stump'); decor(69, 12, 'stump'); decor(67, 14, 'stump'); decor(67, 10, 'crate');
  decor(70, 10, 'barrel'); decor(70, 14, 'barrel'); decor(64, 11, 'lantern'); decor(65, 16, 'lantern');
  decor(57, 14, 'lantern'); decor(57, 10, 'bush');
  // Wayfarers' rest by the road
  clearing(56, 42, 4, 3, 'dirt'); lane([[62, 42], [58, 42]], 'dirt');
  decor(56, 42, 'campfire'); decor(54, 42, 'stump'); decor(58, 41, 'stump'); decor(56, 44, 'crate'); decor(55, 40, 'barrel');
  // Hunter's cabin
  clearing(53, 67, 4, 2, 'dirt');
  decor(58, 67, 'campfire'); decor(57, 66, 'stump'); decor(59, 68, 'stump'); decor(49, 63, 'barrel'); decor(49, 62, 'crate');
  decor(57, 62, 'crate'); decor(57, 63, 'barrel');
  for (let x = 50; x <= 56; x += 2) decor(x, 59, 'fence');
  // Stone circle
  clearing(68, 28, 5, 4, 'grass'); lane([[63, 28], [64, 28]], 'dirt');
  ring(68, 28, 3, 8, 'pillar'); decor(68, 28, 'statue');
  // The ancient grove: a fairy ring of mushrooms around a statue
  clearing(80, 20, 7, 6, 'grass'); lane([[63, 24], [73, 24], [73, 20]], 'dirt');
  ring(80, 20, 4, 12, 'mushroom'); ring(80, 20, 5, 16, 'flowers'); decor(80, 20, 'statue');
  decor(76, 15, 'lantern'); decor(84, 15, 'lantern'); decor(76, 25, 'lantern'); decor(84, 25, 'lantern');
  // Old watchpost: a ruined stone square with a treasure inside
  fill({ x: 75, y: 43, w: 8, h: 6 }, 'floor'); lane([[78, 40], [78, 42]], 'dirt');
  for (let x = 74; x <= 83; x++) { place(x, 42, x === 78 || x === 79 ? 'floor' : 'rock'); place(x, 49, x % 3 === 0 ? 'bones' : 'rock'); }
  for (let y = 43; y <= 48; y++) { place(74, y, y === 46 ? 'floor' : 'rock'); place(83, y, y % 2 ? 'pillar' : 'rock'); }
  for (const [x, y] of [[74, 42], [83, 42], [74, 49], [83, 49]] as const) place(x, y, 'pillar');
  reserveRect({ x: 74, y: 42, w: 10, h: 8 });
  decor(76, 44, 'torch'); decor(81, 44, 'torch'); decor(76, 47, 'bones'); decor(81, 47, 'bones');
  // A trail loops the whole lake so its far shores are not cut off by woods
  lane([[64, 54], [86, 54], [86, 75], [64, 75], [64, 66]], 'dirt');
  // Lake: reeds, a statue on the island
  decor(73, 63, 'statue'); decor(77, 65, 'flowers'); decor(77, 63, 'flowers'); decor(75, 62, 'lantern');
  lane([[64, 64], [65, 64]], 'path');
  decor(65, 62, 'lantern'); decor(65, 66, 'lantern');
  // Spider den
  clearing(54, 73, 5, 3, 'dirt');
  for (const [x, y] of [[50, 72], [51, 74], [54, 71], [56, 74], [58, 72], [53, 75]] as const) decor(x, y, 'bones');
  lane([[51, 66], [51, 72], [52, 72], [52, 73]], 'dirt');

  // =============================================================== RUINS ===
  // Camp
  decor(99, 31, 'campfire'); decor(98, 29, 'crate'); decor(98, 28, 'barrel'); decor(91, 32, 'lantern'); decor(98, 34, 'lantern');
  decor(91, 28, 'crate'); decor(91, 29, 'barrel'); decor(99, 33, 'stump'); decor(100, 29, 'stump');
  // Courtyard
  for (const [x, y] of [[100, 30], [113, 30], [100, 43], [113, 43]] as const) place(x, y, 'torch');
  for (const [x, y] of [[102, 32], [111, 32], [102, 41], [111, 41]] as const) place(x, y, 'statue');
  for (const [x, y] of [[104, 33], [109, 33], [104, 42], [109, 42]] as const) place(x, y, 'campfire');
  // Colonnade along the boss road
  for (let y = 14; y <= 28; y += 2) { place(104, y, 'pillar'); place(109, y, 'pillar'); }
  for (let y = 14; y <= 26; y += 4) { place(103, y, 'torch'); place(110, y, 'torch'); }
  // Great hall: walls, colonnades, banners, the throne dais
  outline({ x: 93, y: 1, w: 24, h: 12 }, 'wall');
  fill({ x: 105, y: 12, w: 4, h: 1 }, 'cobble');
  for (let y = 4; y <= 10; y += 2) { place(97, y, 'pillar'); place(112, y, 'pillar'); place(101, y, y % 4 ? 'statue' : 'pillar'); place(110, y, 'pillar'); }
  for (const x of [95, 99, 103, 109, 113]) place(x, 2, x % 2 ? 'banner' : 'torch');
  for (const [x, y] of [[96, 11], [114, 11], [96, 3], [114, 3]] as const) place(x, y, 'torch');
  for (const [x, y] of [[103, 4], [109, 4]] as const) place(x, y, 'statue');
  // Sunken garden
  clearing(113, 22, 3, 5, 'grass'); lane([[109, 22], [111, 22]], 'floor');
  outline({ x: 110, y: 16, w: 7, h: 13 }, 'fence'); set(110, 22, 'floor');
  ring(113, 22, 2, 8, 'flowers'); decor(113, 22, 'statue'); decor(111, 17, 'bush'); decor(115, 17, 'bush'); decor(111, 27, 'bush'); decor(115, 27, 'bush');
  // West wing: a collapsed hall
  outline({ x: 92, y: 44, w: 10, h: 10 }, 'wall');
  for (const [x, y] of [[97, 44], [98, 44], [92, 49], [92, 50], [101, 48], [101, 49], [96, 53]] as const) set(x, y, 'floor');
  for (const [x, y] of [[94, 46], [99, 46], [94, 51], [99, 51]] as const) place(x, y, 'pillar');
  place(96, 49, 'statue'); place(97, 49, 'bones'); place(95, 47, 'bones'); place(98, 52, 'bones');
  place(93, 45, 'torch'); place(100, 45, 'torch');
  reserveRect({ x: 92, y: 44, w: 10, h: 10 });
  // Reflecting pool
  decor(108, 51, 'statue'); decor(116, 51, 'statue'); decor(112, 47, 'bones'); decor(112, 55, 'bones');
  // The crypt
  outline({ x: 96, y: 60, w: 21, h: 17 }, 'wall');
  fill({ x: 105, y: 60, w: 4, h: 1 }, 'cobble');
  for (let y = 62; y <= 72; y += 2) {
    for (let x = 98; x <= 103; x++) place(x, y, 'grave');
    for (let x = 110; x <= 114; x++) place(x, y, 'grave');
  }
  for (const [x, y] of [[97, 61], [115, 61], [97, 75], [115, 75]] as const) place(x, y, 'torch');
  for (const [x, y] of [[106, 75], [107, 75], [104, 66], [109, 66]] as const) place(x, y, 'statue');
  reserveRect({ x: 96, y: 60, w: 21, h: 17 });
  // Causeway colonnade
  for (let y = 46; y <= 58; y += 3) { place(103, y, 'pillar'); place(110, y, 'pillar'); }
  for (const y of [47, 53, 57]) { place(102, y, 'torch'); place(111, y, 'torch'); }

  // ============================================================= SCATTER ===
  const nearPath = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (inb(nx, ny)) {
          const n = t[ny][nx];
          if (n === 'path' || n === 'bridge' || n === 'cobble' || n === 'door') return true;
        }
      }
    }
    return false;
  };
  const inRuinsBuilding = (x: number, y: number) =>
    inRect({ x: 92, y: 44, w: 10, h: 10 }, x, y) || inRect({ x: 96, y: 60, w: 21, h: 17 }, x, y) || inRect({ x: 93, y: 1, w: 24, h: 12 }, x, y);

  for (let y = 2; y < WORLD_H - 2; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const base = t[y][x];
      if (base !== 'grass' && base !== 'dirt' && base !== 'floor') continue;
      if (protect.has(key(x, y)) || nearPath(x, y)) continue;
      const region = regionAt(x, y);
      const r = rnd(x, y), r2 = rnd(x, y, 1);
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);

      // A thick, ragged rim just inside the outer wall
      if (edge <= 5 && r < 0.88 - 0.15 * (edge - 2)) { set(x, y, region === 'ruins' ? 'rock' : 'tree'); continue; }
      // Keep the gate approaches open
      if (region === 'village' && x >= 40) continue; // east bank is hand-dressed above

      if (region === 'forest') {
        const dense = noise(x, y, 10, 3) * 0.6 + noise(x, y, 4, 5) * 0.4;
        const treeP = dense > 0.5 ? 0.5 : dense > 0.42 ? 0.34 : dense > 0.34 ? 0.2 : 0.08;
        const den = y > 66 && x < 64; // spider den
        if (r < treeP) set(x, y, 'tree');
        else if (r2 < 0.015) set(x, y, 'rock');
        else if (r2 < 0.055) set(x, y, 'bush');
        else if (r2 < (den ? 0.14 : 0.075)) set(x, y, 'mushroom');
        else if (r2 < 0.09) set(x, y, 'stump');
        else if (den && r2 < 0.2) set(x, y, 'bones');
        else if (dense < 0.42 && r2 < 0.22) set(x, y, 'flowers');
        else if (r2 < 0.36) set(x, y, 'tallgrass');
        else if (dense > 0.5 && r2 < 0.42) set(x, y, 'dirt');
      } else if (region === 'village') {
        const meadow = noise(x, y, 6, 7);
        if (r < 0.025) set(x, y, 'tree');
        else if (r < 0.05) set(x, y, 'bush');
        else if (meadow > 0.58 && r2 < 0.38) set(x, y, 'flowers');
        else if (meadow < 0.38 && r2 < 0.3) set(x, y, 'tallgrass');
        else if (noise(x, y, 5, 9) > 0.78 && r2 < 0.5) set(x, y, 'dirt');
      } else if (region === 'training_grounds') {
        if (noise(x, y, 7, 11) > 0.6) set(x, y, r2 < 0.4 ? 'tallgrass' : 'grass');
        if (r < 0.025) set(x, y, 'rock');
        else if (r < 0.04) set(x, y, 'stump');
        else if (r < 0.07 && t[y][x] === 'grass') set(x, y, 'flowers');
      } else if (region === 'ruins') {
        if (inRuinsBuilding(x, y)) continue;
        const overgrown = noise(x, y, 8, 13);
        if (overgrown > 0.62) set(x, y, r2 < 0.3 ? 'tallgrass' : 'grass');
        const rubble = noise(x, y, 5, 17) > 0.55 ? 1.8 : 1; // fallen-masonry fields
        if (r < 0.04 * rubble) set(x, y, 'pillar');
        else if (r < 0.08 * rubble) set(x, y, 'rock');
        else if (r < 0.105 * rubble) set(x, y, 'grave');
        else if (r < 0.11 * rubble) set(x, y, 'statue');
        else if (r < 0.17) set(x, y, 'bones');
        else if (r < 0.23 && overgrown > 0.5) set(x, y, 'bush');
      }
    }
  }

  // Sandy shores wherever land meets water
  // Soft ground only: trees and rock are never turned to sand, or the shore could punch a hole in a region wall
  const SHOREABLE: ReadonlySet<TileType> = new Set<TileType>(['grass', 'flowers', 'tallgrass', 'bush', 'mushroom', 'stump', 'dirt', 'floor', 'bones']);
  const shoreSpots: Array<[number, number]> = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      if (t[y][x] !== 'water') continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (inb(nx, ny) && nx > 1 && ny > 1 && nx < WORLD_W - 2 && ny < WORLD_H - 2 && SHOREABLE.has(t[ny][nx])) shoreSpots.push([nx, ny]);
      }
    }
  }
  for (const [x, y] of shoreSpots) t[y][x] = 'sand';

  // ============================================================== SAFETY ===
  // Every point the player must reach (NPCs, chests, spawns, the boss) is joined to the road
  // network by a trail of bare earth if the random scatter happened to wall it in.
  const solid = (x: number, y: number) => !inb(x, y) || BLOCKED.has(t[y][x]);
  const DIG_STOP: ReadonlySet<TileType> = new Set<TileType>(['water', 'wall', 'roof', 'door']);
  const reachFrom = (sx: number, sy: number) => {
    const seen = new Set<number>([key(sx, sy)]);
    const q: Array<[number, number]> = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.pop()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (seen.has(key(nx, ny)) || solid(nx, ny)) continue;
        seen.add(key(nx, ny)); q.push([nx, ny]);
      }
    }
    return seen;
  };
  const targets: Array<[number, number]> = [
    ...(Object.keys(ZONE_SPAWN) as ZoneId[]).map(z => [ZONE_SPAWN[z].x, ZONE_SPAWN[z].y] as [number, number]),
    ...NPCS.map(n => [n.x, n.y] as [number, number]),
    ...CHESTS.map(c => [c.x, c.y] as [number, number]),
    [BOSS_SPAWN.x, BOSS_SPAWN.y],
  ];
  for (const [tx, ty] of targets) {
    const reach = reachFrom(ZONE_SPAWN.village.x, ZONE_SPAWN.village.y);
    if (reach.has(key(tx, ty))) continue;
    // Breadth-first search through anything diggable to the nearest reachable tile
    const prev = new Map<number, number>([[key(tx, ty), -1]]);
    const q: number[] = [key(tx, ty)];
    let hit = -1;
    for (let qi = 0; qi < q.length && hit < 0; qi++) {
      const k = q[qi], x = k % WORLD_W, y = Math.floor(k / WORLD_W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, nk = key(nx, ny);
        if (!inb(nx, ny) || nx < 2 || ny < 2 || nx >= WORLD_W - 2 || ny >= WORLD_H - 2 || prev.has(nk) || DIG_STOP.has(t[ny][nx])) continue;
        prev.set(nk, k);
        if (reach.has(nk)) { hit = nk; break; }
        q.push(nk);
      }
    }
    for (let k = hit; k >= 0; k = prev.get(k)!) {
      const x = k % WORLD_W, y = Math.floor(k / WORLD_W);
      if (solid(x, y)) t[y][x] = 'dirt';
    }
  }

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
  maxNodes = WORLD_W * WORLD_H,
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
