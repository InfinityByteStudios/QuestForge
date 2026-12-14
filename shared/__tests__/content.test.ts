import {
  WORLD_W, BOSS_SPAWN, TILES, isBlockedTile, reachableTiles, regionAt, findPath, ZONE_SPAWN, SHOPS,
} from '../world';
import { NPCS } from '../npcs';
import { CHESTS } from '../chests';
import { RECIPES } from '../crafting';

const reach = reachableTiles();
const isReach = (x: number, y: number) => reach.has(y * WORLD_W + x);
const neighbours = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy] as const);

describe('NPCs', () => {
  it('stand on open, reachable ground inside their own region', () => {
    for (const n of NPCS) {
      expect(isBlockedTile(n.x, n.y)).toBe(false);
      expect(isReach(n.x, n.y)).toBe(true);
      expect(regionAt(n.x, n.y)).toBe(n.region);
    }
  });
  it('have unique ids and dialogue', () => {
    expect(new Set(NPCS.map(n => n.id)).size).toBe(NPCS.length);
    for (const n of NPCS) expect(n.lines.length).toBeGreaterThan(0);
  });
});

describe('chests', () => {
  it('are solid tiles with a reachable open neighbour, in their region', () => {
    for (const c of CHESTS) {
      expect(TILES[c.y][c.x]).toBe('chest');
      expect(isBlockedTile(c.x, c.y)).toBe(true);
      expect(regionAt(c.x, c.y)).toBe(c.region);
      expect(neighbours(c.x, c.y).some(([x, y]) => !isBlockedTile(x, y) && isReach(x, y))).toBe(true);
    }
    expect(new Set(CHESTS.map(c => c.id)).size).toBe(CHESTS.length);
  });
});

describe('boss arena', () => {
  it('is open, reachable and in the ruins', () => {
    expect(isBlockedTile(BOSS_SPAWN.x, BOSS_SPAWN.y)).toBe(false);
    expect(isReach(BOSS_SPAWN.x, BOSS_SPAWN.y)).toBe(true);
    expect(regionAt(BOSS_SPAWN.x, BOSS_SPAWN.y)).toBe('ruins');
  });
});

describe('findPath', () => {
  it('walks between distant zones along open tiles', () => {
    const a = ZONE_SPAWN.village, b = ZONE_SPAWN.ruins;
    const path = findPath(a.x, a.y, b.x, b.y)!;
    expect(path).not.toBeNull();
    expect(path[path.length - 1]).toEqual({ x: b.x, y: b.y });
    let prev = { x: a.x, y: a.y };
    for (const p of path) {
      expect(isBlockedTile(p.x, p.y)).toBe(false);
      expect(Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)).toBe(1);
      prev = p;
    }
  });
  it('stops next to a blocked target', () => {
    const shop = SHOPS.village_shop.building;
    const a = ZONE_SPAWN.village;
    const path = findPath(a.x, a.y, shop.x, shop.y + 2)!;
    const end = path[path.length - 1];
    expect(Math.abs(end.x - shop.x) + Math.abs(end.y - (shop.y + 2))).toBe(1);
  });
  it('respects vetoed tiles', () => {
    const a = ZONE_SPAWN.village, b = ZONE_SPAWN.forest;
    expect(findPath(a.x, a.y, b.x, b.y, (x) => x < 28)).toBeNull();
    expect(findPath(a.x, a.y, a.x, a.y)).toEqual([]);
  });
});

describe('recipes', () => {
  it('have ingredients and results', () => {
    for (const r of RECIPES) {
      expect(r.ingredients.length).toBeGreaterThan(0);
      expect(r.result.quantity).toBeGreaterThan(0);
    }
  });
});
