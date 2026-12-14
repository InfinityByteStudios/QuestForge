import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Character, CharacterQuest, Location, Quest } from '@shared/schema';
import { cumulativeXpForLevel, levelFromExperience } from '@shared/leveling';
import { WORLD_W, WORLD_H, TILE, ZONE_INFO, SHOPS } from '@shared/world';
import { NPCS, npcById } from '@shared/npcs';
import { CHESTS } from '@shared/chests';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { runtime } from '@/game/runtime';
import { getMinimap, MINI_SCALE, darknessAt } from '@/game/draw';
import { MIN_ZOOM, MAX_ZOOM, type PanelId } from '@/types/game';
import { useRuntime } from './useRuntime';

const CLASS_ICON: Record<string, string> = { warrior: '⚔️', mage: '🔮', archer: '🏹', rogue: '🗡️' };

function Bar({ value, color, label, h = 12 }: { value: number; color: string; label?: string; h?: number }) {
  return (
    <div className="relative bg-black/70 border-2 border-black" style={{ height: h }}>
      <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, background: color, boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.35)' }} />
      {label && <span className="absolute inset-0 flex items-center justify-center text-[8px] text-white [text-shadow:1px_1px_0_#000]">{label}</span>}
    </div>
  );
}

function PlayerCard({ character }: { character: Character }) {
  const { dispatch } = useGame();
  const level = levelFromExperience(character.experience);
  const base = cumulativeXpForLevel(level);
  const next = cumulativeXpForLevel(level + 1);
  const xp = next > base ? (character.experience - base) / (next - base) : 0;
  const hp = character.maxHealth > 0 ? character.health / character.maxHealth : 0;
  const points = (character as Character & { unspentPoints?: number }).unspentPoints ?? 0;
  return (
    <div className="qf-hud flex gap-2 p-2 w-[230px] sm:w-[270px]" data-testid="hud-player">
      <button
        type="button" onClick={() => dispatch({ type: 'TOGGLE_PANEL', payload: 'inventory' })}
        className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 flex flex-col items-center justify-center bg-[#2a170b] border-[3px] border-[#c99a5b] hover:border-accent"
        aria-label="Open character sheet"
      >
        <span className="text-2xl leading-none">{CLASS_ICON[character.class.toLowerCase()] ?? '⚔️'}</span>
        <span className="text-[8px] text-accent mt-1">LV {level}</span>
      </button>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] text-white truncate">{character.name.toUpperCase()}</span>
          <span className="text-[9px] text-accent shrink-0" data-testid="hud-gold">🪙 {character.gold}</span>
        </div>
        <Bar value={hp} color="linear-gradient(#ff5a6e,#dc143c)" label={`${Math.max(0, character.health)}/${character.maxHealth}`} />
        <Bar value={xp} color="linear-gradient(#ffe45c,#e0a800)" h={7} />
        {points > 0 && (
          <button
            type="button" onClick={() => dispatch({ type: 'SET_PANEL', payload: 'inventory' })}
            className="qf-blink text-[8px] text-black bg-accent px-1.5 py-0.5 w-full"
          >
            ★ {points} STAT POINT{points > 1 ? 'S' : ''} TO SPEND
          </button>
        )}
      </div>
    </div>
  );
}

function QuestTracker({ characterId }: { characterId: string }) {
  const { dispatch } = useGame();
  const { data: quests = [] } = useQuery<Quest[]>({
    queryKey: ['/api/quests'],
    queryFn: async () => (await apiRequest('GET', '/api/quests')).json(),
  });
  const { data: mine = [] } = useQuery<CharacterQuest[]>({
    queryKey: ['/api/characters', characterId, 'quests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${characterId}/quests`)).json(),
    refetchInterval: 4000,
  });
  const active = mine.filter(c => c.active && !c.completed).slice(0, 3);
  return (
    <button
      type="button" onClick={() => dispatch({ type: 'TOGGLE_PANEL', payload: 'quests' })}
      className="qf-hud p-2 w-[230px] sm:w-[270px] text-left block hidden-on-short"
      aria-label="Open quest log" data-testid="hud-quests"
    >
      <div className="text-[8px] text-accent mb-1.5">QUESTS</div>
      {active.length === 0 ? (
        <div className="text-[8px] text-white/60 leading-relaxed">No active quests. Talk to villagers marked with a gold <span className="text-accent">!</span></div>
      ) : (
        <div className="space-y-2">
          {active.map(cq => {
            const q = quests.find(x => x.id === cq.questId);
            if (!q) return null;
            return (
              <div key={cq.id}>
                <div className="flex justify-between gap-2 text-[8px] text-white">
                  <span className="truncate">{q.title}</span>
                  <span className="text-accent shrink-0">{cq.progress}/{q.targetAmount}</span>
                </div>
                <Bar value={cq.progress / q.targetAmount} color="linear-gradient(#7be07a,#2f9a3a)" h={5} />
              </div>
            );
          })}
        </div>
      )}
    </button>
  );
}

function Minimap({ characterId }: { characterId: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const mini = getMinimap();
    let raf = 0, lastDraw = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - lastDraw < 100) return;
      lastDraw = now;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mini, 0, 0);
      const S = MINI_SCALE, px = (x: number) => (x / TILE) * S, dark = darknessAt(now);
      if (dark > 0.1) { ctx.fillStyle = `rgba(6,10,40,${0.45 * dark})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
        const b = SHOPS[id].building;
        ctx.fillStyle = '#4aa8ff'; ctx.fillRect(b.x * S, b.y * S, b.w * S, b.h * S);
      }
      for (const c of CHESTS) {
        if (runtime.openedChests.has(c.id)) continue;
        ctx.fillStyle = '#ffd24a'; ctx.fillRect(c.x * S, c.y * S, S, S);
      }
      for (const n of NPCS) { ctx.fillStyle = '#7dffb0'; ctx.fillRect(n.x * S - 1, n.y * S - 1, S + 1, S + 1); }
      for (const e of runtime.enemies) {
        if (e.id === 'training_dummy') continue;
        ctx.fillStyle = e.boss ? '#ff00aa' : '#ff3030';
        const sz = e.boss ? 5 : 2;
        ctx.fillRect(px(e.x) - sz / 2, px(e.y) - sz / 2, sz, sz);
      }
      if (runtime.waypoint) {
        const pulse = Math.floor(now / 300) % 2;
        ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 1;
        ctx.strokeRect(px(runtime.waypoint.x) - 3 - pulse, px(runtime.waypoint.y) - 3 - pulse, 6 + pulse * 2, 6 + pulse * 2);
      }
      const cam = runtime.cam;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
      ctx.strokeRect(px(cam.x) + 0.5, px(cam.y) + 0.5, px(cam.w), px(cam.h));
      ctx.fillStyle = '#fff'; ctx.fillRect(px(runtime.px) - 2, px(runtime.py) - 2, 5, 5);
      ctx.fillStyle = '#ff2d2d'; ctx.fillRect(px(runtime.px) - 1, px(runtime.py) - 1, 3, 3);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [characterId]);
  return (
    <canvas
      ref={ref} width={WORLD_W * MINI_SCALE} height={WORLD_H * MINI_SCALE}
      className="block border-[3px] border-[#c99a5b] bg-black w-[150px] sm:w-[192px]"
      style={{ imageRendering: 'pixelated' }} aria-label="Minimap"
    />
  );
}

export function HudButton({
  icon, label, keyHint, active, badge, onClick, testId, wide,
}: { icon: string; label: string; keyHint?: string; active?: boolean; badge?: number; onClick: () => void; testId?: string; wide?: boolean }) {
  return (
    <button
      type="button" onClick={onClick} data-testid={testId} title={`${label}${keyHint ? ` (${keyHint})` : ''}`}
      className={`relative flex flex-col items-center justify-center gap-0.5 border-[3px] ${wide ? 'w-14 sm:w-16' : 'w-12 sm:w-14'} h-12 sm:h-14 select-none transition-colors ${
        active ? 'bg-accent text-black border-white' : 'bg-[#2a170b]/95 text-white border-[#c99a5b] hover:bg-[#4a2a14] hover:border-accent'
      }`}
    >
      <span className="text-lg sm:text-xl leading-none">{icon}</span>
      <span className="text-[6px] sm:text-[7px] leading-none">{label}</span>
      {keyHint && <span className={`absolute -top-2 -right-1 text-[7px] px-1 border ${active ? 'bg-black text-accent border-accent' : 'bg-black text-white/80 border-white/30'}`}>{keyHint}</span>}
      {!!badge && badge > 0 && <span className="absolute -bottom-1.5 -left-1 bg-destructive text-white text-[7px] px-1">{badge}</span>}
    </button>
  );
}

function ActionFeed() {
  const { state } = useGame();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const log = state.actionLog;
  const colour: Record<string, string> = { combat: 'text-[#ff8a8a]', success: 'text-accent', error: 'text-[#ff8a8a]', info: 'text-white' };
  useEffect(() => { if (open) setSeen(log.length); }, [open, log.length]);
  const unread = Math.max(0, log.length - seen);
  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1" data-testid="action-feed">
      {open && (
        <div className="qf-hud w-[280px] max-h-[200px] overflow-y-auto p-2 space-y-1" aria-live="polite">
          {log.length === 0 ? (
            <div className="text-[8px] text-white/60">No recent actions</div>
          ) : (
            log.slice(0, 30).reverse().map(e => (
              <div key={e.id} className={`text-[8px] leading-snug ${colour[e.type] ?? 'text-white'}`}>{e.message}</div>
            ))
          )}
        </div>
      )}
      <button
        type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} data-testid="button-toggle-log"
        className="qf-hud relative px-2 py-1 text-[8px] text-white hover:text-accent"
      >
        {open ? '▼ LOG' : '▲ LOG'}
        {!open && unread > 0 && <span className="absolute -top-2 -right-2 bg-destructive text-white text-[7px] px-1">{Math.min(unread, 99)}</span>}
      </button>
    </div>
  );
}

export function GameHud({ character }: { character: Character }) {
  const { state, dispatch } = useGame();
  const snap = useRuntime();
  const { data: locations = [] } = useQuery<Location[]>({ queryKey: ['/api/locations'] });
  const { data: mine = [] } = useQuery<CharacterQuest[]>({
    queryKey: ['/api/characters', state.characterId, 'quests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${state.characterId}/quests`)).json(),
    enabled: !!state.characterId,
  });
  const activeQuests = mine.filter(c => c.active && !c.completed).length;
  const potions = (character.inventory || []).filter(i => ['health_potion', 'elixir', 'herb'].includes(i.id)).reduce((n, i) => n + i.quantity, 0);
  const toggle = (p: PanelId) => dispatch({ type: 'TOGGLE_PANEL', payload: p });
  const zoneName = locations.find(l => l.id === snap.zone)?.name ?? ZONE_INFO[snap.zone].name;
  const zoneLevel = locations.find(l => l.id === snap.zone)?.levelRecommendation ?? ZONE_INFO[snap.zone].minLevel;
  const npc = snap.nearNpc ? npcById(snap.nearNpc) : null;
  const hideMost = !!state.panel && state.panel !== 'menu' && state.panel !== 'help';

  return (
    <div className="absolute inset-0 pointer-events-none z-10 font-pixel" data-testid="game-hud">
      <style>{`
        .qf-hud{background:rgba(26,15,9,.88);border:3px solid #c99a5b;box-shadow:0 0 0 3px #2a170b,0 6px 14px rgba(0,0,0,.45)}
        @media (max-height: 560px){.hidden-on-short{display:none}}
      `}</style>

      {/* Top left: player + quests */}
      <div className="absolute left-2 top-2 sm:left-3 sm:top-3 space-y-2 pointer-events-auto">
        <PlayerCard character={character} />
        <QuestTracker characterId={character.id} />
      </div>

      {/* Top centre: where am I */}
      <div className="absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 hidden sm:block">
        <div className="qf-hud px-4 py-2 text-center">
          <div className="text-[10px] text-white" data-testid="text-current-location">📍 {zoneName}</div>
          <div className="text-[7px] text-white/60 mt-1">RECOMMENDED LV {zoneLevel}+</div>
        </div>
      </div>

      {/* Top right: minimap + zoom */}
      {state.showMinimap && (
        <div className="absolute right-2 top-2 sm:right-3 sm:top-3 space-y-2 pointer-events-auto flex flex-col items-end">
          <div className="qf-hud p-1.5">
            <Minimap characterId={character.id} />
            <div className="flex items-center justify-between gap-1 mt-1.5">
              <button type="button" aria-label="Zoom out" disabled={state.zoom <= MIN_ZOOM}
                onClick={() => dispatch({ type: 'SET_ZOOM', payload: state.zoom - 1 })}
                className="w-8 h-7 bg-[#2a170b] border-2 border-[#c99a5b] text-white text-sm hover:border-accent disabled:opacity-40" data-testid="button-zoom-out">−</button>
              <span className="text-[8px] text-accent" aria-live="polite">{state.zoom}x</span>
              <button type="button" aria-label="Zoom in" disabled={state.zoom >= MAX_ZOOM}
                onClick={() => dispatch({ type: 'SET_ZOOM', payload: state.zoom + 1 })}
                className="w-8 h-7 bg-[#2a170b] border-2 border-[#c99a5b] text-white text-sm hover:border-accent disabled:opacity-40" data-testid="button-zoom-in">+</button>
              <button type="button" aria-label="Open world map" onClick={() => toggle('map')}
                className="h-7 px-2 bg-[#2a170b] border-2 border-[#c99a5b] text-white text-[8px] hover:border-accent" data-testid="button-open-map">MAP</button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom left: what just happened */}
      <div className="absolute left-2 sm:left-3 bottom-[88px] sm:bottom-3 hidden lg:block max-w-[28vw]">
        <ActionFeed />
      </div>

      {/* Interaction prompt */}
      {!hideMost && !state.dialogNpcId && (snap.nearNpc || snap.nearChest || snap.nearDoor) && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-[92px] sm:bottom-[88px] z-20 pointer-events-auto">
          <button
            type="button" onClick={() => { runtime.request.interact = true; }}
            className="qf-hud px-4 py-2 text-[10px] text-accent flex items-center gap-2" data-testid="button-interact"
          >
            <span className="bg-black border border-accent px-1.5 py-0.5 text-white">E</span>
            {npc ? `TALK TO ${npc.name.toUpperCase()}` : snap.nearChest ? 'OPEN CHEST' : 'ENTER SHOP'}
          </button>
        </div>
      )}

      {/* Bottom centre: hotbar */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-2 sm:bottom-3 pointer-events-auto">
        <div className="qf-hud p-1.5 sm:p-2 flex items-end gap-1.5 sm:gap-2">
          <HudButton icon="🎒" label="BAG" keyHint="I" active={state.panel === 'inventory'} onClick={() => toggle('inventory')} testId="button-inventory" />
          <HudButton icon="📜" label="QUESTS" keyHint="J" active={state.panel === 'quests'} badge={activeQuests} onClick={() => toggle('quests')} testId="button-quests-tab" />
          <HudButton icon="🏆" label="GOALS" keyHint="K" active={state.panel === 'achievements'} onClick={() => toggle('achievements')} testId="button-achievements-tab" />
          <HudButton icon="⚗️" label="CRAFT" keyHint="C" active={state.panel === 'crafting'} onClick={() => toggle('crafting')} testId="button-crafting" />
          <HudButton icon="🗺️" label="MAP" keyHint="M" active={state.panel === 'map'} onClick={() => toggle('map')} testId="button-map" />
          <div className="w-0.5 self-stretch bg-[#c99a5b]/40 mx-0.5" />
          <HudButton icon="💊" label="HEAL" keyHint="Q" badge={potions} wide onClick={() => { runtime.request.potion = true; }} testId="button-potion" />
          <HudButton icon="⚙️" label="MENU" keyHint="ESC" active={state.panel === 'menu'} onClick={() => toggle('menu')} testId="button-menu" />
        </div>
      </div>

      {snap.waypointLabel && !hideMost && (
        <div className="absolute left-1/2 -translate-x-1/2 top-14 sm:top-[72px] hidden lg:block">
          <div className="text-[8px] text-accent bg-black/60 px-3 py-1">➤ TRACKING: {snap.waypointLabel.toUpperCase()}</div>
        </div>
      )}
    </div>
  );
}
