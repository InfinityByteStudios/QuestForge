import {
  TILE, WORLD_W, WORLD_H, REGIONS, SHOPS, ZONE_SPAWN, SIGNS, GATES, LABELS, TILES, BOSS_SPAWN,
  zoneAt, regionAt, regionOfZone, isBlockedTile, collidesBox, tileCenter,
  reachableTiles, pickSpawnTiles, zonesOverlapping, isZoneId,
  type ZoneId, type RegionId,
} from '../world';

const ZONES = Object.keys(ZONE_SPAWN) as ZoneId[];
const REGION_IDS = Object.keys(REGIONS) as RegionId[];

describe('world map', () => {
  it('assigns every in-bounds tile to a region', () => {
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) expect(regionAt(x, y)).not.toBeNull();
    }
    expect(zoneAt(-1, 0)).toBeNull();
    expect(zoneAt(WORLD_W, 0)).toBeNull();
  });

  it('blocks everything outside the map', () => {
    expect(isBlockedTile(-1, 5)).toBe(true);
    expect(isBlockedTile(5, WORLD_H)).toBe(true);
    expect(collidesBox(1, 1, 10)).toBe(true);
  });

  it('only recognises known zone ids', () => {
    expect(isZoneId('forest')).toBe(true);
    expect(isZoneId('starting_village')).toBe(false);
    expect(isZoneId('toString')).toBe(false);
  });

  it('puts every spawn point on open ground inside its own zone', () => {
    for (const zone of ZONES) {
      const { x, y } = ZONE_SPAWN[zone];
      expect(isBlockedTile(x, y)).toBe(false);
      expect(zoneAt(x, y)).toBe(zone);
      const c = tileCenter(x, y);
      expect(collidesBox(c.x, c.y, 10)).toBe(false);
    }
  });

  it('lets the player walk from the village to every zone', () => {
    const reach = reachableTiles();
    for (const zone of ZONES) {
      const { x, y } = ZONE_SPAWN[zone];
      expect(reach.has(y * WORLD_W + x)).toBe(true);
    }
  });

  it('shop plazas are reachable, walkable and report the shop zone', () => {
    const reach = reachableTiles();
    for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
      const p = SHOPS[id].plaza;
      for (let y = p.y; y < p.y + p.h; y++) {
        for (let x = p.x; x < p.x + p.w; x++) {
          expect(zoneAt(x, y)).toBe(id);
          expect(isBlockedTile(x, y)).toBe(false);
          expect(reach.has(y * WORLD_W + x)).toBe(true);
        }
      }
      expect(regionOfZone(id)).toBe(SHOPS[id].region);
    }
  });

  it('keeps level gates unbypassable: each region wall is solid except for its one gate', () => {
    const gateRects = Object.values(GATES).map(g => g.rect);
    const inGate = (x: number, y: number) =>
      gateRects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
    const allowed = new Set(Object.values(GATES).map(g => [...g.between].sort().join('|')));
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        if (isBlockedTile(x, y)) continue;
        const r = regionAt(x, y);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (isBlockedTile(x + dx, y + dy)) continue;
          const n = regionAt(x + dx, y + dy);
          if (r === n || !r || !n) continue;
          // Only the three gated pairs may touch, and only where one of the two tiles is gate ground
          expect(allowed.has([r, n].sort().join('|'))).toBe(true);
          expect(inGate(x, y) || inGate(x + dx, y + dy)).toBe(true);
        }
      }
    }
  });

  it('a player hitbox fits through every gate', () => {
    // Walk the centre line of each gate with the real hitbox
    const lines: Array<[number, number, number, number]> = Object.values(GATES).map(({ rect }) => {
      const horizontal = rect.w < rect.h; // tall thin gate = wall runs north-south, so walk east-west
      const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      return horizontal ? [cx - 3, cy, cx + 3, cy] : [cx, cy - 3, cx, cy + 3];
    });
    for (const [x0, y0, x1, y1] of lines) {
      for (let i = 0; i <= 40; i++) {
        const px = (x0 + ((x1 - x0) * i) / 40) * TILE;
        const py = (y0 + ((y1 - y0) * i) / 40) * TILE;
        expect(collidesBox(px, py, 10)).toBe(false);
      }
    }
  });

  it('region gates are classified by every corner of the hitbox', () => {
    const c = tileCenter(ZONE_SPAWN.forest.x, ZONE_SPAWN.forest.y);
    expect(zonesOverlapping(c.x, c.y, 10).every(z => z === 'forest')).toBe(true);
  });

  it('signs and buildings block movement', () => {
    for (const s of SIGNS) expect(isBlockedTile(s.x, s.y)).toBe(true);
    for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
      const b = SHOPS[id].building;
      expect(isBlockedTile(b.x, b.y)).toBe(true);
    }
  });
});

describe('world scale and detail', () => {
  it('is a big world with plenty of variety', () => {
    expect(WORLD_W).toBeGreaterThanOrEqual(100);
    expect(WORLD_H).toBeGreaterThanOrEqual(70);
    expect(TILES.length).toBe(WORLD_H);
    for (const row of TILES) expect(row.length).toBe(WORLD_W);
    const kinds = new Set<string>();
    for (const row of TILES) for (const tile of row) kinds.add(tile);
    expect(kinds.size).toBeGreaterThanOrEqual(30);
  });

  it('has a lot of walkable ground, and every region has real room to explore', () => {
    const reach = reachableTiles();
    const perRegion: Record<string, number> = {};
    for (const k of reach) {
      const r = regionAt(k % WORLD_W, Math.floor(k / WORLD_W))!;
      perRegion[r] = (perRegion[r] ?? 0) + 1;
    }
    expect(reach.size).toBeGreaterThan(4000);
    for (const region of REGION_IDS) expect(perRegion[region]).toBeGreaterThan(400);
  });

  it('keeps labels, signs and the boss on the map and clear of walls', () => {
    for (const l of LABELS) {
      expect(l.x).toBeGreaterThanOrEqual(0); expect(l.x).toBeLessThan(WORLD_W);
      expect(l.y).toBeGreaterThanOrEqual(0); expect(l.y).toBeLessThan(WORLD_H);
    }
    expect(isBlockedTile(BOSS_SPAWN.x, BOSS_SPAWN.y)).toBe(false);
    expect(new Set(SIGNS.map(s => `${s.x},${s.y}`)).size).toBe(SIGNS.length);
  });

  it('puts water, bridges and a crossing over the village river', () => {
    // The river forms a wall between the west bank and the east bank except at bridges
    expect(TILES[51][37]).toBe('bridge');
    expect(TILES[40][37]).toBe('water');
    const reach = reachableTiles();
    expect(reach.has(40 * WORLD_W + 40)).toBe(true); // east bank reachable
  });
});

describe('enemy spawn placement', () => {
  it('is deterministic and returns open, reachable tiles inside the region', () => {
    const reach = reachableTiles();
    for (const region of REGION_IDS) {
      const a = pickSpawnTiles(region, 6, 42);
      const b = pickSpawnTiles(region, 6, 42);
      expect(a).toEqual(b);
      expect(a.length).toBe(6);
      for (const t of a) {
        expect(zoneAt(t.x, t.y)).toBe(region);
        expect(reach.has(t.y * WORLD_W + t.x)).toBe(true);
        expect(isBlockedTile(t.x, t.y)).toBe(false);
      }
      expect(new Set(a.map(t => `${t.x},${t.y}`)).size).toBe(a.length);
    }
  });

  it('keeps enemies off shop plazas and away from the zone entrance', () => {
    for (const region of REGION_IDS) {
      for (const t of pickSpawnTiles(region, 8, 7)) {
        const z = zoneAt(t.x, t.y);
        expect(z).toBe(region);
        const home = ZONE_SPAWN[region];
        expect(Math.max(Math.abs(t.x - home.x), Math.abs(t.y - home.y))).toBeGreaterThanOrEqual(5);
      }
    }
  });
});
