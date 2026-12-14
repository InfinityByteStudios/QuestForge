import {
  TILE, ZONE_SPAWN, ZONE_INFO, SHOPS, collidesBox, zonesOverlapping, zoneAtPx, tileCenter,
  type ZoneId,
} from '../world';

// Mirrors the movement rules in WalkableWorld: a 9px half-size hitbox, per-axis sliding,
// and every corner of the hitbox must be in a zone the player's level allows.
const HALF = 9;
const SPEED = 130;
const DT = 1 / 60;

interface Walker { x: number; y: number }

function step(w: Walker, dx: number, dy: number, level: number): boolean {
  const nx = w.x + dx, ny = w.y + dy;
  if (collidesBox(nx, ny, HALF)) return false;
  for (const z of zonesOverlapping(nx, ny, HALF)) {
    if (!z || level < ZONE_INFO[z].minLevel) return false;
  }
  w.x = nx; w.y = ny;
  return true;
}

/** Walks straight at a target in pixel space; returns true if it got within 4px. */
function walkTo(w: Walker, tx: number, ty: number, level: number, maxSeconds = 20): boolean {
  for (let i = 0; i < maxSeconds / DT; i++) {
    const dx = tx - w.x, dy = ty - w.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return true;
    const sx = (dx / d) * SPEED * DT, sy = (dy / d) * SPEED * DT;
    const movedX = Math.abs(sx) > 1e-9 && step(w, sx, 0, level);
    const movedY = Math.abs(sy) > 1e-9 && step(w, 0, sy, level);
    if (!movedX && !movedY) return false;
  }
  return false;
}

function start(zone: ZoneId): Walker {
  const c = tileCenter(ZONE_SPAWN[zone].x, ZONE_SPAWN[zone].y);
  return { x: c.x, y: c.y };
}

function route(level: number, from: ZoneId, points: Array<[number, number]>): { ok: boolean; w: Walker } {
  const w = start(from);
  for (const [tx, ty] of points) {
    if (!walkTo(w, tx * TILE + TILE / 2, ty * TILE + TILE / 2, level)) return { ok: false, w };
  }
  return { ok: true, w };
}

describe('walking the world with the real hitbox and level gates', () => {
  it('walks village -> training grounds at level 1', () => {
    const r = route(1, 'village', [[13, 20], [13, 14], [13, 8]]);
    expect(r.ok).toBe(true);
    expect(zoneAtPx(r.w.x, r.w.y)).toBe('training_grounds');
  });

  it('walks into the village shop plaza at level 1 and reports the shop zone', () => {
    const r = route(1, 'village', [[13, 21], [9, 21]]);
    expect(r.ok).toBe(true);
    expect(zoneAtPx(r.w.x, r.w.y)).toBe('village_shop');
  });

  it('stops a level 1 player at the forest gate', () => {
    const r = route(1, 'village', [[25, 29], [30, 29]]);
    expect(r.ok).toBe(false);
    expect(zoneAtPx(r.w.x, r.w.y)).toBe('village');
    expect(r.w.x).toBeLessThan(28 * TILE);
  });

  it('lets a level 5 player into the forest and its shop, but not the ruins', () => {
    const forest = route(5, 'village', [[25, 29], [30, 29], [35, 29], [35, 20]]);
    expect(forest.ok).toBe(true);
    expect(zoneAtPx(forest.w.x, forest.w.y)).toBe('forest');

    const shop = route(5, 'village', [[25, 29], [35, 29], [35, 12]]);
    expect(shop.ok).toBe(true);
    expect(zoneAtPx(shop.w.x, shop.w.y)).toBe('dark_forest_shop');

    const ruins = route(5, 'village', [[25, 29], [35, 29], [35, 21], [49, 21], [54, 21]]);
    expect(ruins.ok).toBe(false);
    expect(zoneAtPx(ruins.w.x, ruins.w.y)).toBe('forest');
  });

  it('lets a level 15 player reach the ruins and the ruins camp', () => {
    const r = route(15, 'village', [[25, 29], [35, 29], [35, 21], [49, 21], [54, 21], [57, 21], [57, 16]]);
    expect(r.ok).toBe(true);
    expect(zoneAtPx(r.w.x, r.w.y)).toBe('ruins_shop');
    expect(SHOPS.ruins_shop.plaza.x).toBeLessThanOrEqual(Math.floor(r.w.x / TILE));
  });

  it('does not let anyone walk through walls, water or the map border', () => {
    const w = start('village');
    expect(walkTo(w, 3 * TILE, 24 * TILE, 99)).toBe(false); // village pond
    const b = start('village_shop');
    expect(walkTo(b, 9 * TILE + 16, 18 * TILE, 99)).toBe(false); // shop building
    const e = start('village');
    expect(walkTo(e, 0, 0, 99)).toBe(false);
  });
});
