import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Character } from '@shared/schema';
import { useGame } from '@/contexts/GameContext';
import { CharacterCreation } from '@/components/CharacterCreation';
import { CharacterStats } from '@/components/CharacterStats';
import { WalkableWorld } from '@/components/WalkableWorld';
import { ShopPanel } from '@/components/ShopPanel';
import { Inventory } from '@/components/Inventory';
import { ActionLog } from '@/components/ActionLog';
import { QuestPanel } from '@/components/QuestPanel';
import { AchievementsPanel } from '@/components/AchievementsPanel';
import { DeathModal } from '@/components/DeathModal';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/queryClient';

export default function GamePage() {
  const { state, dispatch, addToActionLog } = useGame();
  const { user, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();

  // The game needs an account (progress is saved to it) and a selected character
  useEffect(() => {
    if (authLoading) return;
    if (!user || !state.characterId) {
      setLocation('/');
    }
  }, [authLoading, user, state.characterId, setLocation]);

  const { data: character } = useQuery<Character>({
    queryKey: ['/api/characters', state.characterId],
    enabled: !!state.characterId
  });

  // Every action is persisted by the server (Neon); we only remember which character is active.
  useEffect(() => {
    if (state.characterId) {
      localStorage.setItem('adventureQuestCharacter', state.characterId);
    }
  }, [state.characterId]);

  const handleSave = () => {
    if (!state.characterId) return;
    localStorage.setItem('adventureQuestCharacter', state.characterId);
    addToActionLog('Game saved!', 'success');
  };

  const handleLoad = async () => {
    let savedCharacterId: string | null = localStorage.getItem('adventureQuestCharacter');

    // Signed-in players can load their most recently played character from any device
    if (user) {
      try {
        const resp = await apiRequest('GET', '/api/characters');
        const list = (await resp.json()) as Character[];
        if (list.length > 0 && !list.some(c => c.id === savedCharacterId)) {
          savedCharacterId = list[0].id;
        }
      } catch {
        addToActionLog('Could not reach the server; using this device\'s last character.', 'info');
      }
    }

    if (!savedCharacterId) {
      addToActionLog('No saved game found!', 'error');
      return;
    }

    try {
      await apiRequest('GET', `/api/characters/${savedCharacterId}`);
      dispatch({ type: 'SET_CHARACTER_ID', payload: savedCharacterId });
      addToActionLog('Game loaded!', 'success');
    } catch {
      localStorage.removeItem('adventureQuestCharacter');
      addToActionLog('Saved character no longer exists.', 'error');
    }
  };

  const handleNewGame = () => {
    localStorage.removeItem('adventureQuestCharacter');
    dispatch({ type: 'SET_CHARACTER_ID', payload: '' });
    dispatch({ type: 'SET_CHARACTER_CREATION', payload: true });
  };

  const inShop = !!character && ['village_shop', 'dark_forest_shop', 'ruins_shop'].includes(character.currentLocationId);

  return (
    <div className="min-h-screen bg-background text-foreground font-pixel">
      {/* Game Header */}
      <header className="pixel-border bg-card p-2 mb-2">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <h1 className="text-accent text-lg">QUESTFORGE</h1>
            {character && (
              <div className="text-xs text-accent">
                LEVEL {character.level} {character.name.toUpperCase()}
              </div>
            )}
          </div>
          <div className="flex gap-2 items-center">
            <Button
              className="pixel-button pixel-border bg-ui text-foreground px-3 py-1 text-xs"
              onClick={() => setLocation('/')}
            >
              HOME
            </Button>
            <Button
              className="pixel-button pixel-border bg-primary text-primary-foreground px-3 py-1 text-xs"
              onClick={handleSave}
              disabled={!state.characterId}
              data-testid="button-save"
            >
              SAVE
            </Button>
            <Button
              className="pixel-button pixel-border bg-secondary text-secondary-foreground px-3 py-1 text-xs"
              onClick={handleLoad}
              data-testid="button-load"
            >
              LOAD
            </Button>
            <Button
              className="pixel-button pixel-border bg-ui text-foreground px-3 py-1 text-xs"
              onClick={handleNewGame}
              data-testid="button-new-game"
            >
              NEW GAME
            </Button>
          </div>
        </div>
      </header>

      {/* Main Game Layout */}
      {state.characterId && character ? (
        <div className={`game-grid game-layout min-h-screen p-2 gap-2 ${inShop ? '' : 'game-layout-no-right'}`}>
          {/* Left Panel - Character Stats and Inventory */}
          <aside style={{ gridArea: 'left-panel' }} className="space-y-2">
            <CharacterStats />
            <Inventory />
          </aside>

          {/* Main Game Area */}
          <main style={{ gridArea: 'main-game' }} className="pixel-border bg-card p-4">
            {/* Game Mode Tabs */}
            <div className="flex mb-4 gap-1 flex-wrap">
              {([
                ['explore', 'WORLD', 'button-explore-tab'],
                ['quests', 'QUESTS', 'button-quests-tab'],
                ['achievements', 'ACHIEVEMENTS', 'button-achievements-tab'],
              ] as const).map(([view, label, testId]) => (
                <Button
                  key={view}
                  className={`pixel-button pixel-border px-4 py-2 text-xs ${
                    state.currentView === view
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-primary text-primary-foreground'
                  }`}
                  onClick={() => dispatch({ type: 'SET_VIEW', payload: view })}
                  data-testid={testId}
                >
                  {label}
                </Button>
              ))}
            </div>

            {/* View Content */}
            {(state.currentView === 'explore' || state.currentView === 'combat') && <WalkableWorld />}
            {state.currentView === 'quests' && (
              <QuestPanel characterId={state.characterId!} />
            )}
            {state.currentView === 'achievements' && (
              <AchievementsPanel characterId={state.characterId!} />
            )}
          </main>

          {/* Right Panel - Combat and Quest Info */}
          <aside style={{ gridArea: 'right-panel' }} className="space-y-2">
            {inShop && <ShopPanel />}
          </aside>

          {/* Bottom Panel - Action Log */}
          <section style={{ gridArea: 'bottom-panel' }}>
            <ActionLog />
          </section>
        </div>
      ) : null}

      {/* Modals */}
      {state.showCharacterCreation && <CharacterCreation />}
      {character && character.health <= 0 && <DeathModal character={character} />}
    </div>
  );
}
