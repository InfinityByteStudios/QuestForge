export type PanelId = 'inventory' | 'quests' | 'achievements' | 'crafting' | 'map' | 'menu' | 'help' | 'shop';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

/** Phones get a wider view by default; desktops get the pixels bigger. */
export function defaultZoom(): number {
  try {
    const saved = Number(localStorage.getItem('qf_zoom'));
    if (saved >= MIN_ZOOM && saved <= MAX_ZOOM) return Math.round(saved);
  } catch { /* storage unavailable */ }
  return typeof window !== 'undefined' && window.innerWidth < 700 ? 1 : 2;
}

export function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export interface GameState {
  characterId?: string;
  /** Which full-screen panel is open over the world, if any. */
  panel: PanelId | null;
  /** NPC whose dialogue is open. */
  dialogNpcId: string | null;
  /** Whole-number pixel scale for the world view. */
  zoom: number;
  /** 'unknown' until we have checked whether this player has seen the tutorial. */
  tutorial: 'unknown' | 'offer' | 'running' | 'done';
  dayNight: boolean;
  showMinimap: boolean;
  currentView: 'explore' | 'combat' | 'quests' | 'inventory' | 'achievements';
  showCharacterCreation: boolean;
  showInventory: boolean;
  actionLog: ActionLogEntry[];
}

export interface ActionLogEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'combat' | 'success' | 'error';
}

export interface CombatResult {
  message: string;
  victory?: boolean;
  defeated?: boolean;
  fled?: boolean;
  enemyDamage?: number;
  enemyMessage?: string;
}
