import { useLocation } from 'wouter';
import { useGame } from '@/contexts/GameContext';
import { useAuth } from '@/contexts/AuthContext';
import { MIN_ZOOM, MAX_ZOOM } from '@/types/game';

function Toggle({ label, on, onChange, testId }: { label: string; on: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} data-testid={testId}
      className="w-full flex items-center justify-between bg-black/40 border-[3px] border-[#5a3a1c] hover:border-[#c99a5b] px-3 py-2.5 text-[10px] text-white"
    >
      {label}
      <span className={`px-2 py-0.5 text-[9px] ${on ? 'bg-accent text-black' : 'bg-[#3a2a1c] text-white/60'}`}>{on ? 'ON' : 'OFF'}</span>
    </button>
  );
}

const btn = 'pixel-button pixel-border w-full py-3 text-[10px]';

export function MenuPanel() {
  const { state, dispatch } = useGame();
  const { signOut } = useAuth();
  const [, setLocation] = useLocation();
  const close = () => dispatch({ type: 'SET_PANEL', payload: null });
  return (
    <div className="space-y-3 max-w-md mx-auto" data-testid="menu-panel">
      <button type="button" className={`${btn} bg-accent text-black`} onClick={close} data-testid="button-resume">▶ RESUME</button>
      <button type="button" className={`${btn} bg-primary text-primary-foreground`} onClick={() => dispatch({ type: 'SET_PANEL', payload: 'help' })} data-testid="button-help">❓ CONTROLS &amp; HELP</button>
      <button
        type="button" className={`${btn} bg-secondary text-secondary-foreground`} data-testid="button-replay-tutorial"
        onClick={() => { close(); dispatch({ type: 'SET_TUTORIAL', payload: 'offer' }); }}
      >🎓 REPLAY TUTORIAL</button>

      <div className="space-y-2 pt-2">
        <Toggle label="Day &amp; night cycle" on={state.dayNight} onChange={v => dispatch({ type: 'SET_DAYNIGHT', payload: v })} testId="toggle-daynight" />
        <Toggle label="Show minimap" on={state.showMinimap} onChange={v => dispatch({ type: 'SET_MINIMAP', payload: v })} testId="toggle-minimap" />
        <div className="flex items-center justify-between bg-black/40 border-[3px] border-[#5a3a1c] px-3 py-2 text-[10px] text-white">
          Zoom
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Zoom out" disabled={state.zoom <= MIN_ZOOM} onClick={() => dispatch({ type: 'SET_ZOOM', payload: state.zoom - 1 })} className="w-7 h-7 bg-[#2a170b] border-2 border-[#c99a5b] disabled:opacity-40">−</button>
            <span className="text-accent w-8 text-center">{state.zoom}x</span>
            <button type="button" aria-label="Zoom in" disabled={state.zoom >= MAX_ZOOM} onClick={() => dispatch({ type: 'SET_ZOOM', payload: state.zoom + 1 })} className="w-7 h-7 bg-[#2a170b] border-2 border-[#c99a5b] disabled:opacity-40">+</button>
          </span>
        </div>
      </div>

      <p className="text-[8px] text-white/50 text-center pt-1">Your progress saves to your account automatically.</p>
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button type="button" className={`${btn} bg-[#2a170b] text-white`} onClick={() => setLocation('/')} data-testid="button-switch-character">SWITCH HERO</button>
        <button type="button" className={`${btn} bg-destructive text-destructive-foreground`} onClick={async () => { await signOut(); setLocation('/'); }} data-testid="button-sign-out-game">SIGN OUT</button>
      </div>
    </div>
  );
}

const KEYS: Array<[string, string]> = [
  ['WASD / Arrows', 'Walk'],
  ['Click the ground', 'Travel there automatically'],
  ['Mouse wheel, + / −', 'Zoom in and out'],
  ['E', 'Talk to villagers, open chests'],
  ['Q', 'Drink a potion (or herb) to heal'],
  ['I', 'Bag and character sheet'],
  ['J', 'Quest log'],
  ['K', 'Achievements'],
  ['C', 'Crafting'],
  ['M', 'Full world map'],
  ['H', 'This help'],
  ['Esc', 'Close a window / open the menu'],
];

export function HelpPanel() {
  return (
    <div className="space-y-4" data-testid="help-panel">
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
        {KEYS.map(([k, v]) => (
          <div key={k} className="flex items-center gap-3 text-[9px]">
            <span className="shrink-0 min-w-[110px] bg-black border-2 border-[#c99a5b] text-accent px-2 py-1 text-center">{k}</span>
            <span className="text-white/80">{v}</span>
          </div>
        ))}
      </div>
      <ul className="text-[9px] text-white/75 leading-relaxed space-y-2 list-disc pl-5">
        <li>Villagers with a gold <span className="text-accent">!</span> have quests. A <span className="text-[#9ec8ff]">?</span> means you are working on one of theirs.</li>
        <li>Touch an enemy to start a fight. Shop plazas (the paved squares by a SHOP sign) are safe ground.</li>
        <li>Follow the gold arrow to find your quest target.</li>
        <li>Look for glittering chests. Each one can be opened once.</li>
        <li>The Dark Forest opens at level 5 and the Ancient Ruins at level 15. Something rules the ruins&hellip;</li>
        <li>Night falls every few minutes. Lanterns and campfires keep it bright.</li>
      </ul>
    </div>
  );
}
