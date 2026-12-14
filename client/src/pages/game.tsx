import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Character } from '@shared/schema';
import { useGame } from '@/contexts/GameContext';
import { useAuth } from '@/contexts/AuthContext';
import { CharacterCreation } from '@/components/CharacterCreation';
import { CharacterStats } from '@/components/CharacterStats';
import { Inventory } from '@/components/Inventory';
import { QuestPanel } from '@/components/QuestPanel';
import { AchievementsPanel } from '@/components/AchievementsPanel';
import { WalkableWorld } from '@/components/WalkableWorld';
import { ShopPanel } from '@/components/ShopPanel';
import { DeathModal } from '@/components/DeathModal';
import { GameHud } from '@/components/hud/GameHud';
import { PanelFrame } from '@/components/hud/PanelFrame';
import { FullMap } from '@/components/hud/FullMap';
import { CraftingPanel } from '@/components/hud/CraftingPanel';
import { MenuPanel, HelpPanel } from '@/components/hud/MenuPanel';
import { DialogBox } from '@/components/hud/DialogBox';
import { Tutorial } from '@/components/hud/Tutorial';

export default function GamePage() {
  const { state } = useGame();
  const { user, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();

  // The game needs an account (progress is saved to it) and a selected character
  useEffect(() => {
    if (authLoading) return;
    if (!user || !state.characterId) setLocation('/');
  }, [authLoading, user, state.characterId, setLocation]);

  const { data: character } = useQuery<Character>({
    queryKey: ['/api/characters', state.characterId],
    enabled: !!state.characterId,
  });

  // Every action is persisted by the server (Neon); we only remember which character is active.
  useEffect(() => {
    if (state.characterId) localStorage.setItem('adventureQuestCharacter', state.characterId);
  }, [state.characterId]);

  // The page is the game: no scrolling, no browser chrome fighting the canvas
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const inShop = !!character && ['village_shop', 'dark_forest_shop', 'ruins_shop'].includes(character.currentLocationId);
  const cid = state.characterId;

  return (
    <div className="fixed inset-0 bg-black text-foreground font-pixel overflow-hidden" data-testid="game-screen">
      {cid && character ? (
        <>
          <WalkableWorld />
          <GameHud character={character} />

          {inShop && !state.panel && !state.dialogNpcId && (
            <div className="absolute z-20 right-2 sm:right-3 top-[210px] sm:top-[230px] w-[min(20rem,calc(100%-1rem))]">
              <ShopPanel />
            </div>
          )}

          {state.dialogNpcId && <DialogBox npcId={state.dialogNpcId} />}

          {state.panel === 'inventory' && (
            <PanelFrame title="CHARACTER & BAG" icon="🎒" wide>
              <div className="grid md:grid-cols-2 gap-3 items-start">
                <CharacterStats />
                <Inventory />
              </div>
            </PanelFrame>
          )}
          {state.panel === 'quests' && <PanelFrame title="QUEST LOG" icon="📜"><QuestPanel characterId={cid} /></PanelFrame>}
          {state.panel === 'achievements' && <PanelFrame title="ACHIEVEMENTS" icon="🏆"><AchievementsPanel characterId={cid} /></PanelFrame>}
          {state.panel === 'crafting' && <PanelFrame title="CRAFTING" icon="⚗️"><CraftingPanel /></PanelFrame>}
          {state.panel === 'map' && <PanelFrame title="WORLD MAP" icon="🗺️" wide><FullMap /></PanelFrame>}
          {state.panel === 'menu' && <PanelFrame title="MENU" icon="⚙️"><MenuPanel /></PanelFrame>}
          {state.panel === 'help' && <PanelFrame title="CONTROLS & HELP" icon="❓"><HelpPanel /></PanelFrame>}

          <Tutorial />
          {character.health <= 0 && <DeathModal character={character} />}
        </>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[10px] text-white/70 qf-blink">LOADING WORLD...</div>
      )}

      {state.showCharacterCreation && <CharacterCreation />}
    </div>
  );
}
