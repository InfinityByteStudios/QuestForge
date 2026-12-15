// Smoke test for the renderer: runs every draw path against a stub 2D context.
// It cannot judge how things look, but it catches crashes, bad arguments and NaNs.
import { NPCS } from '@shared/npcs';
import { WORLD_W, WORLD_H } from '@shared/world';

const calls: Record<string, number> = {};
const bad: string[] = [];

function makeCtx(): any {
  const target: any = {};
  return new Proxy(target, {
    get(t, prop: string) {
      if (prop in t) return t[prop];
      if (prop === 'measureText') return () => ({ width: 40 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...args: unknown[]) => {
        calls[prop] = (calls[prop] ?? 0) + 1;
        if (args.some(a => typeof a === 'number' && !Number.isFinite(a))) bad.push(`${prop}(${args.join(',')})`);
      };
    },
    set(t, prop: string, v) { t[prop] = v; return true; },
  });
}

(global as any).document = {
  createElement: () => {
    const ctx = makeCtx();
    return { width: 0, height: 0, getContext: () => ctx };
  },
};

import * as draw from '../draw';

describe('renderer smoke test', () => {
  it('paints the whole terrain without errors or NaN coordinates', () => {
    const terrain = draw.getTerrain();
    expect(terrain.width).toBe(WORLD_W * 32);
    expect(terrain.height).toBe(WORLD_H * 32);
    expect(draw.getTerrain()).toBe(terrain); // cached
    expect(calls.fillRect).toBeGreaterThan(10000);
    expect(bad).toEqual([]);
  });

  it('draws animation, lighting, particles, characters and markers', () => {
    const ctx = makeCtx();
    for (const t of [0, 1500, 240000, 480000 * 0.5]) {
      draw.drawAnimated(ctx, 0, 0, 2048, 1408, t, new Set(['training_corner']));
      draw.drawAmbient(ctx, 0, 0, 2048, 1408, t, 0.8);
      draw.drawLighting(ctx, 100, 100, 640, 448, t, 300, 300, true);
      draw.drawLighting(ctx, 100, 100, 640, 448, t, 300, 300, false);
    }
    draw.drawHero(ctx, 100, 100, 'left', true, 10, 'mage');
    draw.drawHero(ctx, 100, 100, 'down', false, 10, 'unknown-class');
    for (const n of NPCS) {
      for (const mark of ['available', 'active', 'none'] as const) draw.drawNpc(ctx, 50, 50, n, 300, mark, true);
    }
    draw.drawEnemy(ctx, 10, 10, '👹', 'Goblin', true, true, true, 5);
    draw.drawEnemy(ctx, 10, 10, '👑', 'Bone King', false, false, false, 5, true);
    draw.drawWaypoint(ctx, 0, 0, 640, 448, 100, { x: 300, y: 200, label: 'x' }, 100, 100);
    draw.drawWaypoint(ctx, 0, 0, 640, 448, 100, { x: 1900, y: 1300, label: 'x' }, 100, 100);
    draw.drawDestination(ctx, 10, 10, 50);
    expect(bad).toEqual([]);
  });

  it('keeps the day cycle in range and starts in daylight', () => {
    expect(draw.darknessAt(0)).toBe(0); // a fresh session begins in daylight
    for (let i = 0; i < 50; i++) {
      const d = draw.darknessAt(i);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
    }
  });

  it('builds the minimap at the expected size', () => {
    const mini = draw.getMinimap();
    expect(mini.width).toBe(WORLD_W * draw.MINI_SCALE);
    expect(mini.height).toBe(WORLD_H * draw.MINI_SCALE);
  });
});
