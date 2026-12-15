import {
  TILE, TILES, WORLD_W, WORLD_H, SHOPS, SIGNS, LABELS, regionAt, tileAt,
  type RegionId, type TileType,
} from '@shared/world';
import { CHESTS } from '@shared/chests';
import type { Npc } from '@shared/npcs';

export type Dir = 'up' | 'down' | 'left' | 'right';

interface Palette { ground: string; speck: string; accent: string; path: string; pathSpeck: string; blade: string }

const PALETTE: Record<RegionId, Palette> = {
  village: { ground: '#5cae35', speck: '#4a9128', accent: '#7ccb4d', path: '#d6b176', pathSpeck: '#b88f55', blade: '#3f8221' },
  training_grounds: { ground: '#b08a5a', speck: '#977240', accent: '#c8a572', path: '#d2ba90', pathSpeck: '#b39a6f', blade: '#8c9a3c' },
  forest: { ground: '#2c6a29', speck: '#23561f', accent: '#3d8636', path: '#8d7448', pathSpeck: '#745f3a', blade: '#1d4c1c' },
  ruins: { ground: '#8c887a', speck: '#77736a', accent: '#a09c8d', path: '#b6ae98', pathSpeck: '#9a9280', blade: '#5f7a4a' },
};

const FLOWER_COLORS = ['#ffd84a', '#ff7aa8', '#ffffff', '#9ec8ff', '#ff9a4a'];

function tileHash(x: number, y: number): number {
  let h = Math.imul(x + 7, 374761393) ^ Math.imul(y + 13, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

type Ctx = CanvasRenderingContext2D;
const R = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

const WATERISH: ReadonlySet<TileType> = new Set<TileType>(['water']);
const is = (tx: number, ty: number, set: ReadonlySet<TileType> | TileType) => {
  const t = tileAt(tx, ty);
  if (!t) return false;
  return typeof set === 'string' ? t === set : set.has(t);
};
const ROADISH: ReadonlySet<TileType> = new Set<TileType>(['path', 'cobble', 'bridge']);

/** Objects that rise above their own tile. They are painted after all ground so they overlap it. */
const TALL: ReadonlySet<TileType> = new Set<TileType>([
  'tree', 'well', 'statue', 'pillar', 'lantern', 'torch', 'banner', 'sign', 'bush',
]);

/** Tiles with an animation or light, drawn every frame on top of the cached terrain. */
const ANIM_TYPES: ReadonlySet<TileType> = new Set<TileType>(['water', 'campfire', 'torch', 'lantern']);

function drawGround(c: Ctx, p: Palette, h: number, sx: number, sy: number, region: RegionId) {
  R(c, p.ground, sx, sy, TILE, TILE);
  // mottled patches so large fields don't look flat
  if (h % 5 === 0) R(c, p.speck, sx + ((h >>> 3) % 16), sy + ((h >>> 7) % 16), 14, 10);
  if (h % 7 === 0) R(c, p.accent, sx + ((h >>> 5) % 14), sy + ((h >>> 9) % 14), 12, 9);
  c.fillStyle = p.speck;
  for (let i = 0; i < 3; i++) {
    const v = (h >>> (i * 5)) & 31;
    c.fillRect(sx + (v % 7) * 4 + 2, sy + ((v >> 1) % 7) * 4 + 2, 3, 3);
  }
  c.fillStyle = p.accent;
  const v = (h >>> 17) & 31;
  c.fillRect(sx + (v % 6) * 5 + 1, sy + ((v >> 2) % 6) * 5 + 1, 2, 2);
  if (region === 'village' || region === 'forest') {
    // tiny grass blades
    c.fillStyle = p.blade;
    for (let i = 0; i < 2; i++) {
      const bv = (h >>> (11 + i * 4)) & 63;
      c.fillRect(sx + 2 + (bv % 13) * 2, sy + 4 + ((bv >> 3) % 6) * 4, 1, 4);
    }
  } else if (region === 'training_grounds') {
    c.fillStyle = '#7d5f38';
    if (h % 4 === 0) c.fillRect(sx + (h >>> 4) % 24 + 3, sy + (h >>> 9) % 24 + 3, 4, 2); // pebble
  }
}

function drawFlower(c: Ctx, x: number, y: number, color: string) {
  R(c, '#2f7a2f', x + 1, y + 3, 1, 4);
  R(c, color, x, y, 3, 3);
  R(c, '#fff3a8', x + 1, y + 1, 1, 1);
}

function drawTree(c: Ctx, region: RegionId, h: number, sx: number, sy: number) {
  if (region === 'forest') {
    // Dark pine: stacked triangles
    R(c, '#4a2f18', sx + 13, sy + 18, 6, 13);
    R(c, '#2b1b0e', sx + 13, sy + 18, 2, 13);
    const g1 = h % 2 ? '#14401a' : '#12391a';
    const layers: Array<[number, number, number]> = [[-12, 12, 8], [-6, 18, 10], [0, 24, 12], [6, 28, 12]];
    for (const [dy, w, hh] of layers) {
      R(c, g1, sx + 16 - w / 2, sy + dy, w, hh);
      R(c, '#1d5a24', sx + 16 - w / 2 + 2, sy + dy, w - 4, hh - 4);
      R(c, '#2f7a33', sx + 16 - w / 4, sy + dy, w / 2 - 1, 3);
    }
    R(c, 'rgba(0,0,0,0.25)', sx + 4, sy + 26, 24, 5);
  } else if (region === 'ruins') {
    // Dead tree
    R(c, '#4d4030', sx + 14, sy + 6, 5, 25);
    R(c, '#2e261c', sx + 14, sy + 6, 2, 25);
    R(c, '#4d4030', sx + 6, sy + 4, 9, 3); R(c, '#4d4030', sx + 5, sy + 0, 3, 6);
    R(c, '#4d4030', sx + 18, sy + 9, 9, 3); R(c, '#4d4030', sx + 24, sy + 3, 3, 8);
    R(c, '#4d4030', sx + 10, sy - 5, 3, 10); R(c, '#4d4030', sx + 20, sy - 3, 3, 8);
    R(c, 'rgba(0,0,0,0.25)', sx + 7, sy + 28, 20, 4);
  } else {
    // Leafy round tree, a few apples
    R(c, '#6b4423', sx + 13, sy + 16, 6, 14);
    R(c, '#4a2e16', sx + 13, sy + 16, 2, 14);
    R(c, 'rgba(0,0,0,0.22)', sx + 3, sy + 27, 26, 5);
    R(c, '#1f5a1f', sx + 2, sy - 8, 28, 24);
    R(c, '#2c7a2c', sx + 5, sy - 11, 22, 20);
    R(c, '#3f9b3a', sx + 9, sy - 9, 12, 8);
    R(c, '#58b84c', sx + 11, sy - 8, 6, 3);
    if (h % 3 === 0) { R(c, '#d83b3b', sx + 8, sy + 2, 3, 3); R(c, '#d83b3b', sx + 20, sy - 2, 3, 3); R(c, '#d83b3b', sx + 15, sy + 8, 3, 3); }
  }
}

function drawRoof(c: Ctx, region: RegionId, sx: number, sy: number, tx: number, ty: number) {
  const [a, b, hi] = region === 'ruins' ? ['#6d6a62', '#55524b', '#8b877c']
    : region === 'forest' ? ['#2f6f5a', '#245646', '#4a9078']
    : ['#a63d2f', '#822e24', '#c9594a'];
  R(c, a, sx, sy, TILE, TILE);
  for (let r = 0; r < 4; r++) {
    R(c, b, sx, sy + r * 8 + 6, TILE, 2);
    const off = (r % 2) * 8;
    for (let x = off; x < TILE; x += 16) R(c, b, sx + x, sy + r * 8, 2, 6);
  }
  R(c, hi, sx, sy, TILE, 3);
  R(c, 'rgba(0,0,0,0.25)', sx, sy + TILE - 4, TILE, 4);
  if (!is(tx - 1, ty, 'roof')) R(c, 'rgba(0,0,0,0.3)', sx, sy, 2, TILE);
  if (!is(tx + 1, ty, 'roof')) R(c, 'rgba(0,0,0,0.3)', sx + TILE - 2, sy, 2, TILE);
}

function drawWall(c: Ctx, region: RegionId, type: 'wall' | 'door', sx: number, sy: number, tx: number, ty: number) {
  const stone = region === 'ruins';
  R(c, stone ? '#9a9487' : '#a87b48', sx, sy, TILE, TILE);
  if (stone) {
    for (let r = 0; r < 4; r++) {
      R(c, '#6e6a5f', sx, sy + r * 8, TILE, 1);
      const off = (r % 2) * 8;
      for (let x = off; x < TILE; x += 16) R(c, '#6e6a5f', sx + x, sy + r * 8, 1, 8);
    }
  } else {
    R(c, '#7d5430', sx + 8, sy, 2, TILE); R(c, '#7d5430', sx + 20, sy, 2, TILE);
    R(c, '#c49a63', sx + 1, sy, 1, TILE); R(c, '#c49a63', sx + 13, sy, 1, TILE); R(c, '#c49a63', sx + 25, sy, 1, TILE);
  }
  R(c, 'rgba(0,0,0,0.25)', sx, sy, TILE, 3); // eave shadow
  R(c, '#6e6e6e', sx, sy + TILE - 4, TILE, 4); // foundation
  R(c, '#8a8a8a', sx, sy + TILE - 4, TILE, 1);
  if (type === 'door') {
    R(c, '#2e1a0b', sx + 4, sy + 2, 24, 30);
    R(c, '#5a3517', sx + 6, sy + 4, 20, 28);
    R(c, '#3f2410', sx + 15, sy + 4, 2, 28);
    R(c, '#ffd24a', sx + 20, sy + 17, 3, 3);
    R(c, '#c9a227', sx + 6, sy + 8, 20, 2); R(c, '#c9a227', sx + 6, sy + 22, 20, 2);
    R(c, '#8a8a8a', sx + 2, sy + TILE - 2, 28, 2); // step
  } else if ((tx + ty) % 2 === 0 && !is(tx - 1, ty, 'door') && !is(tx + 1, ty, 'door')) {
    // Warm glowing window
    R(c, '#3e2711', sx + 8, sy + 7, 16, 14);
    R(c, '#ffd27a', sx + 10, sy + 9, 12, 10);
    R(c, '#fff0b8', sx + 10, sy + 9, 12, 3);
    R(c, '#3e2711', sx + 15, sy + 9, 2, 10); R(c, '#3e2711', sx + 10, sy + 13, 12, 2);
    R(c, '#7d5430', sx + 6, sy + 21, 20, 3); // sill
  }
}

/** Draws a tile's ground layer, or (for tall things) just the ground beneath them. */
function drawBase(c: Ctx, type: TileType, tx: number, ty: number, sx: number, sy: number) {
  const region = regionAt(tx, ty) ?? 'village';
  const p = PALETTE[region];
  const h = tileHash(tx, ty);

  switch (type) {
    case 'path': {
      R(c, p.path, sx, sy, TILE, TILE);
      c.fillStyle = p.pathSpeck;
      for (let i = 0; i < 4; i++) {
        const v = (h >>> (i * 5)) & 31;
        c.fillRect(sx + (v % 7) * 4 + 1, sy + ((v >> 1) % 7) * 4 + 3, 4, 2);
      }
      R(c, 'rgba(255,255,255,0.12)', sx + ((h >>> 4) % 20), sy + ((h >>> 8) % 20), 5, 2);
      // ragged grassy edges
      const g = PALETTE[region].ground, gs = PALETTE[region].blade;
      const edge = (nx: number, ny: number) => !is(nx, ny, ROADISH) && !is(nx, ny, 'water') && tileAt(nx, ny) !== null;
      if (edge(tx, ty - 1)) { R(c, g, sx, sy, TILE, 3); R(c, gs, sx, sy + 3, TILE, 1); for (let x = 2; x < TILE; x += 5) R(c, g, sx + x, sy + 3, 2, 2); }
      if (edge(tx, ty + 1)) { R(c, g, sx, sy + TILE - 3, TILE, 3); R(c, gs, sx, sy + TILE - 4, TILE, 1); for (let x = 3; x < TILE; x += 5) R(c, g, sx + x, sy + TILE - 5, 2, 2); }
      if (edge(tx - 1, ty)) { R(c, g, sx, sy, 3, TILE); R(c, gs, sx + 3, sy, 1, TILE); }
      if (edge(tx + 1, ty)) { R(c, g, sx + TILE - 3, sy, 3, TILE); R(c, gs, sx + TILE - 4, sy, 1, TILE); }
      return;
    }
    case 'cobble': {
      R(c, '#7c7869', sx, sy, TILE, TILE);
      const stones = [[1, 1, 14, 9], [17, 1, 14, 9], [1, 12, 9, 9], [12, 12, 19, 9], [1, 23, 17, 8], [20, 23, 11, 8]];
      for (const [x, y, w, hh] of stones) {
        R(c, '#a9a493', sx + x, sy + y, w, hh);
        R(c, '#c4bfae', sx + x, sy + y, w, 2);
        R(c, '#8a8575', sx + x, sy + y + hh - 2, w, 2);
      }
      if (h % 6 === 0) R(c, '#5f7a4a', sx + (h >>> 3) % 20, sy + (h >>> 6) % 20, 6, 3);
      return;
    }
    case 'sand': {
      R(c, '#e3cb8e', sx, sy, TILE, TILE);
      c.fillStyle = '#cfb577';
      for (let i = 0; i < 4; i++) { const v = (h >>> (i * 4)) & 31; c.fillRect(sx + (v % 8) * 4, sy + ((v >> 2) % 8) * 4, 3, 2); }
      R(c, '#f2e1ac', sx + ((h >>> 5) % 22), sy + ((h >>> 9) % 22), 5, 2);
      return;
    }
    case 'water': {
      const deep = (h >>> 6) % 3 === 0;
      R(c, deep ? '#245fb8' : '#2b6fcf', sx, sy, TILE, TILE);
      R(c, '#3a82e0', sx + ((h >>> 3) % 18), sy + ((h >>> 9) % 20), 9, 3);
      R(c, '#1f4f9a', sx + ((h >>> 5) % 18), sy + ((h >>> 12) % 20), 7, 2);
      // shorelines against land
      const land = (nx: number, ny: number) => !is(nx, ny, WATERISH) && !is(nx, ny, 'bridge') && tileAt(nx, ny) !== null;
      const edge = (x: number, y: number, w: number, hh: number) => { R(c, '#d9c386', x, y, w, hh); };
      const foam = (x: number, y: number, w: number, hh: number) => { R(c, '#e9f4ff', x, y, w, hh); };
      if (land(tx, ty - 1)) { foam(sx, sy + 4, TILE, 2); edge(sx, sy, TILE, 4); }
      if (land(tx, ty + 1)) { foam(sx, sy + TILE - 6, TILE, 2); edge(sx, sy + TILE - 4, TILE, 4); }
      if (land(tx - 1, ty)) { foam(sx + 4, sy, 2, TILE); edge(sx, sy, 4, TILE); }
      if (land(tx + 1, ty)) { foam(sx + TILE - 6, sy, 2, TILE); edge(sx + TILE - 4, sy, 4, TILE); }
      return;
    }
    case 'bridge': {
      R(c, '#2b6fcf', sx, sy, TILE, TILE);
      // Which way does the river run? Look past the bridge planks to find the water.
      const beyond = (dx: number, dy: number) => {
        let x = tx + dx, y = ty + dy;
        while (is(x, y, 'bridge')) { x += dx; y += dy; }
        return is(x, y, WATERISH);
      };
      const eastWest = beyond(0, -1) || beyond(0, 1); // water above/below => you walk east-west across it
      R(c, 'rgba(0,0,0,0.3)', sx, sy + 3, TILE, TILE);
      R(c, '#9a6a37', sx, sy, TILE, TILE);
      if (eastWest) {
        for (let x = 0; x < TILE; x += 8) { R(c, '#7b5128', sx + x, sy, 1, TILE); R(c, '#b98350', sx + x + 1, sy, 1, TILE); }
        if (!is(tx, ty - 1, 'bridge')) { R(c, '#5c3a1b', sx, sy, TILE, 5); R(c, '#8a5a2c', sx, sy + 1, TILE, 2); R(c, '#3f2810', sx + 2, sy - 2, 4, 9); R(c, '#3f2810', sx + 26, sy - 2, 4, 9); }
        if (!is(tx, ty + 1, 'bridge')) { R(c, '#5c3a1b', sx, sy + TILE - 5, TILE, 5); R(c, '#8a5a2c', sx, sy + TILE - 5, TILE, 2); R(c, '#3f2810', sx + 2, sy + TILE - 7, 4, 9); R(c, '#3f2810', sx + 26, sy + TILE - 7, 4, 9); }
      } else {
        for (let y = 0; y < TILE; y += 8) { R(c, '#7b5128', sx, sy + y, TILE, 1); R(c, '#b98350', sx, sy + y + 1, TILE, 1); }
        if (!is(tx - 1, ty, 'bridge')) { R(c, '#5c3a1b', sx, sy, 5, TILE); R(c, '#8a5a2c', sx + 1, sy, 2, TILE); }
        if (!is(tx + 1, ty, 'bridge')) { R(c, '#5c3a1b', sx + TILE - 5, sy, 5, TILE); R(c, '#8a5a2c', sx + TILE - 5, sy, 2, TILE); }
      }
      return;
    }
    case 'floor': {
      R(c, p.ground, sx, sy, TILE, TILE);
      R(c, 'rgba(0,0,0,0.07)', sx, sy, TILE, 1); R(c, 'rgba(0,0,0,0.07)', sx, sy, 1, TILE);
      R(c, 'rgba(255,255,255,0.08)', sx + 1, sy + 1, TILE - 1, 1);
      if ((tx + ty) % 2 === 0) R(c, 'rgba(0,0,0,0.05)', sx, sy, TILE, TILE);
      if (h % 7 === 0) { // crack
        R(c, '#615d52', sx + 6, sy + 8, 2, 2); R(c, '#615d52', sx + 8, sy + 10, 2, 2); R(c, '#615d52', sx + 10, sy + 12, 2, 2); R(c, '#615d52', sx + 12, sy + 12, 6, 2);
      }
      if (h % 5 === 0) R(c, '#62804d', sx + ((h >>> 3) % 18), sy + ((h >>> 6) % 18), 7, 4);
      if (h % 11 === 0) R(c, '#7c7869', sx + 14, sy + 18, 5, 4);
      return;
    }
    case 'roof': drawRoof(c, region, sx, sy, tx, ty); return;
    case 'wall': case 'door': drawWall(c, region, type, sx, sy, tx, ty); return;
    case 'crop': {
      R(c, '#6b4a2a', sx, sy, TILE, TILE);
      for (let r = 0; r < 4; r++) R(c, '#563a20', sx, sy + r * 8 + 5, TILE, 3);
      for (let r = 0; r < 4; r++) {
        for (let x = 2; x < TILE; x += 6) {
          const ripe = ((h >>> (x % 7)) & 1) === 1;
          R(c, '#3f8a2a', sx + x, sy + r * 8, 2, 6);
          R(c, ripe ? '#e8c14a' : '#6fc04a', sx + x - 1, sy + r * 8 - 1, 4, 3);
        }
      }
      return;
    }
    case 'flowers': {
      drawGround(c, p, h, sx, sy, region);
      for (let i = 0; i < 4; i++) {
        const v = (h >>> (i * 4)) & 63;
        drawFlower(c, sx + 3 + (v % 8) * 3, sy + 3 + ((v >> 3) % 7) * 3, FLOWER_COLORS[(h >>> (i * 3)) % FLOWER_COLORS.length]);
      }
      return;
    }
    case 'tallgrass': {
      drawGround(c, p, h, sx, sy, region);
      for (let i = 0; i < 7; i++) {
        const v = (h >>> (i * 3)) & 63;
        const bx = sx + 2 + (v % 14) * 2, by = sy + 8 + ((v >> 2) % 5) * 3;
        R(c, i % 2 ? p.blade : p.accent, bx, by - 6, 2, 10);
        R(c, p.accent, bx - 1, by - 8, 1, 3);
      }
      return;
    }
    case 'mushroom': {
      drawGround(c, p, h, sx, sy, region);
      const n = 1 + (h % 3);
      for (let i = 0; i < n; i++) {
        const mx = sx + 5 + i * 9 + ((h >>> i) % 3), my = sy + 10 + ((h >>> (i + 3)) % 8);
        R(c, '#efe4cf', mx + 2, my + 4, 3, 5);
        const red = (h + i) % 2 === 0;
        R(c, red ? '#d1342f' : '#b57a3c', mx - 1, my, 9, 5);
        R(c, red ? '#e8584f' : '#cf9455', mx, my, 5, 2);
        if (red) { R(c, '#fff', mx + 1, my + 1, 2, 2); R(c, '#fff', mx + 5, my + 2, 2, 2); }
      }
      return;
    }
    case 'stump': {
      drawGround(c, p, h, sx, sy, region);
      R(c, 'rgba(0,0,0,0.25)', sx + 5, sy + 24, 22, 5);
      R(c, '#5a3a1b', sx + 7, sy + 12, 18, 14);
      R(c, '#7b5128', sx + 7, sy + 12, 5, 14);
      R(c, '#d9b27a', sx + 7, sy + 8, 18, 7);
      R(c, '#b98a50', sx + 11, sy + 10, 10, 3);
      R(c, '#d9b27a', sx + 14, sy + 11, 4, 1);
      return;
    }
    case 'rock': {
      drawGround(c, p, h, sx, sy, region);
      R(c, 'rgba(0,0,0,0.25)', sx + 2, sy + 24, 28, 6);
      R(c, '#5c5c5c', sx + 3, sy + 14, 26, 14);
      R(c, '#7d7d7d', sx + 4, sy + 8, 24, 16);
      R(c, '#9d9d9d', sx + 8, sy + 8, 12, 6);
      R(c, '#b8b8b8', sx + 10, sy + 9, 5, 2);
      if (region === 'forest' || region === 'village') R(c, '#5f8f46', sx + 6, sy + 8, 9, 3);
      return;
    }
    case 'sign': {
      drawGround(c, p, h, sx, sy, region);
      return;
    }
    case 'fence': {
      drawGround(c, p, h, sx, sy, region);
      const l = is(tx - 1, ty, 'fence'), r = is(tx + 1, ty, 'fence'), u = is(tx, ty - 1, 'fence'), d = is(tx, ty + 1, 'fence');
      R(c, 'rgba(0,0,0,0.2)', sx, sy + 24, TILE, 4);
      if (l || r || !(u || d)) {
        const x0 = l ? 0 : 4, x1 = r ? TILE : TILE - 4;
        R(c, '#7b5128', x0 + sx, sy + 12, x1 - x0, 4); R(c, '#a8733a', x0 + sx, sy + 12, x1 - x0, 1);
        R(c, '#7b5128', x0 + sx, sy + 20, x1 - x0, 4); R(c, '#a8733a', x0 + sx, sy + 20, x1 - x0, 1);
      }
      if (u || d) {
        R(c, '#7b5128', sx + 14, sy, 4, TILE); R(c, '#a8733a', sx + 14, sy, 1, TILE);
      }
      R(c, '#5c3a1b', sx + 12, sy + 8, 8, 20); R(c, '#8a5a2c', sx + 12, sy + 8, 2, 20); R(c, '#c49a63', sx + 12, sy + 6, 8, 3);
      return;
    }
    case 'crate': {
      drawGround(c, p, h, sx, sy, region);
      R(c, 'rgba(0,0,0,0.25)', sx + 4, sy + 26, 26, 4);
      R(c, '#a8733a', sx + 5, sy + 8, 22, 20);
      R(c, '#7b5128', sx + 5, sy + 8, 22, 3); R(c, '#7b5128', sx + 5, sy + 25, 22, 3);
      R(c, '#7b5128', sx + 5, sy + 8, 3, 20); R(c, '#7b5128', sx + 24, sy + 8, 3, 20);
      R(c, '#7b5128', sx + 8, sy + 16, 16, 3);
      R(c, '#c9955a', sx + 9, sy + 12, 14, 2);
      return;
    }
    case 'barrel': {
      drawGround(c, p, h, sx, sy, region);
      R(c, 'rgba(0,0,0,0.25)', sx + 5, sy + 26, 22, 4);
      R(c, '#7b5128', sx + 7, sy + 6, 18, 22); R(c, '#a8733a', sx + 5, sy + 10, 22, 14); R(c, '#c9955a', sx + 8, sy + 10, 4, 14);
      R(c, '#4b4b55', sx + 5, sy + 11, 22, 2); R(c, '#4b4b55', sx + 5, sy + 21, 22, 2);
      R(c, '#d6b078', sx + 8, sy + 6, 16, 4);
      return;
    }
    case 'campfire': {
      drawGround(c, p, h, sx, sy, region);
      R(c, 'rgba(0,0,0,0.3)', sx + 4, sy + 24, 24, 5);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; R(c, '#7d7d7d', sx + 16 + Math.round(Math.cos(a) * 10) - 2, sy + 20 + Math.round(Math.sin(a) * 6) - 2, 4, 4); }
      R(c, '#5c3a1b', sx + 8, sy + 20, 16, 4); R(c, '#7b5128', sx + 10, sy + 17, 12, 4);
      R(c, '#222', sx + 12, sy + 20, 8, 3);
      return;
    }
    case 'grave': {
      drawGround(c, p, h, sx, sy, region);
      R(c, '#6b5a43', sx + 6, sy + 22, 20, 6);
      R(c, 'rgba(0,0,0,0.25)', sx + 4, sy + 26, 24, 4);
      R(c, '#8d8d8d', sx + 9, sy + 6, 14, 20); R(c, '#b0b0b0', sx + 9, sy + 6, 14, 3); R(c, '#6a6a6a', sx + 9, sy + 23, 14, 3);
      R(c, '#555', sx + 15, sy + 10, 2, 9); R(c, '#555', sx + 12, sy + 13, 8, 2);
      if (h % 2) R(c, '#5f8f46', sx + 9, sy + 20, 6, 3);
      return;
    }
    case 'bones': {
      drawGround(c, p, h, sx, sy, region);
      const ox = (h >>> 3) % 8, oy = (h >>> 6) % 8;
      R(c, '#e8e2d0', sx + 6 + ox, sy + 12 + oy, 10, 3); R(c, '#e8e2d0', sx + 5 + ox, sy + 10 + oy, 3, 3); R(c, '#e8e2d0', sx + 14 + ox, sy + 15 + oy, 3, 3);
      if (h % 3 === 0) { R(c, '#e8e2d0', sx + 18, sy + 6, 8, 7); R(c, '#2e2e2e', sx + 20, sy + 8, 2, 3); R(c, '#2e2e2e', sx + 23, sy + 8, 2, 3); }
      return;
    }
    case 'chest': { drawGround(c, p, h, sx, sy, region); return; }
    default:
      // grass, dirt, and every tall object's ground
      drawGround(c, p, h, sx, sy, region);
  }
}

/** Draws the part of a tall object that rises above its ground. */
function drawObject(c: Ctx, type: TileType, tx: number, ty: number, sx: number, sy: number) {
  const region = regionAt(tx, ty) ?? 'village';
  const h = tileHash(tx, ty);
  switch (type) {
    case 'tree': drawTree(c, region, h, sx, sy); return;
    case 'bush': {
      R(c, 'rgba(0,0,0,0.25)', sx + 3, sy + 24, 26, 6);
      R(c, '#1f5a1f', sx + 3, sy + 10, 26, 18); R(c, '#2c7a2c', sx + 6, sy + 6, 20, 18); R(c, '#3f9b3a', sx + 9, sy + 7, 10, 7);
      R(c, '#58b84c', sx + 11, sy + 8, 4, 2);
      if (h % 2 === 0) { R(c, '#d83b6b', sx + 8, sy + 16, 3, 3); R(c, '#d83b6b', sx + 19, sy + 12, 3, 3); R(c, '#d83b6b', sx + 15, sy + 20, 3, 3); }
      return;
    }
    case 'pillar': {
      const broken = h % 3 === 0;
      R(c, 'rgba(0,0,0,0.25)', sx + 3, sy + 26, 26, 5);
      R(c, '#9c9585', sx + 5, sy + 26, 22, 5);
      R(c, '#b3ac9b', sx + 6, sy + 26, 20, 2);
      if (broken) {
        R(c, '#cfc8b8', sx + 8, sy + 14, 16, 13); R(c, '#e6e0d2', sx + 8, sy + 14, 5, 13);
        R(c, '#cfc8b8', sx + 10, sy + 10, 6, 5); R(c, '#9c9585', sx + 20, sy + 24, 7, 4); // rubble
      } else {
        R(c, '#cfc8b8', sx + 8, sy + 6, 16, 21); R(c, '#e6e0d2', sx + 8, sy + 6, 5, 21); R(c, '#a8a191', sx + 20, sy + 6, 4, 21);
        for (let y = 10; y < 26; y += 6) R(c, '#a8a191', sx + 8, sy + y, 16, 1);
        R(c, '#e6e0d2', sx + 5, sy + 2, 22, 6); R(c, '#b3ac9b', sx + 5, sy + 6, 22, 2);
      }
      if (h % 2) R(c, '#62804d', sx + 8, sy + 20, 7, 6);
      return;
    }
    case 'statue': {
      R(c, 'rgba(0,0,0,0.25)', sx + 3, sy + 26, 26, 5);
      R(c, '#8f8a7c', sx + 6, sy + 22, 20, 8); R(c, '#aaa593', sx + 6, sy + 22, 20, 2);
      // knight figure
      R(c, '#b9b4a3', sx + 11, sy + 4, 10, 8); R(c, '#9a9585', sx + 11, sy + 4, 3, 8); R(c, '#cfcabb', sx + 12, sy + 2, 8, 3);
      R(c, '#b9b4a3', sx + 9, sy + 12, 14, 11); R(c, '#9a9585', sx + 9, sy + 12, 4, 11);
      R(c, '#d0cbbb', sx + 22, sy - 4, 3, 22); R(c, '#e8e3d3', sx + 22, sy - 4, 1, 22); R(c, '#8f8a7c', sx + 19, sy + 8, 9, 2);
      if (region === 'ruins') R(c, '#62804d', sx + 8, sy + 22, 8, 4);
      return;
    }
    case 'well': {
      R(c, 'rgba(0,0,0,0.3)', sx + 2, sy + 26, 28, 5);
      R(c, '#7e7e7e', sx + 4, sy + 14, 24, 15); R(c, '#a3a3a3', sx + 4, sy + 14, 24, 4);
      for (let x = 6; x < 26; x += 6) R(c, '#6a6a6a', sx + x, sy + 18, 1, 9);
      R(c, '#1c4a8a', sx + 8, sy + 14, 16, 4); R(c, '#2f78d4', sx + 9, sy + 15, 14, 2);
      R(c, '#5c3a1b', sx + 5, sy - 4, 3, 20); R(c, '#5c3a1b', sx + 24, sy - 4, 3, 20);
      R(c, '#a63d2f', sx + 1, sy - 10, 30, 7); R(c, '#c9594a', sx + 4, sy - 13, 24, 4); R(c, '#822e24', sx + 1, sy - 5, 30, 2);
      R(c, '#8b6a3c', sx + 15, sy - 3, 2, 12); R(c, '#6b4423', sx + 13, sy + 8, 6, 5);
      return;
    }
    case 'lantern': {
      R(c, 'rgba(0,0,0,0.25)', sx + 8, sy + 27, 16, 4);
      R(c, '#3a3a44', sx + 14, sy + 8, 4, 21); R(c, '#2a2a33', sx + 11, sy + 27, 10, 3);
      R(c, '#3a3a44', sx + 10, sy + 1, 12, 3); R(c, '#3a3a44', sx + 10, sy + 14, 12, 2);
      R(c, '#ffd05a', sx + 12, sy + 4, 8, 10); R(c, '#fff0b0', sx + 14, sy + 6, 4, 5);
      return;
    }
    case 'torch': {
      R(c, 'rgba(0,0,0,0.25)', sx + 9, sy + 27, 14, 4);
      R(c, '#5c3a1b', sx + 14, sy + 10, 4, 19); R(c, '#7b5128', sx + 14, sy + 10, 1, 19);
      R(c, '#3a3a44', sx + 11, sy + 8, 10, 4); R(c, '#2a2a33', sx + 11, sy + 8, 10, 1);
      return;
    }
    case 'banner': {
      R(c, 'rgba(0,0,0,0.25)', sx + 8, sy + 27, 16, 4);
      R(c, '#5c3a1b', sx + 14, sy - 8, 3, 37); R(c, '#c9a227', sx + 13, sy - 10, 5, 3);
      R(c, '#b53a3a', sx + 17, sy - 6, 11, 18); R(c, '#e05a5a', sx + 17, sy - 6, 11, 3); R(c, '#7e2222', sx + 17, sy + 10, 11, 2);
      R(c, '#ffd24a', sx + 20, sy, 5, 5); R(c, '#b53a3a', sx + 22, sy + 1, 1, 3);
      return;
    }
    case 'sign': {
      R(c, 'rgba(0,0,0,0.25)', sx + 6, sy + 27, 20, 4);
      R(c, '#6b4423', sx + 14, sy + 14, 4, 16);
      R(c, '#c99a5b', sx + 4, sy + 6, 24, 12); R(c, '#e0b87a', sx + 4, sy + 6, 24, 2); R(c, '#8a6030', sx + 4, sy + 16, 24, 2);
      R(c, '#6b4423', sx + 7, sy + 10, 14, 1); R(c, '#6b4423', sx + 7, sy + 13, 10, 1);
      return;
    }
  }
}

let staticCanvas: HTMLCanvasElement | null = null;

/** The whole world's terrain, painted once. Animated bits are layered on top each frame. */
export function getTerrain(): HTMLCanvasElement {
  if (staticCanvas) return staticCanvas;
  const cv = document.createElement('canvas');
  cv.width = WORLD_W * TILE;
  cv.height = WORLD_H * TILE;
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  for (let ty = 0; ty < WORLD_H; ty++) {
    for (let tx = 0; tx < WORLD_W; tx++) drawBase(c, TILES[ty][tx], tx, ty, tx * TILE, ty * TILE);
  }
  for (let ty = 0; ty < WORLD_H; ty++) {
    for (let tx = 0; tx < WORLD_W; tx++) {
      const t = TILES[ty][tx];
      if (TALL.has(t)) drawObject(c, t, tx, ty, tx * TILE, ty * TILE);
    }
  }
  // Shop and zone labels live in the map itself
  c.font = '8px "Press Start 2P", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
    const b = SHOPS[id].building;
    outlinedText(c, SHOPS[id].label, Math.round((b.x + b.w / 2) * TILE), Math.round(b.y * TILE - 8), '#ffd700');
  }
  for (const s of SIGNS) outlinedText(c, s.text, Math.round((s.x + 0.5) * TILE), Math.round(s.y * TILE - 6));
  for (const l of LABELS) outlinedText(c, l.text, Math.round((l.x + 0.5) * TILE), Math.round(l.y * TILE - 8), '#f2e6c9');
  staticCanvas = cv;
  return cv;
}

function outlinedText(ctx: Ctx, text: string, x: number, y: number, fill = '#fff') {
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
export { outlinedText };

// --- Animated overlays ------------------------------------------------------

interface Anim { x: number; y: number; type: TileType }
const ANIMS: Anim[] = [];
const LIGHTS: Array<{ x: number; y: number; r: number; color: string }> = [];
for (let y = 0; y < WORLD_H; y++) {
  for (let x = 0; x < WORLD_W; x++) {
    const t = TILES[y][x];
    if (ANIM_TYPES.has(t)) ANIMS.push({ x, y, type: t });
    if (t === 'torch') LIGHTS.push({ x: x * TILE + 16, y: y * TILE + 8, r: 90, color: '255,170,70' });
    if (t === 'lantern') LIGHTS.push({ x: x * TILE + 16, y: y * TILE + 9, r: 80, color: '255,215,120' });
    if (t === 'campfire') LIGHTS.push({ x: x * TILE + 16, y: y * TILE + 18, r: 120, color: '255,140,50' });
  }
}

function drawFlame(c: Ctx, cx: number, by: number, time: number, seed: number, scale = 1) {
  const f = Math.floor(time / 90 + seed) % 3;
  const w = (8 + f) * scale, h = (12 + (f === 1 ? 3 : 0)) * scale;
  R(c, '#ff7a1a', cx - w / 2, by - h, w, h);
  R(c, '#ffb62e', cx - w / 3, by - h * 0.75, w * 0.66, h * 0.7);
  R(c, '#fff2a8', cx - w / 6, by - h * 0.5, w * 0.33, h * 0.4);
  if (f !== 1) R(c, '#ff7a1a', cx - 1, by - h - 3 * scale, 2 * scale, 4 * scale);
}

export function drawAnimated(c: Ctx, camX: number, camY: number, viewW: number, viewH: number, time: number, openedChests: ReadonlySet<string>) {
  const x0 = camX - TILE, x1 = camX + viewW + TILE, y0 = camY - TILE * 2, y1 = camY + viewH + TILE;
  for (const a of ANIMS) {
    const px = a.x * TILE, py = a.y * TILE;
    if (px < x0 || px > x1 || py < y0 || py > y1) continue;
    const sx = Math.round(px - camX), sy = Math.round(py - camY);
    switch (a.type) {
      case 'water': {
        const off = Math.floor(Math.sin(time / 600 + a.x * 0.9 + a.y * 0.6) * 4);
        R(c, 'rgba(255,255,255,0.35)', sx + 8 + off, sy + 9, 9, 2);
        R(c, 'rgba(255,255,255,0.25)', sx + 16 - off, sy + 17, 8, 2);
        if ((a.x + a.y) % 4 === 0 && Math.floor(time / 700 + a.x) % 3 === 0) R(c, 'rgba(255,255,255,0.7)', sx + 20, sy + 6, 2, 2);
        break;
      }
      case 'campfire': drawFlame(c, sx + 16, sy + 20, time, a.x, 1.4); break;
      case 'torch': drawFlame(c, sx + 16, sy + 9, time, a.x + a.y, 0.9); break;
      case 'lantern': {
        const pulse = 0.12 + Math.sin(time / 400 + a.x) * 0.04;
        R(c, `rgba(255,220,120,${pulse})`, sx + 6, sy - 2, 20, 18);
        break;
      }
    }
  }
  for (const ch of CHESTS) {
    const px = ch.x * TILE, py = ch.y * TILE;
    if (px < x0 || px > x1 || py < y0 || py > y1) continue;
    drawChest(c, Math.round(px - camX), Math.round(py - camY), openedChests.has(ch.id), time, ch.x);
  }
}

function drawChest(c: Ctx, sx: number, sy: number, open: boolean, time: number, seed: number) {
  R(c, 'rgba(0,0,0,0.3)', sx + 4, sy + 25, 24, 5);
  R(c, '#5c3a1b', sx + 5, sy + 14, 22, 13); R(c, '#7b5128', sx + 5, sy + 14, 22, 3);
  R(c, '#c9a227', sx + 5, sy + 19, 22, 2); R(c, '#c9a227', sx + 5, sy + 14, 2, 13); R(c, '#c9a227', sx + 25, sy + 14, 2, 13);
  if (open) {
    R(c, '#3a2410', sx + 6, sy + 15, 20, 5);
    R(c, '#ffd24a', sx + 9, sy + 14, 14, 3); R(c, '#fff0a8', sx + 12, sy + 13, 4, 2);
    R(c, '#7b5128', sx + 5, sy + 4, 22, 5); R(c, '#5c3a1b', sx + 5, sy + 4, 22, 2);
  } else {
    R(c, '#8a5a2c', sx + 5, sy + 8, 22, 8); R(c, '#a8733a', sx + 7, sy + 8, 18, 3);
    R(c, '#c9a227', sx + 5, sy + 8, 22, 2); R(c, '#ffd24a', sx + 14, sy + 14, 4, 5); R(c, '#7a5a10', sx + 15, sy + 16, 2, 2);
    const tw = Math.floor(time / 300 + seed) % 4;
    const sp = [[8, 4], [22, 2], [26, 8], [3, 10]][tw];
    R(c, '#fff6b0', sx + sp[0], sy + sp[1], 2, 2);
    R(c, 'rgba(255,240,150,0.5)', sx + sp[0] - 1, sy + sp[1] + 2, 4, 1);
  }
}

// --- Day / night lighting ---------------------------------------------------

const DAY_MS = 8 * 60 * 1000;
const SESSION_START = Date.now() - DAY_MS * 0.03; // every visit begins in bright daylight

/** Position in the day cycle, 0 = noon, 0.5 = midnight. */
function dayPhase(): number {
  return (((Date.now() - SESSION_START) / DAY_MS) % 1 + 1) % 1;
}
/** 0 = bright day, 1 = deepest night. */
export function darknessAt(_now: number): number {
  const d = (1 - Math.cos(dayPhase() * Math.PI * 2)) / 2; // 0 at noon, 1 at midnight
  return Math.max(0, Math.min(1, (d - 0.62) / 0.3));
}
/** Strength of the orange sunset tint, 0..1. */
export function dusk(_now: number): number {
  const d = (1 - Math.cos(dayPhase() * Math.PI * 2)) / 2;
  return Math.max(0, 1 - Math.abs(d - 0.55) / 0.2);
}

let lightCanvas: HTMLCanvasElement | null = null;

export function drawLighting(
  c: Ctx, camX: number, camY: number, viewW: number, viewH: number, time: number,
  heroX: number, heroY: number, enabled: boolean,
) {
  if (!enabled) return;
  const dark = darknessAt(time);
  const dk = dusk(time);
  if (dk > 0.02) {
    c.fillStyle = `rgba(255,140,70,${0.1 * dk})`;
    c.fillRect(0, 0, viewW, viewH);
  }
  if (dark < 0.03) return;
  if (!lightCanvas) lightCanvas = document.createElement('canvas');
  const lc = lightCanvas;
  if (lc.width !== Math.ceil(viewW) || lc.height !== Math.ceil(viewH)) { lc.width = Math.ceil(viewW); lc.height = Math.ceil(viewH); }
  const l = lc.getContext('2d')!;
  l.globalCompositeOperation = 'source-over';
  l.clearRect(0, 0, lc.width, lc.height);
  l.fillStyle = `rgba(8,12,44,${0.62 * dark})`;
  l.fillRect(0, 0, lc.width, lc.height);
  l.globalCompositeOperation = 'destination-out';
  const hole = (x: number, y: number, r: number, strength: number) => {
    const g = l.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g;
    l.fillRect(x - r, y - r, r * 2, r * 2);
  };
  hole(heroX - camX, heroY - camY, 70, 0.55 * dark + 0.1);
  for (const li of LIGHTS) {
    const sx = li.x - camX, sy = li.y - camY;
    if (sx < -140 || sx > viewW + 140 || sy < -140 || sy > viewH + 140) continue;
    const flick = 1 + Math.sin(time / 120 + li.x) * 0.05;
    hole(sx, sy, li.r * flick, 0.95 * dark);
  }
  c.drawImage(lc, 0, 0);
  // warm glow on top of each light
  c.globalCompositeOperation = 'lighter';
  for (const li of LIGHTS) {
    const sx = li.x - camX, sy = li.y - camY;
    if (sx < -140 || sx > viewW + 140 || sy < -140 || sy > viewH + 140) continue;
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, li.r * 0.8);
    g.addColorStop(0, `rgba(${li.color},${0.28 * dark})`);
    g.addColorStop(1, `rgba(${li.color},0)`);
    c.fillStyle = g;
    c.fillRect(sx - li.r, sy - li.r, li.r * 2, li.r * 2);
  }
  c.globalCompositeOperation = 'source-over';
}

// --- Ambient particles ------------------------------------------------------

interface Particle { x: number; y: number; vx: number; vy: number; phase: number; kind: 'firefly' | 'leaf' | 'dust' | 'butterfly'; hue: number }
let particles: Particle[] | null = null;
let lastParticleTime = 0;

function seedParticles(): Particle[] {
  const out: Particle[] = [];
  let s = 12345;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const spawn = (kind: Particle['kind'], count: number, rx: number, ry: number, rw: number, rh: number) => {
    for (let i = 0; i < count; i++) out.push({
      kind, x: (rx + rnd() * rw) * TILE, y: (ry + rnd() * rh) * TILE,
      vx: (rnd() - 0.5) * 14, vy: kind === 'leaf' ? 8 + rnd() * 10 : (rnd() - 0.5) * 10, phase: rnd() * 10, hue: rnd(),
    });
  };
  // Fireflies and leaves drift through the Dark Forest, butterflies over the village meadows,
  // and dust motes over the training yard and the ruins.
  spawn('firefly', 90, 46, 2, 42, 76);
  spawn('leaf', 60, 46, 2, 42, 76);
  spawn('leaf', 22, 2, 22, 40, 56);
  spawn('butterfly', 26, 2, 22, 40, 56);
  spawn('butterfly', 8, 2, 2, 40, 18);
  spawn('dust', 90, 90, 2, 28, 76);
  spawn('dust', 24, 2, 2, 42, 18);
  return out;
}

export function drawAmbient(c: Ctx, camX: number, camY: number, viewW: number, viewH: number, time: number, darkness: number) {
  if (!particles) particles = seedParticles();
  const dt = Math.min(0.1, Math.max(0, (time - lastParticleTime) / 1000));
  lastParticleTime = time;
  const W = WORLD_W * TILE, H = WORLD_H * TILE;
  for (const p of particles) {
    p.phase += dt;
    const wob = Math.sin(p.phase * (p.kind === 'butterfly' ? 3 : 1.2));
    p.x += (p.vx + (p.kind === 'leaf' ? wob * 16 : wob * 6)) * dt;
    p.y += (p.vy + (p.kind === 'butterfly' ? Math.cos(p.phase * 2) * 10 : 0)) * dt;
    if (p.x < 0) p.x += W; if (p.x > W) p.x -= W;
    if (p.y > H) p.y -= H; if (p.y < 0) p.y += H;
    const sx = p.x - camX, sy = p.y - camY;
    if (sx < -8 || sx > viewW + 8 || sy < -8 || sy > viewH + 8) continue;
    const ix = Math.round(sx), iy = Math.round(sy);
    switch (p.kind) {
      case 'firefly': {
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(p.phase * 2.2)) * (0.45 + 0.55 * darkness);
        c.fillStyle = `rgba(255,236,130,${0.18 * a})`; c.fillRect(ix - 4, iy - 4, 9, 9);
        c.fillStyle = `rgba(255,246,170,${a})`; c.fillRect(ix - 1, iy - 1, 3, 3);
        break;
      }
      case 'leaf':
        c.fillStyle = p.hue > 0.5 ? '#8fb83a' : '#d9a23a';
        c.fillRect(ix, iy, 3, 2);
        if (Math.floor(p.phase * 4) % 2) c.fillRect(ix + 1, iy + 1, 2, 1);
        break;
      case 'dust':
        c.fillStyle = 'rgba(210,205,190,0.35)'; c.fillRect(ix, iy, 2, 2);
        break;
      case 'butterfly': {
        if (darkness > 0.5) break;
        const flap = Math.floor(p.phase * 8) % 2;
        c.fillStyle = p.hue > 0.5 ? '#ff8ad0' : '#ffe14a';
        c.fillRect(ix - 2, iy - (flap ? 2 : 0), 2, 3); c.fillRect(ix + 1, iy - (flap ? 2 : 0), 2, 3);
        c.fillStyle = '#333'; c.fillRect(ix, iy, 1, 3);
        break;
      }
    }
  }
}

// --- Characters -------------------------------------------------------------

const HERO_COLORS: Record<string, { body: string; trim: string }> = {
  warrior: { body: '#b53a3a', trim: '#7e2222' },
  mage: { body: '#6a4fc4', trim: '#43307f' },
  archer: { body: '#3c9a57', trim: '#256b3a' },
  rogue: { body: '#555a66', trim: '#33363e' },
};

function drawPerson(
  ctx: Ctx, cx: number, cy: number, dir: Dir, moving: boolean, time: number,
  body: string, trim: string, hair: string, skin = '#f0c9a0',
) {
  const x = Math.round(cx), y = Math.round(cy);
  const step = moving ? Math.floor(time / 120) % 2 : 0;
  const bob = moving ? (step ? -1 : 0) : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x - 9, y + 8, 18, 5);

  ctx.fillStyle = '#3b2f2f';
  ctx.fillRect(x - 6, y + 4 + step, 5, 6 - step);
  ctx.fillRect(x + 1, y + 5 - step, 5, 5 + step);

  ctx.fillStyle = body;
  ctx.fillRect(x - 7, y - 4 + bob, 14, 10);
  ctx.fillStyle = trim;
  ctx.fillRect(x - 7, y + 3 + bob, 14, 2);
  ctx.fillRect(x - 9, y - 3 + bob, 3, 8);
  ctx.fillRect(x + 6, y - 3 + bob, 3, 8);

  ctx.fillStyle = skin;
  ctx.fillRect(x - 5, y - 14 + bob, 10, 10);
  ctx.fillStyle = hair;
  ctx.fillRect(x - 6, y - 16 + bob, 12, 5);
  if (dir === 'up') ctx.fillRect(x - 5, y - 14 + bob, 10, 8);

  ctx.fillStyle = '#222';
  if (dir === 'down') { ctx.fillRect(x - 3, y - 9 + bob, 2, 2); ctx.fillRect(x + 1, y - 9 + bob, 2, 2); }
  else if (dir === 'left') ctx.fillRect(x - 4, y - 9 + bob, 2, 2);
  else if (dir === 'right') ctx.fillRect(x + 2, y - 9 + bob, 2, 2);
}

/** (cx, cy) is the centre of the player's hitbox. */
export function drawHero(ctx: Ctx, cx: number, cy: number, dir: Dir, moving: boolean, time: number, cls: string) {
  const c = HERO_COLORS[cls.toLowerCase()] ?? HERO_COLORS.warrior;
  drawPerson(ctx, cx, cy, dir, moving, time, c.body, c.trim, '#4a2f1b');
  const x = Math.round(cx), y = Math.round(cy);
  const side = dir === 'left' ? -11 : 10;
  switch (cls.toLowerCase()) {
    case 'mage':
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(x + side - 1, y - 12, 2, 20);
      ctx.fillStyle = '#c28bff'; ctx.fillRect(x + side - 2, y - 15, 4, 4);
      break;
    case 'archer':
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(x + side - 1, y - 8, 2, 14);
      ctx.fillStyle = '#ddd'; ctx.fillRect(x + side + (side > 0 ? 1 : -2), y - 7, 1, 12);
      break;
    case 'rogue':
      ctx.fillStyle = '#ddd'; ctx.fillRect(x + side - 1, y - 2, 2, 8);
      ctx.fillStyle = '#555'; ctx.fillRect(x + side - 2, y + 5, 4, 2);
      break;
    default:
      ctx.fillStyle = '#e0e0e0'; ctx.fillRect(x + side - 1, y - 10, 2, 14);
      ctx.fillStyle = '#c9a227'; ctx.fillRect(x + side - 3, y + 3, 6, 2);
  }
}

export type QuestMark = 'available' | 'active' | 'none';

export function drawNpc(ctx: Ctx, cx: number, cy: number, npc: Npc, time: number, mark: QuestMark, near: boolean) {
  const x = Math.round(cx), y = Math.round(cy);
  const idle = Math.floor(time / 700) % 2 === 0 ? 0 : 1;
  drawPerson(ctx, x, y + idle * 0, 'down', false, time, npc.look.body, npc.look.trim, npc.look.hair, npc.look.skin);
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (mark !== 'none') {
    const bounce = Math.round(Math.sin(time / 250) * 2);
    outlinedText(ctx, mark === 'available' ? '!' : '?', x, y - 30 + bounce, mark === 'available' ? '#ffd700' : '#9ec8ff');
  }
  if (near) {
    outlinedText(ctx, npc.name, x, y - 40, '#ffd700');
    outlinedText(ctx, 'E  TALK', x, y + 22, '#ffffff');
  }
}

export function drawEnemy(
  ctx: Ctx, x: number, y: number, icon: string, name: string,
  moving: boolean, chasing: boolean, showName: boolean, time: number, boss = false,
) {
  const bob = moving ? Math.round(Math.sin(time / 90) * 2) : Math.round(Math.sin(time / 500 + x) * 1);
  const size = boss ? 46 : 26;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  const sw = boss ? 38 : 22;
  ctx.fillRect(Math.round(x) - sw / 2, Math.round(y) + (boss ? 14 : 8), sw, boss ? 8 : 5);
  if (boss) {
    const pulse = 0.25 + Math.sin(time / 300) * 0.1;
    const g = ctx.createRadialGradient(x, y, 4, x, y, 44);
    g.addColorStop(0, `rgba(220,40,40,${pulse})`);
    g.addColorStop(1, 'rgba(220,40,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 46, y - 46, 92, 92);
  }
  ctx.font = `${size}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(icon, Math.round(x), Math.round(y) - 2 + bob);
  ctx.font = '8px "Press Start 2P", monospace';
  const top = boss ? 38 : 24;
  if (chasing) outlinedText(ctx, '!', Math.round(x), Math.round(y) - top, '#ff4040');
  else if (showName || boss) outlinedText(ctx, name, Math.round(x), Math.round(y) - top, boss ? '#ff6a6a' : '#fff');
}

/** A pulsing ring around the quest target, or an arrow at the screen edge if it is off screen. */
export function drawWaypoint(
  ctx: Ctx, camX: number, camY: number, viewW: number, viewH: number, time: number,
  target: { x: number; y: number; label: string }, heroX: number, heroY: number,
) {
  const sx = target.x - camX, sy = target.y - camY;
  const pulse = (time % 1400) / 1400;
  if (sx > 16 && sx < viewW - 16 && sy > 16 && sy < viewH - 16) {
    ctx.strokeStyle = `rgba(255,215,0,${1 - pulse})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(sx - 14 - pulse * 10), Math.round(sy - 14 - pulse * 10), 28 + pulse * 20, 28 + pulse * 20);
    const bounce = Math.round(Math.sin(time / 200) * 3);
    ctx.fillStyle = '#ffd700';
    ctx.fillRect(Math.round(sx) - 4, Math.round(sy) - 40 + bounce, 8, 3);
    ctx.fillRect(Math.round(sx) - 3, Math.round(sy) - 37 + bounce, 6, 3);
    ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 34 + bounce, 4, 3);
    return;
  }
  // arrow on the edge of the screen pointing the way
  const hx = heroX - camX, hy = heroY - camY;
  const ang = Math.atan2(sy - hy, sx - hx);
  const mx = Math.max(24, Math.min(viewW - 24, hx + Math.cos(ang) * Math.min(viewW, viewH) * 0.38));
  const my = Math.max(24, Math.min(viewH - 24, hy + Math.sin(ang) * Math.min(viewW, viewH) * 0.38));
  ctx.save();
  ctx.translate(Math.round(mx), Math.round(my));
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-9, -9); ctx.lineTo(-5, 0); ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd700';
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawDestination(ctx: Ctx, x: number, y: number, time: number) {
  const p = (time % 900) / 900;
  ctx.strokeStyle = `rgba(255,255,255,${0.9 - p * 0.8})`;
  ctx.lineWidth = 2;
  const r = 5 + p * 9;
  ctx.strokeRect(Math.round(x - r), Math.round(y - r / 2), Math.round(r * 2), Math.round(r));
}

// --- Minimap ----------------------------------------------------------------

const MINI_COLORS: Partial<Record<TileType, string>> = {
  grass: '#58a832', flowers: '#6dbb48', tallgrass: '#4c9a2c', dirt: '#a98355', floor: '#8c887a', path: '#d2ab6c',
  water: '#2b6fcf', tree: '#1f5a1f', rock: '#6b6b6b', roof: '#a63d2f', wall: '#a07040',
  door: '#4a2b12', pillar: '#cfc8b8', sign: '#c99a5b', sand: '#e3cb8e', bridge: '#8a5a2c', cobble: '#a9a493',
  fence: '#7b5128', well: '#7e7e7e', bush: '#2c7a2c', mushroom: '#c94a3a', statue: '#b9b4a3', lantern: '#ffd05a',
  crate: '#a8733a', barrel: '#a8733a', campfire: '#ff7a1a', stump: '#7b5128', banner: '#b53a3a', grave: '#8d8d8d',
  torch: '#ff9a3a', chest: '#c9a227', crop: '#9a8a2a', bones: '#d8d2c0',
};

export const MINI_SCALE = 3;
let miniCache: HTMLCanvasElement | null = null;

/** Static minimap image of the whole world (built once). */
export function getMinimap(): HTMLCanvasElement {
  if (miniCache) return miniCache;
  const c = document.createElement('canvas');
  c.width = WORLD_W * MINI_SCALE;
  c.height = WORLD_H * MINI_SCALE;
  const g = c.getContext('2d')!;
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      g.fillStyle = MINI_COLORS[TILES[y][x]] ?? '#000';
      g.fillRect(x * MINI_SCALE, y * MINI_SCALE, MINI_SCALE, MINI_SCALE);
    }
  }
  miniCache = c;
  return c;
}
