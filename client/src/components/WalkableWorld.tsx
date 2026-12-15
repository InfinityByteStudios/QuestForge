import { useCallback, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Character, CharacterQuest, CombatSession, Enemy, Location, Quest } from '@shared/schema';
import { levelFromExperience } from '@shared/leveling';
import {
  TILE, WORLD_W, WORLD_H, REGIONS, ZONE_SPAWN, ZONE_INFO, BOSS_SPAWN,
  collidesBox, zoneAt, zoneAtPx, shopDoor, shopDoorAt, SHOPS, zonesOverlapping, tileCenter, pickSpawnTiles, isZoneId, findPath,
  type ZoneId, type RegionId,
} from '@shared/world';
import { NPCS } from '@shared/npcs';
import { CHESTS } from '@shared/chests';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { checkAchievements } from '@/lib/achievements';
import { CombatPanel } from '@/components/CombatPanel';
import { runtime, resetRuntime } from '@/game/runtime';
import {
  getTerrain, drawAnimated, drawAmbient, drawLighting, darknessAt, drawHero, drawEnemy, drawNpc,
  drawWaypoint, drawDestination, outlinedText, type Dir, type QuestMark,
} from '@/game/draw';

const PLAYER_HALF = 9;
const ENEMY_HALF = 10;
const PLAYER_SPEED = 130; // px / second
const WANDER_SPEED = 36;
const CHASE_SPEED = 78;
const AGGRO_RADIUS = 130;
const LEASH_RADIUS = 260;
const CONTACT_RADIUS = 24;
const TALK_RADIUS = 44;
const CHEST_RADIUS = 40;
const BOSS_ID = 'bone_king';
const PER_TYPE_COUNT: Record<string, number> = { training_dummy: 3, rat: 4 };
const DEFAULT_PER_TYPE = 6;
/** Regions are big now, so each enemy type gets more spawns the more ground there is to cover. */
const REGION_DENSITY: Record<RegionId, number> = { training_grounds: 1.5, village: 1.5, forest: 2.6, ruins: 2.2 };

interface Entity {
  uid: string;
  def: Enemy;
  region: RegionId;
  boss: boolean;
  hx: number; hy: number; // home
  x: number; y: number;
  tx: number; ty: number; // wander target
  wait: number;
  alive: boolean;
  respawnAt: number;
  moving: boolean;
  chasing: boolean;
}

interface Floater { text: string; x: number; y: number; until: number; color: string }

interface WorldState {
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
  banner: { text: string; sub?: string; until: number } | null;
  onDoor: boolean;
  lastGateMsg: number;
  path: Array<{ x: number; y: number }>;
  pathStuck: number;
  pendingTalk: string | null;
  dest: { x: number; y: number } | null;
  floaters: Floater[];
  nextWaypointAt: number;
  nextRuntimeSyncAt: number;
  busy: boolean; // a chest / potion request is in flight
  camX: number; camY: number;
}

const KEY_MAP: Record<string, string> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

const PANEL_KEYS: Record<string, 'inventory' | 'quests' | 'achievements' | 'map' | 'crafting' | 'help'> = {
  KeyI: 'inventory', KeyJ: 'quests', KeyK: 'achievements', KeyM: 'map', KeyC: 'crafting', KeyH: 'help',
};

function seedFor(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
}

const cleanError = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message.replace(/^\d+:\s*/, '').replace(/^\{"message":"(.*)"\}$/, '$1') : fallback;

export function WalkableWorld() {
  const { state, dispatch, addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
  const { data: allQuests = [] } = useQuery<Quest[]>({
    queryKey: ['/api/quests'],
    queryFn: async () => (await apiRequest('GET', '/api/quests')).json(),
  });
  const { data: characterQuests = [] } = useQuery<CharacterQuest[]>({
    queryKey: ['/api/characters', state.characterId, 'quests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${state.characterId}/quests`)).json(),
    enabled: !!state.characterId,
    refetchInterval: 4000,
  });
  const { data: chestInfo } = useQuery<{ opened: string[]; total: number }>({
    queryKey: ['/api/characters', state.characterId, 'chests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${state.characterId}/chests`)).json(),
    enabled: !!state.characterId,
  });

  const combatSession = combat && 'enemyId' in combat ? combat : null;
  const combatActive = !!combatSession && combatSession.active !== false;

  const game = useRef<WorldState>({
    charId: null, ready: false, px: 0, py: 0, dir: 'down', moving: false,
    zone: 'village', confirmedZone: null, inFlight: false, nextSyncAt: 0,
    entities: [], spawnKey: '', keys: new Set(), graceUntil: 0, engaged: null,
    starting: false, onDoor: false, banner: null, lastGateMsg: 0, path: [], pathStuck: 0, pendingTalk: null,
    dest: null, floaters: [], nextWaypointAt: 0, nextRuntimeSyncAt: 0, busy: false, camX: 0, camY: 0,
  });

  const uiOpen = !!state.panel || !!state.dialogNpcId || state.tutorial === 'offer';

  // Latest values for the animation loop, which is set up once
  const latest = useRef({
    character, combatActive, locations, addToActionLog, queryClient, characterKey, combatKey, dispatch,
    zoom: state.zoom, dayNight: state.dayNight, uiOpen, panel: state.panel, dialogNpcId: state.dialogNpcId,
    allQuests, characterQuests,
  });
  latest.current = {
    character, combatActive, locations, addToActionLog, queryClient, characterKey, combatKey, dispatch,
    zoom: state.zoom, dayNight: state.dayNight, uiOpen, panel: state.panel, dialogNpcId: state.dialogNpcId,
    allQuests, characterQuests,
  };

  // Fresh runtime whenever the active character changes
  useEffect(() => {
    resetRuntime();
    runtime.ready = !!game.current.ready;
    return () => resetRuntime();
  }, [state.characterId]);

  // Keep the shared runtime's chest list in sync with the server
  useEffect(() => {
    if (chestInfo) runtime.openedChests = new Set(chestInfo.opened);
  }, [chestInfo]);

  const minLevelOf = (zone: ZoneId, locs: Location[]) =>
    locs.find(l => l.id === zone)?.levelRecommendation ?? ZONE_INFO[zone].minLevel;
  const zoneName = (zone: ZoneId, locs: Location[]) =>
    locs.find(l => l.id === zone)?.name ?? ZONE_INFO[zone].name;

  const placePlayer = (zone: ZoneId) => {
    const g = game.current;
    const c = tileCenter(ZONE_SPAWN[zone].x, ZONE_SPAWN[zone].y);
    g.px = c.x; g.py = c.y; g.zone = zone;
    g.path = []; g.dest = null; g.pendingTalk = null;
    g.graceUntil = performance.now() + 2500;
    runtime.zone = zone;
  };

  const celebrate = (titles: string[]) => {
    const { addToActionLog: log } = latest.current;
    for (const t of titles) {
      log(`Achievement unlocked: ${t}!`, 'success');
      game.current.banner = { text: 'ACHIEVEMENT', sub: t, until: performance.now() + 3200 };
    }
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
      checkAchievements(id, 'zone_enter', { zoneId: target }).then(titles => { if (titles.length) celebrate(titles); }).catch(() => {});
    } catch (err) {
      g.nextSyncAt = performance.now() + 3000;
      log(cleanError(err, 'Could not travel'), 'error');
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
      runtime.ready = true;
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
      const defs = enemyDefs.filter(e => e.locationId === region && e.id !== BOSS_ID);
      if (defs.length === 0) continue;
      // Round-robin the enemy types so they are mixed across the region
      const countOf = (d: Enemy) => Math.ceil((PER_TYPE_COUNT[d.id] ?? DEFAULT_PER_TYPE) * REGION_DENSITY[region]);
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
          uid: `${def.id}-${region}-${i}`, def, region, boss: false, hx: c.x, hy: c.y, x: c.x, y: c.y,
          tx: c.x, ty: c.y, wait: 1 + (i % 4), alive: true, respawnAt: 0, moving: false, chasing: false,
        });
      });
    }
    const bossDef = enemyDefs.find(e => e.id === BOSS_ID);
    if (bossDef) {
      const c = tileCenter(BOSS_SPAWN.x, BOSS_SPAWN.y);
      entities.push({
        uid: `${BOSS_ID}-ruins`, def: bossDef, region: 'ruins', boss: true, hx: c.x, hy: c.y, x: c.x, y: c.y,
        tx: c.x, ty: c.y, wait: 3, alive: true, respawnAt: 0, moving: false, chasing: false,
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
    if (!prevActive.current && combatActive) runtime.stats.fights++;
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
          ent.respawnAt = now + (ent.boss ? 120000 : ent.def.id === 'training_dummy' ? 8000 : 25000);
          g.floaters.push({ text: `+${char.experience - eng.xpBefore} XP`, x: g.px, y: g.py - 26, until: now + 1600, color: '#ffd700' });
          queryClient.invalidateQueries({ queryKey: ['/api/characters', state.characterId, 'quests'] });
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

  // Actions the HUD and hotkeys can trigger ------------------------------------

  const quaffPotion = useCallback(async () => {
    const g = game.current;
    const { character: char, queryClient: qc, addToActionLog: log } = latest.current;
    if (!char || g.busy) return;
    if (char.health >= char.maxHealth) { log('You are already at full health.', 'info'); return; }
    const pick = ['health_potion', 'elixir', 'herb'].find(id => char.inventory?.some(i => i.id === id && i.quantity > 0));
    if (!pick) { log('You have no potions or herbs. Visit a shop or brew some (C).', 'error'); return; }
    g.busy = true;
    try {
      const res = await apiRequest('POST', `/api/characters/${char.id}/use-item`, { itemId: pick });
      const out = await res.json();
      qc.setQueryData(['/api/characters', char.id], out.character);
      log(out.message, 'success');
      g.floaters.push({ text: `+${out.character.health - char.health} HP`, x: g.px, y: g.py - 26, until: performance.now() + 1500, color: '#5be07a' });
    } catch (err) {
      log(cleanError(err, 'Could not use item'), 'error');
    } finally {
      g.busy = false;
    }
  }, []);

  const openChest = useCallback(async (chestId: string) => {
    const g = game.current;
    const { character: char, queryClient: qc, addToActionLog: log } = latest.current;
    if (!char || g.busy || runtime.openedChests.has(chestId)) return;
    g.busy = true;
    try {
      const res = await apiRequest('POST', `/api/characters/${char.id}/chests/${chestId}/open`, {});
      const out = await res.json();
      runtime.openedChests.add(chestId);
      qc.setQueryData(['/api/characters', char.id], out.character);
      qc.invalidateQueries({ queryKey: ['/api/characters', char.id, 'chests'] });
      const loot = [`${out.gold} gold`, ...(out.items as string[])].join(', ');
      log(`You found a hidden chest: ${loot}!`, 'success');
      g.banner = { text: 'TREASURE!', sub: loot, until: performance.now() + 2800 };
      g.floaters.push({ text: `+${out.gold} G`, x: g.px, y: g.py - 26, until: performance.now() + 1600, color: '#ffd700' });
      checkAchievements(char.id, 'chest_open', { chestsOpened: out.openedCount, chestsTotal: out.total })
        .then(titles => { if (titles.length) celebrate(titles); }).catch(() => {});
    } catch (err) {
      const msg = cleanError(err, 'Could not open the chest');
      if (/already opened/i.test(msg)) runtime.openedChests.add(chestId);
      log(msg, 'error');
    } finally {
      g.busy = false;
    }
  }, []);

  // Input + game loop ----------------------------------------------------------
  useEffect(() => {
    const g = game.current;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const terrain = getTerrain();
    let dpr = window.devicePixelRatio || 1;
    let vw = 640, vh = 448, scale = 1;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(r.width * dpr));
      canvas.height = Math.max(1, Math.floor(r.height * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const typing = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };

    const interact = () => {
      const { dialogNpcId, uiOpen: blocked } = latest.current;
      if (blocked || dialogNpcId) return;
      if (runtime.nearNpc) {
        runtime.stats.talked++;
        g.path = []; g.dest = null;
        latest.current.dispatch({ type: 'SET_DIALOG', payload: runtime.nearNpc });
      } else if (runtime.nearChest) {
        openChest(runtime.nearChest);
      } else if (runtime.nearDoor) {
        g.path = []; g.dest = null;
        latest.current.dispatch({ type: 'SET_PANEL', payload: 'shop' });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const { dispatch: d, panel, dialogNpcId, zoom } = latest.current;
      if (e.code === 'Escape') {
        if (panel || dialogNpcId) d({ type: 'SET_PANEL', payload: null }), d({ type: 'SET_DIALOG', payload: null });
        else d({ type: 'SET_PANEL', payload: 'menu' });
        return;
      }
      const dir = KEY_MAP[e.code];
      if (dir) { g.keys.add(dir); e.preventDefault(); return; }
      if (dialogNpcId) return; // the dialogue box owns the keyboard
      const panelKey = PANEL_KEYS[e.code];
      if (panelKey) { d({ type: 'TOGGLE_PANEL', payload: panelKey }); e.preventDefault(); return; }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') { d({ type: 'SET_ZOOM', payload: zoom + 1 }); return; }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') { d({ type: 'SET_ZOOM', payload: zoom - 1 }); return; }
      if (panel) return;
      if (e.code === 'KeyE') { interact(); e.preventDefault(); }
      else if (e.code === 'KeyQ') quaffPotion();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const dir = KEY_MAP[e.code];
      if (dir) g.keys.delete(dir);
    };
    const onBlur = () => g.keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let lastWheel = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheel < 140) return;
      lastWheel = now;
      const { dispatch: d, zoom } = latest.current;
      d({ type: 'SET_ZOOM', payload: zoom + (e.deltaY < 0 ? 1 : -1) });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const levelNow = () => {
      const c = latest.current.character;
      return c ? levelFromExperience(c.experience) : 1;
    };
    const canWalkTo = (x: number, y: number) => {
      const z = zoneAt(x, y);
      return !!z && levelNow() >= minLevelOf(z, latest.current.locations);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || latest.current.uiOpen || !g.ready) return;
      const { character: char, combatActive: inCombat } = latest.current;
      if (!char || inCombat || char.health <= 0) return;
      const r = canvas.getBoundingClientRect();
      const wx = g.camX + ((e.clientX - r.left) / r.width) * vw;
      const wy = g.camY + ((e.clientY - r.top) / r.height) * vh;
      const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return;
      // Clicking a person walks up to them and starts the conversation
      const npc = NPCS.find(n => Math.hypot(tileCenter(n.x, n.y).x - wx, tileCenter(n.x, n.y).y - wy) < 22);
      const goalX = npc ? npc.x : tx, goalY = npc ? npc.y : ty;
      const sx = Math.floor(g.px / TILE), sy = Math.floor(g.py / TILE);
      if (npc && Math.hypot(g.px - tileCenter(npc.x, npc.y).x, g.py - tileCenter(npc.x, npc.y).y) < TALK_RADIUS) {
        runtime.nearNpc = npc.id; interact(); return;
      }
      const path = findPath(sx, sy, goalX, goalY, canWalkTo);
      if (!path || path.length === 0) {
        if (!path) latest.current.addToActionLog('There is no way to walk there.', 'info');
        return;
      }
      g.path = path;
      g.pathStuck = 0;
      g.pendingTalk = npc ? npc.id : null;
      const last = path[path.length - 1];
      const c = tileCenter(last.x, last.y);
      g.dest = { x: c.x, y: c.y };
      runtime.stats.clicksToTravel++;
    };
    canvas.addEventListener('pointerdown', onPointerDown);

    const gateMessage = (zone: ZoneId, level: number, now: number) => {
      if (now - g.lastGateMsg < 2500) return;
      g.lastGateMsg = now;
      const { locations: locs, addToActionLog: log } = latest.current;
      const need = minLevelOf(zone, locs);
      const text = `${zoneName(zone, locs)} needs level ${need} (you are level ${level})`;
      log(text, 'error');
      g.banner = { text: 'LOCKED', sub: text, until: now + 2400 };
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
      g.path = []; g.dest = null; g.pendingTalk = null;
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

    const markFor = (npcQuests: string[]): QuestMark => {
      const { allQuests: quests, characterQuests: cqs } = latest.current;
      let available = false;
      for (const qid of npcQuests) {
        if (!quests.some(q => q.id === qid)) continue;
        const cq = cqs.find(c => c.questId === qid);
        if (cq && cq.active && !cq.completed) return 'active';
        if (!cq) available = true;
      }
      return available ? 'available' : 'none';
    };

    const updateWaypoint = (now: number) => {
      if (now < g.nextWaypointAt) return;
      g.nextWaypointAt = now + 500;
      const { allQuests: quests, characterQuests: cqs } = latest.current;
      const active = cqs.filter(c => c.active && !c.completed);
      for (const cq of active) {
        const quest = quests.find(q => q.id === cq.questId);
        if (!quest || quest.type !== 'kill') continue;
        let best: Entity | null = null, bd = Infinity;
        for (const e of g.entities) {
          if (!e.alive || e.def.id !== quest.target) continue;
          const d = Math.hypot(e.x - g.px, e.y - g.py);
          if (d < bd) { bd = d; best = e; }
        }
        if (best) { runtime.waypoint = { x: best.x, y: best.y, label: quest.title }; return; }
      }
      runtime.waypoint = null;
    };

    let raf = 0;
    let last = performance.now();

    const update = (dt: number, now: number) => {
      const { character: char, uiOpen: blocked } = latest.current;
      if (!char || !g.ready || g.charId !== char.id) return;
      const level = levelFromExperience(char.experience);
      const paused = g.starting || char.health <= 0 || blocked;

      // Player movement: keys first, then a click-to-travel route
      let ix = 0, iy = 0;
      if (g.keys.has('left')) ix -= 1;
      if (g.keys.has('right')) ix += 1;
      if (g.keys.has('up')) iy -= 1;
      if (g.keys.has('down')) iy += 1;
      const manual = ix !== 0 || iy !== 0;
      if (manual || paused) { g.path = []; g.dest = null; g.pendingTalk = manual ? null : g.pendingTalk; }
      g.moving = false;
      let routeActive = false;
      if (!paused && !manual && g.path.length > 0) {
        const wp = g.path[0];
        const c = tileCenter(wp.x, wp.y);
        const dx = c.x - g.px, dy = c.y - g.py;
        const dist = Math.hypot(dx, dy);
        if (dist < 3) {
          g.path.shift();
          g.pathStuck = 0;
          if (g.path.length === 0) {
            g.dest = null;
            if (g.pendingTalk) {
              const npc = NPCS.find(n => n.id === g.pendingTalk);
              g.pendingTalk = null;
              if (npc) { runtime.stats.talked++; latest.current.dispatch({ type: 'SET_DIALOG', payload: npc.id }); }
            }
          }
        } else {
          ix = dx / dist; iy = dy / dist;
          routeActive = true;
        }
      }
      if (!paused && (ix || iy)) {
        const len = Math.hypot(ix, iy);
        const sx = (ix / len) * PLAYER_SPEED * dt, sy = (iy / len) * PLAYER_SPEED * dt;
        const movedX = sx !== 0 && tryMovePlayer(sx, 0, level, now);
        const movedY = sy !== 0 && tryMovePlayer(0, sy, level, now);
        g.moving = movedX || movedY;
        if (g.moving) runtime.stats.steps += dt * PLAYER_SPEED;
        if (routeActive && !g.moving) {
          g.pathStuck++;
          if (g.pathStuck > 12) { g.path = []; g.dest = null; g.pendingTalk = null; }
        }
        if (Math.abs(ix) >= Math.abs(iy) && ix) g.dir = ix < 0 ? 'left' : 'right';
        else if (iy) g.dir = iy < 0 ? 'up' : 'down';
      }

      // Zone change
      const z = zoneAtPx(g.px, g.py);
      if (z && z !== g.zone) {
        const { locations: locs, addToActionLog: log } = latest.current;
        g.zone = z;
        runtime.zone = z;
        g.banner = { text: zoneName(z, locs), sub: `Level ${minLevelOf(z, locs)}+`, until: now + 2400 };
        log(`You entered ${zoneName(z, locs)}.`, 'info');
      }
      flushZoneSync();

      // Who can I talk to / what can I open?
      runtime.px = g.px; runtime.py = g.py; runtime.moving = g.moving;
      let nearNpc: string | null = null, nd = TALK_RADIUS;
      for (const n of NPCS) {
        const c = tileCenter(n.x, n.y);
        const d = Math.hypot(c.x - g.px, c.y - g.py);
        if (d < nd) { nd = d; nearNpc = n.id; }
      }
      runtime.nearNpc = paused && !blocked ? null : nearNpc;
      let nearChest: string | null = null, cd = CHEST_RADIUS;
      for (const ch of CHESTS) {
        if (runtime.openedChests.has(ch.id)) continue;
        const c = tileCenter(ch.x, ch.y);
        const d = Math.hypot(c.x - g.px, c.y - g.py);
        if (d < cd) { cd = d; nearChest = ch.id; }
      }
      runtime.nearChest = nearNpc ? null : nearChest;
      let nearDoor: string | null = null;
      for (const id of Object.keys(SHOPS) as Array<keyof typeof SHOPS>) {
        const d = shopDoor(id), c = tileCenter(d.x, d.y);
        if (Math.hypot(c.x - g.px, c.y - g.py) < TILE * 1.4) nearDoor = id;
      }
      runtime.nearDoor = nearNpc || nearChest ? null : nearDoor;
      // Stepping onto a door tile walks you inside
      const onDoor = shopDoorAt(Math.floor(g.px / TILE), Math.floor(g.py / TILE));
      if (onDoor && !g.onDoor && !blocked) {
        g.path = []; g.dest = null;
        latest.current.dispatch({ type: 'SET_PANEL', payload: 'shop' });
      }
      g.onDoor = !!onDoor;

      if (runtime.request.interact) { runtime.request.interact = false; interact(); }
      if (runtime.request.potion) { runtime.request.potion = false; quaffPotion(); }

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
        const aggro = e.boss ? 150 : AGGRO_RADIUS;
        const leash = e.boss ? 380 : LEASH_RADIUS;
        const chaseSpeed = e.boss ? 64 : CHASE_SPEED;
        const contact = e.boss ? 34 : CONTACT_RADIUS;

        e.moving = false;
        if (canAggro && dToPlayer < aggro && Math.hypot(e.x - e.hx, e.y - e.hy) < leash) {
          e.chasing = true;
          const dx = (g.px - e.x) / dToPlayer, dy = (g.py - e.y) / dToPlayer;
          const mx = tryMoveEntity(e, dx * chaseSpeed * dt, 0);
          const my = tryMoveEntity(e, 0, dy * chaseSpeed * dt);
          e.moving = mx || my;
        } else if (!isDummy) {
          e.chasing = false;
          e.wait -= dt;
          if (e.wait <= 0) {
            const ang = Math.random() * Math.PI * 2;
            const dist = (e.boss ? 10 : 20) + Math.random() * (e.boss ? 40 : 70);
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
        if (!paused && !latest.current.combatActive && playerInRegion && now >= g.graceUntil && dToPlayer < contact) {
          startFight(e);
          break;
        }
      }

      // Share enemy positions with the minimap / full map a few times a second
      if (now >= g.nextRuntimeSyncAt) {
        g.nextRuntimeSyncAt = now + 120;
        runtime.enemies = g.entities.filter(e => e.alive).map(e => ({ uid: e.uid, id: e.def.id, name: e.def.name, x: e.x, y: e.y, boss: e.boss }));
      }
      updateWaypoint(now);
    };

    const render = (now: number) => {
      const { character: char, zoom, dayNight } = latest.current;
      scale = Math.max(1, Math.round(zoom * dpr));
      vw = canvas.width / scale;
      vh = canvas.height / scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, vw, vh);
      if (!char || !g.ready) return;

      const worldW = WORLD_W * TILE, worldH = WORLD_H * TILE;
      const camX = Math.round(vw >= worldW ? (worldW - vw) / 2 : Math.max(0, Math.min(worldW - vw, g.px - vw / 2)));
      const camY = Math.round(vh >= worldH ? (worldH - vh) / 2 : Math.max(0, Math.min(worldH - vh, g.py - vh / 2)));
      g.camX = camX; g.camY = camY;
      runtime.cam = { x: camX, y: camY, w: vw, h: vh };

      // Terrain slice (clipped when the whole world is smaller than the screen)
      const srcX = Math.max(0, camX), srcY = Math.max(0, camY);
      const srcW = Math.min(worldW, camX + vw) - srcX, srcH = Math.min(worldH, camY + vh) - srcY;
      if (srcW > 0 && srcH > 0) ctx.drawImage(terrain, srcX, srcY, srcW, srcH, srcX - camX, srcY - camY, srcW, srcH);
      drawAnimated(ctx, camX, camY, vw, vh, now, runtime.openedChests);

      type Drawable = { y: number; draw: () => void };
      const list: Drawable[] = [];
      for (const e of g.entities) {
        if (!e.alive) continue;
        const sx = e.x - camX, sy = e.y - camY;
        if (sx < -50 || sx > vw + 50 || sy < -50 || sy > vh + 50) continue;
        const near = Math.hypot(g.px - e.x, g.py - e.y) < 110;
        list.push({ y: e.y, draw: () => drawEnemy(ctx, sx, sy, e.def.icon, e.def.name, e.moving, e.chasing, near, now, e.boss) });
      }
      for (const n of NPCS) {
        const c = tileCenter(n.x, n.y);
        const sx = c.x - camX, sy = c.y - camY;
        if (sx < -40 || sx > vw + 40 || sy < -60 || sy > vh + 40) continue;
        const mark = markFor(n.quests);
        list.push({ y: c.y, draw: () => drawNpc(ctx, sx, sy, n, now, mark, runtime.nearNpc === n.id) });
      }
      list.push({ y: g.py, draw: () => drawHero(ctx, g.px - camX, g.py - camY, g.dir, g.moving, now, char.class) });
      list.sort((a, b) => a.y - b.y).forEach(d => d.draw());

      if (g.dest) drawDestination(ctx, g.dest.x - camX, g.dest.y - camY + 10, now);
      if (runtime.waypoint) drawWaypoint(ctx, camX, camY, vw, vh, now, runtime.waypoint, g.px, g.py);

      // Chest prompt
      if (runtime.nearChest && !latest.current.uiOpen) {
        const ch = CHESTS.find(c => c.id === runtime.nearChest)!;
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        outlinedText(ctx, 'E  OPEN', (ch.x + 0.5) * TILE - camX, ch.y * TILE - camY - 8, '#ffd700');
      }

      const dark = latest.current.dayNight ? darknessAt(now) : 0;
      drawAmbient(ctx, camX, camY, vw, vh, now, dark);
      drawLighting(ctx, camX, camY, vw, vh, now, g.px, g.py, dayNight);

      // Floating combat / loot text
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      g.floaters = g.floaters.filter(f => f.until > now);
      for (const f of g.floaters) {
        const t = 1 - (f.until - now) / 1600;
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        outlinedText(ctx, f.text, f.x - camX, f.y - camY - t * 22, f.color);
      }
      ctx.globalAlpha = 1;

      // Screen-space overlays (use CSS pixels so they stay the same size at every zoom)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cw = canvas.width / dpr, ch2 = canvas.height / dpr;
      const hpFrac = char.maxHealth > 0 ? char.health / char.maxHealth : 1;
      if (hpFrac < 0.3 && char.health > 0) {
        const a = 0.18 + Math.sin(now / 220) * 0.07;
        const grad = ctx.createRadialGradient(cw / 2, ch2 / 2, Math.min(cw, ch2) * 0.35, cw / 2, ch2 / 2, Math.max(cw, ch2) * 0.7);
        grad.addColorStop(0, 'rgba(160,0,0,0)');
        grad.addColorStop(1, `rgba(180,0,0,${a * 2})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cw, ch2);
      }
      if (g.banner && now < g.banner.until) {
        const a = Math.min(1, (g.banner.until - now) / 500, (now - (g.banner.until - 2600)) / 250 + 0.4);
        ctx.globalAlpha = Math.max(0, Math.min(1, a));
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '16px "Press Start 2P", monospace';
        const w1 = ctx.measureText(g.banner.text).width;
        ctx.font = '9px "Press Start 2P", monospace';
        const w2 = g.banner.sub ? ctx.measureText(g.banner.sub).width : 0;
        const bw = Math.min(cw - 24, Math.max(w1, w2) + 56), bh = g.banner.sub ? 58 : 40;
        const bx = cw / 2 - bw / 2, by = 92;
        ctx.fillStyle = 'rgba(10,6,3,0.82)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#c99a5b';
        ctx.lineWidth = 3;
        ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
        ctx.font = '16px "Press Start 2P", monospace';
        outlinedText(ctx, g.banner.text, cw / 2, by + (g.banner.sub ? 22 : 20), '#ffd700');
        if (g.banner.sub) {
          ctx.font = '9px "Press Start 2P", monospace';
          outlinedText(ctx, g.banner.sub, cw / 2, by + 43, '#ffffff');
        }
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
      ro.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      g.keys.clear();
    };
  }, [flushZoneSync, quaffPotion, openChest]);

  const hold = (dir: Dir, down: boolean) => {
    const keys = game.current.keys;
    if (down) keys.add(dir); else keys.delete(dir);
  };
  const padButton = (dir: Dir, label: string) => (
    <button
      type="button"
      aria-label={`Move ${dir}`}
      className="pixel-button pixel-border bg-primary/90 text-primary-foreground w-14 h-12 text-lg select-none"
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

  return (
    <div ref={wrapRef} className="absolute inset-0 bg-black overflow-hidden" data-testid="world-view">
      <canvas
        ref={canvasRef}
        className="block w-full h-full"
        style={{ imageRendering: 'pixelated', touchAction: 'none' }}
        tabIndex={0}
        aria-label="QuestForge world. Use WASD or the arrow keys to walk, or click to travel."
      />

      {combatActive && (
        <div className="absolute left-1/2 -translate-x-1/2 top-24 sm:top-[104px] w-64 sm:w-72 z-20">
          <CombatPanel />
        </div>
      )}
      {character && character.health <= 0 && <div className="absolute inset-0 bg-black/50 pointer-events-none" />}

      {/* Touch controls */}
      {!uiOpen && (
        <div className="absolute left-3 bottom-24 md:hidden z-10">
          <div className="grid grid-cols-3 gap-1 opacity-85">
            <div />{padButton('up', '↑')}<div />
            {padButton('left', '←')}<div className="w-14 h-12" />{padButton('right', '→')}
            <div />{padButton('down', '↓')}<div />
          </div>
        </div>
      )}
    </div>
  );
}
