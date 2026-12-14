import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Character, CombatSession, Enemy, Location } from '@shared/schema';
import { levelFromExperience } from '@shared/leveling';
import {
  TILE, WORLD_W, WORLD_H, REGIONS, ZONE_SPAWN, ZONE_INFO,
  collidesBox, zoneAtPx, zonesOverlapping, tileCenter, pickSpawnTiles, isZoneId,
  type ZoneId, type RegionId,
} from '@shared/world';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { CombatPanel } from '@/components/CombatPanel';
import {
  VIEW_W, VIEW_H, MINI_SCALE, drawWorld, drawHero, drawEnemy, getMinimap, type Dir,
} from '@/game/draw';

const PLAYER_HALF = 9;
const ENEMY_HALF = 10;
const PLAYER_SPEED = 130; // px / second
const WANDER_SPEED = 36;
const CHASE_SPEED = 78;
const AGGRO_RADIUS = 130;
const LEASH_RADIUS = 260;
const CONTACT_RADIUS = 24;
const PER_TYPE_COUNT: Record<string, number> = { training_dummy: 3 };
const DEFAULT_PER_TYPE = 6;

interface Entity {
  uid: string;
  def: Enemy;
  region: RegionId;
  hx: number; hy: number; // home
  x: number; y: number;
  tx: number; ty: number; // wander target
  wait: number;
  alive: boolean;
  respawnAt: number;
  moving: boolean;
  chasing: boolean;
}

interface GameState {
  charId: string | null;
  ready: boolean;
  px: number; py: number;
  dir: Dir;
  moving: boolean;
  zone: ZoneId;
  confirmedZone: ZoneId | null; // last zone the server acknowledged
  inFlight: boolean;
  nextSyncAt: number;
  entities: Entity[];
  spawnKey: string;
  keys: Set<string>;
  graceUntil: number;
  engaged: { uid: string; xpBefore: number } | null;
  starting: boolean;
  banner: { text: string; until: number } | null;
  lastGateMsg: number;
}

const KEY_MAP: Record<string, string> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

function seedFor(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function WalkableWorld() {
  const { state, addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoneId, setZoneId] = useState<ZoneId>('village');

  const characterKey = ['/api/characters', state.characterId] as const;
  const combatKey = ['/api/characters', state.characterId, 'combat'] as const;

  const { data: locations = [] } = useQuery<Location[]>({ queryKey: ['/api/locations'] });
  const { data: enemyDefs = [] } = useQuery<Enemy[]>({ queryKey: ['/api/enemies'] });
  const { data: character } = useQuery<Character>({
    queryKey: ['/api/characters', state.characterId],
    enabled: !!state.characterId,
  });
  const { data: combat } = useQuery<CombatSession | { defeated?: boolean } | null>({
    queryKey: ['/api/characters', state.characterId, 'combat'],
    enabled: !!state.characterId,
    refetchInterval: 1500,
    refetchIntervalInBackground: true,
  });

  const combatSession = combat && 'enemyId' in combat ? combat : null;
  const combatActive = !!combatSession && combatSession.active !== false;

  const game = useRef<GameState>({
    charId: null, ready: false, px: 0, py: 0, dir: 'down', moving: false,
    zone: 'village', confirmedZone: null, inFlight: false, nextSyncAt: 0,
    entities: [], spawnKey: '', keys: new Set(), graceUntil: 0, engaged: null,
    starting: false, banner: null, lastGateMsg: 0,
  });

  // Latest values for the animation loop, which is set up once
  const latest = useRef({ character, combatActive, locations, addToActionLog, queryClient, characterKey, combatKey });
  latest.current = { character, combatActive, locations, addToActionLog, queryClient, characterKey, combatKey };

  const minLevelOf = (zone: ZoneId, locs: Location[]) =>
    locs.find(l => l.id === zone)?.levelRecommendation ?? ZONE_INFO[zone].minLevel;
  const zoneName = (zone: ZoneId, locs: Location[]) =>
    locs.find(l => l.id === zone)?.name ?? ZONE_INFO[zone].name;

  const placePlayer = (zone: ZoneId) => {
    const g = game.current;
    const c = tileCenter(ZONE_SPAWN[zone].x, ZONE_SPAWN[zone].y);
    g.px = c.x; g.py = c.y; g.zone = zone;
    g.graceUntil = performance.now() + 2500;
    setZoneId(zone);
  };

  /** Tells the server which zone we are in. One request at a time so replies can't arrive out of order. */
  const flushZoneSync = useCallback(async () => {
    const g = game.current;
    const { queryClient: qc, addToActionLog: log } = latest.current;
    const id = g.charId;
    if (!id || g.inFlight || g.zone === g.confirmedZone || performance.now() < g.nextSyncAt) return;
    const target = g.zone;
    g.inFlight = true;
    try {
      const res = await apiRequest('POST', `/api/characters/${id}/move`, { locationId: target });
      const updated = (await res.json()) as Character;
      g.confirmedZone = target;
      qc.setQueryData(['/api/characters', id], updated);
    } catch (err) {
      g.nextSyncAt = performance.now() + 3000;
      log(err instanceof Error ? err.message.replace(/^\d+:\s*/, '').replace(/^\{"message":"(.*)"\}$/, '$1') : 'Could not travel', 'error');
      if (g.charId === id) placePlayer(g.confirmedZone ?? 'village');
    } finally {
      g.inFlight = false;
    }
  }, []);

  // Place the player when a character loads, and follow server-side moves (respawn after death)
  const serverLocation = character?.currentLocationId;
  const characterId = character?.id;
  useEffect(() => {
    const g = game.current;
    const { character: char, locations: locs } = latest.current;
    if (!char || !serverLocation) return;
    const level = levelFromExperience(char.experience);

    let target: ZoneId = isZoneId(serverLocation) ? serverLocation : 'village';
    if (level < minLevelOf(target, locs)) target = 'village';

    if (g.charId !== char.id || !g.ready) {
      g.charId = char.id;
      g.ready = true;
      g.engaged = null;
      g.starting = false;
      g.confirmedZone = target === serverLocation ? target : null; // null => tell the server
      placePlayer(target);
      return;
    }
    if (g.inFlight || g.zone !== g.confirmedZone) return; // our own move is still syncing
    if (serverLocation !== g.zone) placePlayer(target);
    if (target !== serverLocation) g.confirmedZone = null;
    else g.confirmedZone = target;
  }, [serverLocation, characterId]);

  // Populate the world with enemies from the API
  useEffect(() => {
    if (enemyDefs.length === 0) return;
    const key = enemyDefs.map(e => `${e.id}:${e.locationId}`).join('|');
    const g = game.current;
    if (g.spawnKey === key) return;
    g.spawnKey = key;
    const entities: Entity[] = [];
    for (const region of Object.keys(REGIONS) as RegionId[]) {
      const defs = enemyDefs.filter(e => e.locationId === region);
      if (defs.length === 0) continue;
      // Round-robin the enemy types so they are mixed across the region
      const countOf = (d: Enemy) => PER_TYPE_COUNT[d.id] ?? DEFAULT_PER_TYPE;
      const list: Enemy[] = [];
      const most = Math.max(...defs.map(countOf));
      for (let k = 0; k < most; k++) {
        for (const def of defs) if (k < countOf(def)) list.push(def);
      }
      const tiles = pickSpawnTiles(region, list.length, seedFor(region));
      tiles.forEach((t, i) => {
        const c = tileCenter(t.x, t.y);
        const def = list[i];
        entities.push({
          uid: `${def.id}-${region}-${i}`, def, region, hx: c.x, hy: c.y, x: c.x, y: c.y,
          tx: c.x, ty: c.y, wait: 1 + (i % 4), alive: true, respawnAt: 0, moving: false, chasing: false,
        });
      });
    }
    g.entities = entities;
  }, [enemyDefs]);

  // Keep the character fresh while an enemy is hitting us, so the HP bar and death modal are accurate
  const lastHit = combatSession?.lastEnemyAttackAt;
  const defeated = !!combat && 'defeated' in combat && !!combat.defeated;
  useEffect(() => {
    if (!state.characterId) return;
    if (combatActive || defeated) {
      queryClient.invalidateQueries({ queryKey: ['/api/characters', state.characterId] });
    }
  }, [lastHit, defeated, combatActive, state.characterId, queryClient]);

  // When a fight ends, remove the enemy if we won; otherwise give some breathing room
  const prevActive = useRef(false);
  useEffect(() => {
    const g = game.current;
    if (prevActive.current && !combatActive) {
      const eng = g.engaged;
      g.engaged = null;
      const char = queryClient.getQueryData<Character>(['/api/characters', state.characterId]);
      const ent = eng ? g.entities.find(e => e.uid === eng.uid) : undefined;
      if (eng && ent && char) {
        const now = performance.now();
        if (char.experience > eng.xpBefore) {
          ent.alive = false;
          ent.chasing = false;
          ent.respawnAt = now + (ent.def.id === 'training_dummy' ? 8000 : 25000);
        } else {
          g.graceUntil = now + 4000;
          // Step away from the enemy we just ran from
          const dx = g.px - ent.x, dy = g.py - ent.y;
          const len = Math.hypot(dx, dy) || 1;
          for (let d = 64; d >= 16; d -= 16) {
            const nx = g.px + (dx / len) * d, ny = g.py + (dy / len) * d;
            if (!collidesBox(nx, ny, PLAYER_HALF) && zonesOverlapping(nx, ny, PLAYER_HALF).every(z => z === g.zone)) {
              g.px = nx; g.py = ny;
              break;
            }
          }
        }
      }
    }
    prevActive.current = combatActive;
  }, [combatActive, queryClient, state.characterId]);

  // Input + game loop
  useEffect(() => {
    const g = game.current;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const mini = getMinimap();

    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const dir = KEY_MAP[e.code];
      if (dir) { g.keys.add(dir); e.preventDefault(); }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = KEY_MAP[e.code];
      if (dir) g.keys.delete(dir);
    };
    const onBlur = () => g.keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const gateMessage = (zone: ZoneId, level: number, now: number) => {
      if (now - g.lastGateMsg < 2500) return;
      g.lastGateMsg = now;
      const { locations: locs, addToActionLog: log } = latest.current;
      const need = minLevelOf(zone, locs);
      const text = `${zoneName(zone, locs)} needs level ${need} (you are level ${level})`;
      log(text, 'error');
      g.banner = { text, until: now + 2200 };
    };

    const tryMovePlayer = (dx: number, dy: number, level: number, now: number): boolean => {
      const nx = g.px + dx, ny = g.py + dy;
      if (collidesBox(nx, ny, PLAYER_HALF)) return false;
      const { locations: locs } = latest.current;
      for (const z of zonesOverlapping(nx, ny, PLAYER_HALF)) {
        if (!z) return false;
        if (level < minLevelOf(z, locs)) { gateMessage(z, level, now); return false; }
      }
      g.px = nx; g.py = ny;
      return true;
    };

    const tryMoveEntity = (e: Entity, dx: number, dy: number): boolean => {
      const nx = e.x + dx, ny = e.y + dy;
      if (collidesBox(nx, ny, ENEMY_HALF)) return false;
      if (zonesOverlapping(nx, ny, ENEMY_HALF).some(z => z !== e.region)) return false; // stay home, off plazas
      e.x = nx; e.y = ny;
      return true;
    };

    const startFight = (ent: Entity) => {
      const { character: char, queryClient: qc, addToActionLog: log, combatKey: ck } = latest.current;
      if (!char) return;
      g.starting = true;
      g.engaged = { uid: ent.uid, xpBefore: char.experience };
      (async () => {
        try {
          const res = await apiRequest('POST', `/api/characters/${char.id}/combat/start`, { enemyId: ent.def.id });
          const session = (await res.json()) as CombatSession;
          // Drop any poll that was already in flight so a stale "no combat" reply can't overwrite this
          await qc.cancelQueries({ queryKey: ck });
          qc.setQueryData(ck, session);
          log(`${ent.def.name} attacks! Combat has begun!`, 'combat');
        } catch (err) {
          g.engaged = null;
          g.graceUntil = performance.now() + 3000;
          log(err instanceof Error ? err.message : 'Could not start combat', 'error');
        } finally {
          g.starting = false;
        }
      })();
    };

    let raf = 0;
    let last = performance.now();

    const update = (dt: number, now: number) => {
      const { character: char, combatActive: inCombat } = latest.current;
      if (!char || !g.ready || g.charId !== char.id) return;
      const level = levelFromExperience(char.experience);
      const paused = inCombat || g.starting || char.health <= 0;

      // Player movement
      let ix = 0, iy = 0;
      if (g.keys.has('left')) ix -= 1;
      if (g.keys.has('right')) ix += 1;
      if (g.keys.has('up')) iy -= 1;
      if (g.keys.has('down')) iy += 1;
      g.moving = false;
      if (!paused && (ix || iy)) {
        const len = Math.hypot(ix, iy);
        const sx = (ix / len) * PLAYER_SPEED * dt, sy = (iy / len) * PLAYER_SPEED * dt;
        const movedX = sx !== 0 && tryMovePlayer(sx, 0, level, now);
        const movedY = sy !== 0 && tryMovePlayer(0, sy, level, now);
        g.moving = movedX || movedY;
        if (Math.abs(ix) >= Math.abs(iy) && ix) g.dir = ix < 0 ? 'left' : 'right';
        else if (iy) g.dir = iy < 0 ? 'up' : 'down';
      }

      // Zone change
      const z = zoneAtPx(g.px, g.py);
      if (z && z !== g.zone) {
        const { locations: locs, addToActionLog: log } = latest.current;
        g.zone = z;
        g.banner = { text: zoneName(z, locs), until: now + 2000 };
        log(`You entered ${zoneName(z, locs)}.`, 'info');
        setZoneId(z);
      }
      flushZoneSync();

      // Enemies
      for (const e of g.entities) {
        if (!e.alive) {
          if (now >= e.respawnAt && Math.hypot(g.px - e.hx, g.py - e.hy) > 160) {
            e.alive = true; e.x = e.hx; e.y = e.hy; e.chasing = false;
          }
          continue;
        }
        const isDummy = e.def.id === 'training_dummy';
        const dToPlayer = Math.hypot(g.px - e.x, g.py - e.y);
        const playerInRegion = g.zone === e.region; // shop plazas are safe ground
        const canAggro = !isDummy && !paused && playerInRegion && now >= g.graceUntil;

        e.moving = false;
        if (canAggro && dToPlayer < AGGRO_RADIUS && Math.hypot(e.x - e.hx, e.y - e.hy) < LEASH_RADIUS) {
          e.chasing = true;
          const dx = (g.px - e.x) / dToPlayer, dy = (g.py - e.y) / dToPlayer;
          const mx = tryMoveEntity(e, dx * CHASE_SPEED * dt, 0);
          const my = tryMoveEntity(e, 0, dy * CHASE_SPEED * dt);
          e.moving = mx || my;
        } else if (!isDummy) {
          e.chasing = false;
          e.wait -= dt;
          if (e.wait <= 0) {
            const ang = Math.random() * Math.PI * 2;
            const dist = 20 + Math.random() * 70;
            e.tx = e.hx + Math.cos(ang) * dist;
            e.ty = e.hy + Math.sin(ang) * dist;
            e.wait = 1.5 + Math.random() * 3;
          }
          const dx = e.tx - e.x, dy = e.ty - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 3) {
            const mx = tryMoveEntity(e, (dx / d) * WANDER_SPEED * dt, 0);
            const my = tryMoveEntity(e, 0, (dy / d) * WANDER_SPEED * dt);
            e.moving = mx || my;
            if (!mx && !my) e.wait = Math.min(e.wait, 0.4); // blocked: pick a new target soon
          }
        }

        // Contact starts a fight (dummies too: walk into them to practise)
        if (!paused && playerInRegion && now >= g.graceUntil && dToPlayer < CONTACT_RADIUS) {
          startFight(e);
          break;
        }
      }
    };

    const render = (now: number) => {
      const { character: char } = latest.current;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      if (!char || !g.ready) return;

      const camX = Math.max(0, Math.min(WORLD_W * TILE - VIEW_W, g.px - VIEW_W / 2));
      const camY = Math.max(0, Math.min(WORLD_H * TILE - VIEW_H, g.py - VIEW_H / 2));
      drawWorld(ctx, camX, camY, now);

      type Drawable = { y: number; draw: () => void };
      const list: Drawable[] = [];
      for (const e of g.entities) {
        if (!e.alive) continue;
        const sx = e.x - camX, sy = e.y - camY;
        if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
        const near = Math.hypot(g.px - e.x, g.py - e.y) < 110;
        list.push({ y: e.y, draw: () => drawEnemy(ctx, sx, sy, e.def.icon, e.def.name, e.moving, e.chasing, near, now) });
      }
      list.push({ y: g.py, draw: () => drawHero(ctx, g.px - camX, g.py - camY, g.dir, g.moving, now, char.class) });
      list.sort((a, b) => a.y - b.y).forEach(d => d.draw());

      // HUD: name, level, health
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(8, 8, 172, 40);
      ctx.fillStyle = '#ffd700';
      ctx.fillText(`${char.name.toUpperCase().slice(0, 12)}  LV ${levelFromExperience(char.experience)}`, 14, 14);
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(14, 28, 160, 12);
      ctx.fillStyle = '#dc143c';
      ctx.fillRect(14, 28, Math.round(160 * Math.max(0, Math.min(1, char.health / char.maxHealth))), 12);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${Math.max(0, char.health)}/${char.maxHealth}`, 18, 31);

      // Minimap
      const mw = WORLD_W * MINI_SCALE, mh = WORLD_H * MINI_SCALE;
      const mx = VIEW_W - mw - 10, my = 10;
      ctx.fillStyle = '#000';
      ctx.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
      ctx.drawImage(mini, mx, my);
      for (const e of g.entities) {
        if (!e.alive || e.def.id === 'training_dummy') continue;
        ctx.fillStyle = '#ff3030';
        ctx.fillRect(mx + Math.floor(e.x / TILE) * MINI_SCALE, my + Math.floor(e.y / TILE) * MINI_SCALE, 2, 2);
      }
      ctx.fillStyle = '#ffd700';
      ctx.fillRect(mx + Math.floor(g.px / TILE) * MINI_SCALE - 1, my + Math.floor(g.py / TILE) * MINI_SCALE - 1, 4, 4);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        mx + (camX / TILE) * MINI_SCALE, my + (camY / TILE) * MINI_SCALE,
        (VIEW_W / TILE) * MINI_SCALE, (VIEW_H / TILE) * MINI_SCALE,
      );

      // Zone banner
      if (g.banner && now < g.banner.until) {
        const a = Math.min(1, (g.banner.until - now) / 500);
        ctx.globalAlpha = a;
        ctx.font = '12px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = ctx.measureText(g.banner.text).width + 24;
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(VIEW_W / 2 - w / 2, VIEW_H - 64, w, 28);
        ctx.fillStyle = '#ffd700';
        ctx.fillText(g.banner.text, VIEW_W / 2, VIEW_H - 50);
        ctx.globalAlpha = 1;
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt, now);
      render(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      g.keys.clear();
    };
  }, [flushZoneSync]);

  const hold = (dir: Dir, down: boolean) => {
    const keys = game.current.keys;
    if (down) keys.add(dir); else keys.delete(dir);
  };
  const padButton = (dir: Dir, label: string, className: string) => (
    <button
      type="button"
      aria-label={`Move ${dir}`}
      className={`pixel-button pixel-border bg-primary text-primary-foreground w-14 h-12 text-lg select-none ${className}`}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => { e.preventDefault(); hold(dir, true); }}
      onPointerUp={() => hold(dir, false)}
      onPointerLeave={() => hold(dir, false)}
      onPointerCancel={() => hold(dir, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );

  const level = character ? levelFromExperience(character.experience) : 1;
  const need = minLevelOf(zoneId, locations);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-accent" data-testid="text-current-location">
          📍 {zoneName(zoneId, locations)}
          <span className="text-muted-foreground ml-2">Lv {need}+</span>
        </div>
        <div className="text-[10px] text-muted-foreground">
          WASD / ARROWS to walk · touch an enemy to fight · shop plazas are safe
        </div>
      </div>

      <div className="relative pixel-border bg-black overflow-hidden" data-testid="world-view">
        <canvas
          ref={canvasRef}
          width={VIEW_W}
          height={VIEW_H}
          className="block w-full"
          style={{ imageRendering: 'pixelated', aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
          tabIndex={0}
          aria-label="QuestForge world map. Use WASD or the arrow keys to walk."
        />
        {combatActive && (
          <div className="absolute inset-x-2 bottom-2 sm:inset-x-auto sm:right-2 sm:top-24 sm:bottom-auto sm:w-64 max-h-[90%] overflow-auto z-10">
            <CombatPanel />
          </div>
        )}
        {character && character.health <= 0 && (
          <div className="absolute inset-0 bg-black/50 pointer-events-none" />
        )}
      </div>

      {/* Touch controls */}
      <div className="flex justify-center md:hidden">
        <div className="grid grid-cols-3 gap-1">
          <div />
          {padButton('up', '↑', '')}
          <div />
          {padButton('left', '←', '')}
          <div className="w-14 h-12" />
          {padButton('right', '→', '')}
          <div />
          {padButton('down', '↓', '')}
          <div />
        </div>
      </div>
      <div className="text-[10px] text-muted-foreground text-center">
        Your level: {level}. Dark Forest opens at level 5, the Ancient Ruins at level 15.
      </div>
    </div>
  );
}
