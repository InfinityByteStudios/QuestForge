import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { CharacterQuest, Character } from '@shared/schema';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { runtime } from '@/game/runtime';

const SEEN_KEY = 'qf_tutorial_v1';

interface Step {
  title: string;
  body: string;
  /** Returns true once the player has actually done the thing. Steps without a check just use NEXT. */
  done?: (ctx: { zoom: number; startZoom: number; panel: string | null; accepted: boolean; startSteps: number; startClicks: number; startTalked: number; startFights: number }) => boolean;
}

const STEPS: Step[] = [
  {
    title: 'WALK AROUND',
    body: 'Use WASD or the arrow keys to walk. You can also click anywhere on the ground and your hero will travel there by themselves. On a phone, use the arrow pad or tap.',
    done: c => runtime.stats.steps - c.startSteps > 140 || runtime.stats.clicksToTravel > c.startClicks,
  },
  {
    title: 'ZOOM',
    body: 'Scroll the mouse wheel, press + and −, or use the zoom buttons under the minimap to see more of the world or look closer.',
    done: c => c.zoom !== c.startZoom,
  },
  {
    title: 'THE WORLD MAP',
    body: 'Press M (or the MAP button) to open the full map. It shows villagers, chests, shops, enemies and you. Close it again with M or ESC.',
    done: c => c.panel === 'map',
  },
  {
    title: 'MEET A VILLAGER',
    body: 'Find a villager with a gold ! above their head. Elder Maren is just north-east of the village crossroads. Walk up and press E, or click on them.',
    done: c => runtime.stats.talked > c.startTalked,
  },
  {
    title: 'TAKE A QUEST',
    body: 'Read what they say, then press ACCEPT on a quest. Your active quests appear on the left, and a gold arrow points to your target.',
    done: c => c.accepted,
  },
  {
    title: 'FIGHT',
    body: 'Enemies chase you when you get close. Touch one to start a fight, then use the combat buttons. Shop plazas are safe ground. The Training Grounds have dummies to practise on.',
    done: c => runtime.stats.fights > c.startFights,
  },
  {
    title: 'HEAL UP',
    body: 'Press Q to drink a potion (or eat a herb) when you are hurt. Buy more inside any SHOP, or brew your own from herbs with C.',
  },
  {
    title: 'TREASURE & SHOPS',
    body: 'Glittering chests are hidden all over the map, and each opens once. Walk through a shop door (or press E beside it) to buy, sell, rest at the inn and visit the blacksmith. The Dark Forest opens at level 5 and the Ancient Ruins at level 15.',
  },
  {
    title: 'YOU ARE READY!',
    body: 'Press H any time for the controls, or ESC for the menu. You can replay this tour from the menu. Good luck, hero!',
  },
];

export function Tutorial() {
  const { state, dispatch } = useGame();
  const [step, setStep] = useState(0);
  const [flash, setFlash] = useState(false);
  const base = useRef({ zoom: state.zoom, steps: 0, clicks: 0, talked: 0, fights: 0 });

  const { data: character } = useQuery<Character>({ queryKey: ['/api/characters', state.characterId], enabled: !!state.characterId });
  const { data: mine = [] } = useQuery<CharacterQuest[]>({
    queryKey: ['/api/characters', state.characterId, 'quests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${state.characterId}/quests`)).json(),
    enabled: !!state.characterId,
  });

  // First visit => offer the tour. Everyone else skips straight to playing.
  useEffect(() => {
    if (!character || state.tutorial !== 'unknown') return;
    let seen = false;
    try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch { /* ignore */ }
    dispatch({ type: 'SET_TUTORIAL', payload: seen ? 'done' : 'offer' });
  }, [character, state.tutorial, dispatch]);

  const finish = () => {
    try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
    dispatch({ type: 'SET_TUTORIAL', payload: 'done' });
  };
  const start = () => {
    base.current = { zoom: state.zoom, steps: runtime.stats.steps, clicks: runtime.stats.clicksToTravel, talked: runtime.stats.talked, fights: runtime.stats.fights };
    setStep(0);
    dispatch({ type: 'SET_TUTORIAL', payload: 'running' });
  };

  const current = STEPS[step];
  const accepted = mine.length > 0;
  const ready = state.tutorial === 'running' && !!current.done && current.done({
    zoom: state.zoom, startZoom: base.current.zoom, panel: state.panel, accepted,
    startSteps: base.current.steps, startClicks: base.current.clicks, startTalked: base.current.talked, startFights: base.current.fights,
  });

  // Auto-advance shortly after the player does the thing
  useEffect(() => {
    if (!ready) return;
    setFlash(true);
    const id = window.setTimeout(() => {
      setFlash(false);
      setStep(s => Math.min(STEPS.length - 1, s + 1));
    }, 900);
    return () => { window.clearTimeout(id); setFlash(false); };
  }, [ready, step]);

  // Each step measures progress from the moment it appears
  useEffect(() => {
    if (state.tutorial !== 'running') return;
    base.current = { zoom: state.zoom, steps: runtime.stats.steps, clicks: runtime.stats.clicksToTravel, talked: runtime.stats.talked, fights: runtime.stats.fights };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, state.tutorial]);

  if (state.tutorial === 'offer') {
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/70" role="dialog" aria-modal="true" aria-label="Tutorial" data-testid="tutorial-offer">
        <div className="qf-panel qf-rise w-full max-w-md p-5 sm:p-6 font-pixel text-center space-y-5">
          <div className="text-4xl" aria-hidden>🎓</div>
          <h2 className="text-accent text-sm qf-title-text">NEW TO QUESTFORGE{character ? `, ${character.name.toUpperCase()}` : ''}?</h2>
          <p className="text-[10px] text-white/75 leading-relaxed">
            Take a one-minute tour of walking, zooming, the map, quests, combat and shops. You can skip it and replay it any time from the menu.
          </p>
          <div className="grid gap-2">
            <button type="button" onClick={start} className="pixel-button pixel-border bg-accent text-black py-4 text-xs" data-testid="button-tutorial-start">▶ SHOW ME AROUND</button>
            <button type="button" onClick={finish} className="pixel-button pixel-border bg-[#2a170b] text-white py-3 text-[10px]" data-testid="button-tutorial-skip">SKIP, I KNOW WHAT I&apos;M DOING</button>
          </div>
        </div>
      </div>
    );
  }

  if (state.tutorial !== 'running') return null;
  const last = step === STEPS.length - 1;
  return (
    <div className="absolute z-[45] top-[88px] left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-md pointer-events-none" data-testid="tutorial-card">
      <div className="qf-panel qf-rise p-4 font-pixel pointer-events-auto">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-accent text-[10px] qf-title-text">{step + 1}/{STEPS.length} · {current.title}</span>
          {flash && <span className="text-[#5be07a] text-[10px]">✓ NICE!</span>}
        </div>
        <p className="text-[9px] text-white/85 leading-relaxed">{current.body}</p>
        <div className="flex gap-1 mt-3" aria-hidden>
          {STEPS.map((_, i) => <i key={i} className={`h-1.5 flex-1 ${i < step ? 'bg-[#5be07a]' : i === step ? 'bg-accent' : 'bg-white/20'}`} />)}
        </div>
        <div className="flex items-center justify-between mt-3 gap-2">
          <button type="button" onClick={finish} className="text-[8px] text-white/60 hover:text-white underline underline-offset-4" data-testid="button-tutorial-end">
            {last ? '' : 'SKIP TOUR'}
          </button>
          <div className="flex gap-2">
            {step > 0 && <button type="button" onClick={() => setStep(s => s - 1)} className="px-3 py-2 text-[9px] bg-[#2a170b] border-2 border-[#c99a5b] text-white">BACK</button>}
            <button
              type="button" onClick={() => (last ? finish() : setStep(s => s + 1))}
              className="px-4 py-2 text-[9px] bg-accent text-black border-2 border-white" data-testid="button-tutorial-next"
            >{last ? 'START ADVENTURE' : 'NEXT'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
