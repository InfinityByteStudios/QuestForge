import {
  TILE, TILES, WORLD_W, WORLD_H, SHOPS, SIGNS, regionAt,
  type RegionId, type TileType,
} from '@shared/world';

export const VIEW_W = 640;
export const VIEW_H = 448;

export type Dir = 'up' | 'down' | 'left' | 'right';

interface Palette { ground: string; speck: string; accent: string; path: string; pathSpeck: string }

const PALETTE: Record<RegionId, Palette> = {
  village: { ground: '#58a832', speck: '#4a9128', accent: '#74c248', path: '#d2ab6c', pathSpeck: '#b88f55' },
  training_grounds: { ground: '#a98355', speck: '#94703f', accent: '#bf9a68', path: '#cdb48a', pathSpeck: '#b39a6f' },
  forest: { ground: '#2f6e2a', speck: '#265c22', accent: '#3d8636', path: '#8d7448', pathSpeck: '#745f3a' },
  ruins: { ground: '#8c887a', speck: '#77736a', accent: '#a09c8d', path: '#b6ae98', pathSpeck: '#9a9280' },
};

const FLOWER_COLORS = ['#ffd84a', '#ff7aa8', '#ffffff', '#9ec8ff'];

function tileHash(x: number, y: number): number {
  let h = Math.imul(x + 7, 374761393) ^ Math.imul(y + 13, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function drawGround(ctx: CanvasRenderingContext2D, p: Palette, h: number, sx: number, sy: number) {
  ctx.fillStyle = p.ground;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = p.speck;
  for (let i = 0; i < 3; i++) {
    const v = (h >>> (i * 5)) & 31;
    ctx.fillRect(sx + (v % 7) * 4 + 2, sy + ((v >> 1) % 7) * 4 + 2, 3, 3);
  }
  ctx.fillStyle = p.accent;
  const v = (h >>> 17) & 31;
  ctx.fillRect(sx + (v % 6) * 5 + 1, sy + ((v >> 2) % 6) * 5 + 1, 2, 2);
}

export function drawTile(ctx: CanvasRenderingContext2D, type: TileType, tx: number, ty: number, sx: number, sy: number, time: number) {
  const region = regionAt(tx, ty) ?? 'village';
  const p = PALETTE[region];
  const h = tileHash(tx, ty);

  switch (type) {
    case 'grass':
    case 'dirt':
    case 'floor':
      drawGround(ctx, p, h, sx, sy);
      if (type === 'floor' && (tx + ty) % 2 === 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.fillRect(sx, sy, TILE, TILE);
      }
      return;
    case 'flowers': {
      drawGround(ctx, p, h, sx, sy);
      for (let i = 0; i < 3; i++) {
        const v = (h >>> (i * 4)) & 63;
        ctx.fillStyle = FLOWER_COLORS[(h >>> (i * 3)) & 3];
        ctx.fillRect(sx + 3 + (v % 8) * 3, sy + 3 + ((v >> 3) % 8) * 3, 3, 3);
      }
      return;
    }
    case 'path':
      ctx.fillStyle = p.path;
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = p.pathSpeck;
      for (let i = 0; i < 3; i++) {
        const v = (h >>> (i * 5)) & 31;
        ctx.fillRect(sx + (v % 7) * 4 + 1, sy + ((v >> 1) % 7) * 4 + 3, 4, 2);
      }
      return;
    case 'water': {
      ctx.fillStyle = '#2b6fcf';
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = '#5b9be8';
      const off = Math.floor(Math.sin(time / 500 + tx * 0.8 + ty * 0.5) * 4);
      ctx.fillRect(sx + 6 + off, sy + 8, 10, 2);
      ctx.fillRect(sx + 14 - off, sy + 20, 10, 2);
      return;
    }
    case 'tree': {
      drawGround(ctx, PALETTE[region === 'ruins' ? 'forest' : region], h, sx, sy);
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(sx + 13, sy + 16, 6, 14);
      ctx.fillStyle = '#1f5a1f';
      ctx.fillRect(sx + 2, sy - 8, 28, 24);
      ctx.fillStyle = '#2c7a2c';
      ctx.fillRect(sx + 5, sy - 11, 22, 20);
      ctx.fillStyle = '#3f9b3a';
      ctx.fillRect(sx + 9, sy - 8, 12, 8);
      return;
    }
    case 'rock':
      drawGround(ctx, p, h, sx, sy);
      ctx.fillStyle = '#5c5c5c';
      ctx.fillRect(sx + 3, sy + 14, 26, 14);
      ctx.fillStyle = '#7d7d7d';
      ctx.fillRect(sx + 4, sy + 8, 24, 16);
      ctx.fillStyle = '#9d9d9d';
      ctx.fillRect(sx + 8, sy + 8, 12, 6);
      return;
    case 'roof':
      ctx.fillStyle = '#a63d2f';
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = '#822e24';
      for (let r = 0; r < 4; r++) ctx.fillRect(sx, sy + r * 8 + 6, TILE, 2);
      ctx.fillStyle = '#c9594a';
      ctx.fillRect(sx, sy, TILE, 3);
      return;
    case 'wall':
    case 'door':
      ctx.fillStyle = '#a07040';
      ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = '#7d5430';
      ctx.fillRect(sx + 8, sy, 2, TILE);
      ctx.fillRect(sx + 20, sy, 2, TILE);
      if (type === 'door') {
        ctx.fillStyle = '#4a2b12';
        ctx.fillRect(sx + 5, sy + 3, 22, 29);
        ctx.fillStyle = '#ffd24a';
        ctx.fillRect(sx + 21, sy + 17, 3, 3);
      }
      return;
    case 'pillar':
      drawGround(ctx, p, h, sx, sy);
      ctx.fillStyle = '#9c9585';
      ctx.fillRect(sx + 5, sy + 26, 22, 5);
      ctx.fillStyle = '#cfc8b8';
      ctx.fillRect(sx + 8, sy + 6, 16, 22);
      ctx.fillStyle = '#e6e0d2';
      ctx.fillRect(sx + 5, sy + 2, 22, 6);
      return;
    case 'sign':
      drawGround(ctx, p, h, sx, sy);
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(sx + 14, sy + 14, 4, 16);
      ctx.fillStyle = '#c99a5b';
      ctx.fillRect(sx + 4, sy + 6, 24, 12);
      ctx.fillStyle = '#8a6030';
      ctx.fillRect(sx + 4, sy + 16, 24, 2);
      return;
  }
}

function outlinedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill = '#fff') {
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function drawWorld(ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number) {
  const x0 = Math.max(0, Math.floor(camX / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE));
  const x1 = Math.min(WORLD_W - 1, Math.ceil((camX + VIEW_W) / TILE));
  const y1 = Math.min(WORLD_H - 1, Math.ceil((camY + VIEW_H) / TILE));
  // Two passes keep tall things (tree canopies) on top of the ground tiles above them
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = TILES[ty][tx];
      if (t !== 'tree') drawTile(ctx, t, tx, ty, Math.round(tx * TILE - camX), Math.round(ty * TILE - camY), time);
    }
  }
  for (let ty = y0; ty <= y1 + 1 && ty < WORLD_H; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (TILES[ty][tx] === 'tree') drawTile(ctx, 'tree', tx, ty, Math.round(tx * TILE - camX), Math.round(ty * TILE - camY), time);
    }
  }

  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
    const b = SHOPS[id].building;
    outlinedText(ctx, SHOPS[id].label, Math.round((b.x + b.w / 2) * TILE - camX), Math.round(b.y * TILE - camY - 8), '#ffd700');
  }
  for (const s of SIGNS) {
    outlinedText(ctx, s.text, Math.round((s.x + 0.5) * TILE - camX), Math.round(s.y * TILE - camY - 6));
  }
}

const HERO_COLORS: Record<string, { body: string; trim: string }> = {
  warrior: { body: '#b53a3a', trim: '#7e2222' },
  mage: { body: '#6a4fc4', trim: '#43307f' },
  archer: { body: '#3c9a57', trim: '#256b3a' },
  rogue: { body: '#555a66', trim: '#33363e' },
};

/** (cx, cy) is the centre of the player's hitbox. */
export function drawHero(ctx: CanvasRenderingContext2D, cx: number, cy: number, dir: Dir, moving: boolean, time: number, cls: string) {
  const x = Math.round(cx), y = Math.round(cy);
  const c = HERO_COLORS[cls.toLowerCase()] ?? HERO_COLORS.warrior;
  const step = moving ? Math.floor(time / 120) % 2 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x - 9, y + 8, 18, 5);

  ctx.fillStyle = '#3b2f2f';
  ctx.fillRect(x - 6, y + 4 + step, 5, 6 - step);
  ctx.fillRect(x + 1, y + 5 - step, 5, 5 + step);

  ctx.fillStyle = c.body;
  ctx.fillRect(x - 7, y - 4, 14, 10);
  ctx.fillStyle = c.trim;
  ctx.fillRect(x - 7, y + 3, 14, 2);
  ctx.fillRect(x - 9, y - 3, 3, 8);
  ctx.fillRect(x + 6, y - 3, 3, 8);

  ctx.fillStyle = '#f0c9a0';
  ctx.fillRect(x - 5, y - 14, 10, 10);
  ctx.fillStyle = '#4a2f1b';
  ctx.fillRect(x - 6, y - 16, 12, 5);
  if (dir === 'up') ctx.fillRect(x - 5, y - 14, 10, 8);

  ctx.fillStyle = '#222';
  if (dir === 'down') { ctx.fillRect(x - 3, y - 9, 2, 2); ctx.fillRect(x + 1, y - 9, 2, 2); }
  else if (dir === 'left') ctx.fillRect(x - 4, y - 9, 2, 2);
  else if (dir === 'right') ctx.fillRect(x + 2, y - 9, 2, 2);

  // Class weapon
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

export function drawEnemy(
  ctx: CanvasRenderingContext2D, x: number, y: number, icon: string, name: string,
  moving: boolean, chasing: boolean, showName: boolean, time: number,
) {
  const bob = moving ? Math.round(Math.sin(time / 90) * 2) : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(Math.round(x) - 11, Math.round(y) + 8, 22, 5);
  ctx.font = '26px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(icon, Math.round(x), Math.round(y) - 2 + bob);
  ctx.font = '8px "Press Start 2P", monospace';
  if (chasing) outlinedText(ctx, '!', Math.round(x), Math.round(y) - 24, '#ff4040');
  else if (showName) outlinedText(ctx, name, Math.round(x), Math.round(y) - 24);
}

const MINI_COLORS: Partial<Record<TileType, string>> = {
  grass: '#58a832', flowers: '#58a832', dirt: '#a98355', floor: '#8c887a', path: '#d2ab6c',
  water: '#2b6fcf', tree: '#1f5a1f', rock: '#6b6b6b', roof: '#a63d2f', wall: '#a07040',
  door: '#4a2b12', pillar: '#cfc8b8', sign: '#c99a5b',
};

export const MINI_SCALE = 2;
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
