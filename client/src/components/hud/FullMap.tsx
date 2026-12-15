import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Location } from '@shared/schema';
import { TILE, WORLD_W, WORLD_H, REGIONS, SHOPS, ZONE_INFO, type RegionId } from '@shared/world';
import { NPCS } from '@shared/npcs';
import { CHESTS } from '@shared/chests';
import { runtime } from '@/game/runtime';
import { getTerrain, darknessAt, outlinedText } from '@/game/draw';
import { useGame } from '@/contexts/GameContext';

const PX = 10; // map pixels per tile
const REGION_LABEL: Record<RegionId, string> = { village: 'VILLAGE', training_grounds: 'TRAINING GROUNDS', forest: 'DARK FOREST', ruins: 'ANCIENT RUINS' };

export function FullMap() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const { state } = useGame();
  const { data: locations = [] } = useQuery<Location[]>({ queryKey: ['/api/locations'] });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const terrain = getTerrain();
    let raf = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const W = canvas.width, H = canvas.height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(terrain, 0, 0, terrain.width, terrain.height, 0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      const dark = darknessAt(now);
      if (dark > 0.1) { ctx.fillStyle = `rgba(6,10,40,${0.35 * dark})`; ctx.fillRect(0, 0, W, H); }

      // Region outlines and names
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const id of Object.keys(REGIONS) as RegionId[]) {
        const r = REGIONS[id];
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
        ctx.strokeRect(r.x * PX + 1, r.y * PX + 1, r.w * PX - 2, r.h * PX - 2);
        ctx.setLineDash([]);
        const need = locations.find(l => l.id === id)?.levelRecommendation ?? ZONE_INFO[id].minLevel;
        ctx.font = '11px "Press Start 2P", monospace';
        outlinedText(ctx, REGION_LABEL[id], (r.x + r.w / 2) * PX, (r.y + 2.2) * PX, '#fff');
        ctx.font = '8px "Press Start 2P", monospace';
        outlinedText(ctx, `LV ${need}+`, (r.x + r.w / 2) * PX, (r.y + 3.7) * PX, '#ffd700');
      }

      ctx.font = '7px "Press Start 2P", monospace';
      for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
        const b = SHOPS[id].building;
        ctx.fillStyle = 'rgba(40,140,255,0.75)';
        ctx.fillRect(b.x * PX, b.y * PX, b.w * PX, b.h * PX);
        outlinedText(ctx, `🛒 ${SHOPS[id].label}`, (b.x + b.w / 2) * PX, (b.y - 0.6) * PX, '#9ed2ff');
      }
      for (const c of CHESTS) {
        if (runtime.openedChests.has(c.id)) continue;
        ctx.fillStyle = '#000'; ctx.fillRect(c.x * PX + 1, c.y * PX + 1, PX - 2, PX - 2);
        ctx.fillStyle = '#ffd24a'; ctx.fillRect(c.x * PX + 3, c.y * PX + 3, PX - 6, PX - 6);
      }
      for (const n of NPCS) {
        const cx = (n.x + 0.5) * PX, cy = (n.y + 0.5) * PX;
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
        outlinedText(ctx, n.name.toUpperCase(), cx, cy - 12, '#7dffb0');
      }
      for (const e of runtime.enemies) {
        if (e.id === 'training_dummy') continue;
        const x = (e.x / TILE) * PX, y = (e.y / TILE) * PX;
        if (e.boss) {
          ctx.font = '18px serif'; ctx.fillStyle = '#fff'; ctx.fillText('👑', x, y);
          ctx.font = '7px "Press Start 2P", monospace';
          outlinedText(ctx, 'BONE KING', x, y - 16, '#ff6a6a');
        } else {
          ctx.fillStyle = '#000'; ctx.fillRect(x - 3, y - 3, 6, 6);
          ctx.fillStyle = '#ff3030'; ctx.fillRect(x - 2, y - 2, 4, 4);
        }
      }
      if (runtime.waypoint) {
        const x = (runtime.waypoint.x / TILE) * PX, y = (runtime.waypoint.y / TILE) * PX;
        const p = (now % 1200) / 1200;
        ctx.strokeStyle = `rgba(255,215,0,${1 - p})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 6 + p * 16, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
      }
      // You
      const hx = (runtime.px / TILE) * PX, hy = (runtime.py / TILE) * PX;
      const pulse = 1 + Math.sin(now / 200) * 0.25;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(hx, hy, 9 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 7 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff2d2d'; ctx.beginPath(); ctx.arc(hx, hy, 4 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.font = '8px "Press Start 2P", monospace';
      outlinedText(ctx, 'YOU', hx, hy - 15, '#fff');
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [locations, state.characterId]);

  const legend: Array<[string, string]> = [
    ['#ffffff', 'You'], ['#7dffb0', 'Villagers'], ['#ff3030', 'Enemies'], ['#ffd24a', 'Unopened chests'],
    ['#288cff', 'Shops'], ['#ffd700', 'Quest target'],
  ];
  return (
    <div>
      <div className="overflow-auto">
        <canvas
          ref={ref} width={WORLD_W * PX} height={WORLD_H * PX}
          className="block w-full h-auto border-[3px] border-[#c99a5b] bg-black"
          style={{ imageRendering: 'pixelated', aspectRatio: `${WORLD_W} / ${WORLD_H}` }}
          aria-label="World map" data-testid="full-map"
        />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[8px] text-white/80">
        {legend.map(([c, label]) => (
          <span key={label} className="flex items-center gap-1.5"><i className="inline-block w-2.5 h-2.5 border border-black" style={{ background: c }} />{label}</span>
        ))}
        <span className="text-white/50 ml-auto">Press M or ESC to close</span>
      </div>
    </div>
  );
}
