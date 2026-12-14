import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CombatSession, Enemy, Character } from '@shared/schema';
import { levelFromExperience, cumulativeXpForLevel } from '@shared/leveling';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { CombatResult } from '@/types/game';
import { useToast } from '@/hooks/use-toast';
import { checkAchievements } from '@/lib/achievements';

export function CombatPanel() {
  const { state, addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: combat, isLoading: combatLoading } = useQuery<CombatSession | null>({
    queryKey: ['/api/characters', state.characterId, 'combat'],
    enabled: !!state.characterId,
    refetchInterval: 1500, // Poll for auto enemy attacks
    refetchIntervalInBackground: true
  });
  
  const { data: enemy } = useQuery<Enemy>({
    queryKey: ['/api/enemies', combat?.enemyId],
    enabled: !!combat?.enemyId
  });

  const { data: character } = useQuery<Character>({
    queryKey: ['/api/characters', state.characterId],
    enabled: !!state.characterId
  });

  const combatActionMutation = useMutation({
    mutationFn: async (action: string) => {
      const response = await apiRequest('POST', `/api/characters/${state.characterId}/combat/action`, {
        action
      });
      return response.json() as Promise<CombatResult>;
    },
    onSuccess: async (result) => {
      addToActionLog(result.message, 'combat');
      
      if (result.enemyMessage) {
        setTimeout(() => {
          addToActionLog(result.enemyMessage!, 'combat');
        }, 1000);
      }

      if (result.victory || result.defeated || result.fled) {
        queryClient.invalidateQueries({
          queryKey: ['/api/characters', state.characterId, 'combat']
        });
      }

      // If server returned updated character (on victory), update cache immediately
      if ((result as any).character) {
        // Capture previous snapshot BEFORE overwriting cache
        const prev = queryClient.getQueryData<Character>(['/api/characters', state.characterId]);
        const updatedChar = (result as any).character as Character;

        // Derive levels from XP to avoid stale or desynced level fields
        const prevDerivedLevel = prev ? levelFromExperience(prev.experience) : updatedChar.level;
        const newDerivedLevel = levelFromExperience(updatedChar.experience);

        queryClient.setQueryData(['/api/characters', state.characterId], updatedChar);

        if (prev && newDerivedLevel > prevDerivedLevel) {
          const levelsGained = newDerivedLevel - prevDerivedLevel;
          const statPoints = (updatedChar as any).unspentPoints - ((prev as any).unspentPoints || 0);
          const prevLevelBase = cumulativeXpForLevel(prevDerivedLevel);
            const newLevelBase = cumulativeXpForLevel(newDerivedLevel);
            const xpGainedTotal = updatedChar.experience - prev.experience;
          toast({
            title: `Level Up! Now Level ${newDerivedLevel}`,
            description: `+${xpGainedTotal} XP (Lv ${prevDerivedLevel} → ${newDerivedLevel})${statPoints ? `, +${statPoints} stat pts` : ''}. Max HP: ${prev.maxHealth} → ${updatedChar.maxHealth}`,
            variant: 'default'
          });
          
          // Check for level-up achievements
          if (state.characterId) {
            const levelAchievements = await checkAchievements(state.characterId, 'level_up', {
              newLevel: newDerivedLevel
            });
            levelAchievements.forEach(achName => {
              toast({
                title: '🏆 Achievement Unlocked!',
                description: achName,
                variant: 'default'
              });
            });
          }
        }
        
        // Check for combat victory achievements
        if (result.victory && state.characterId && enemy) {
          const combatAchievements = await checkAchievements(state.characterId, 'combat_victory', {
            character: updatedChar,
            enemyId: enemy.id
          });
          combatAchievements.forEach(achName => {
            toast({
              title: '🏆 Achievement Unlocked!',
              description: achName,
              variant: 'default'
            });
          });
          
          // Check gold achievement
          const goldAchievements = await checkAchievements(state.characterId, 'gold_earned', {
            currentGold: updatedChar.gold
          });
          goldAchievements.forEach(achName => {
            toast({
              title: '🏆 Achievement Unlocked!',
              description: achName,
              variant: 'default'
            });
          });
          
          // Check for quest completion by looking for quest rewards in message
          if (result.message.includes('Quest Rewards')) {
            // Invalidate quests to refresh completed status
            queryClient.invalidateQueries({
              queryKey: ['/api/characters', state.characterId, 'quests']
            });
            
            toast({
              title: '📜 Quest Completed!',
              description: 'A quest objective has been completed. Check your quest log!',
              variant: 'default'
            });
          }
        }
      } else {
        queryClient.invalidateQueries({
          queryKey: ['/api/characters', state.characterId]
        });
      }
    }
  });

  const useItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const response = await apiRequest('POST', `/api/characters/${state.characterId}/use-item`, {
        itemId
      });
      return response.json();
    },
    onSuccess: (data) => {
      addToActionLog(data.message, 'success');
      queryClient.setQueryData(['/api/characters', state.characterId], data.character);
      queryClient.invalidateQueries({
        queryKey: ['/api/characters', state.characterId]
      });
    }
  });

  const handleCombatAction = (action: string) => {
    if (combat && combat.turn === 'player') {
      combatActionMutation.mutate(action);
    }
  };
  
  const handleUseItem = (itemId: string) => {
    useItemMutation.mutate(itemId);
  };
  
  const healthPotion = character?.inventory?.find(item => item.id === 'health_potion');
  const canUseHealthPotion = healthPotion && healthPotion.quantity > 0 && character && character.health < character.maxHealth;

  // Keyboard / mouse controls: Space or click = attack, G = defend, R = magic, F = flee
  const act = useRef<(a: string) => void>(() => {});
  act.current = handleCombatAction;
  const potion = useRef<() => void>(() => {});
  potion.current = () => { if (canUseHealthPotion && !useItemMutation.isPending) handleUseItem('health_potion'); };
  const inFight = !!combat && !!enemy;
  useEffect(() => {
    if (!inFight) return;
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space') { e.preventDefault(); act.current('attack'); }
      else if (e.code === 'KeyG') act.current('defend');
      else if (e.code === 'KeyR') act.current('magic');
      else if (e.code === 'KeyF') act.current('flee');
      else if (e.code === 'KeyQ') potion.current();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button === 0 && e.target instanceof HTMLCanvasElement) act.current('attack');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [inFight]);

  if (!combat || !enemy) return null;

  let maxHp = enemy.health;
  if (enemy.id === 'training_dummy' && character) {
    maxHp = Math.min(30 + (character.level - 1) * 10, 30 + 10 * 20);
  }
  const pct = Math.max(0, Math.min(100, (combat.enemyHealth / maxHp) * 100));
  const mine = combat.turn === 'player';

  return (
    <div className="pixel-border bg-card/90 px-3 py-2 text-xs pointer-events-none" data-testid="text-combat-active">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold" data-testid="text-enemy-name">{enemy.icon} {enemy.name}</span>
        <span className="text-destructive" data-testid="text-enemy-health">{combat.enemyHealth}/{maxHp}</span>
      </div>
      <div className="pixel-border bg-background h-2 mt-1">
        <div className="health-bar h-full" style={{ '--health-percent': `${pct}%` } as React.CSSProperties} />
      </div>
      <div className="mt-1 text-[10px] text-muted-foreground">
        {mine ? 'Space/click: attack · G: defend · R: magic · F: flee' : 'Enemy turn…'}
        {healthPotion ? ` · Q: potion (${healthPotion.quantity})` : ''}
      </div>
    </div>
  );
}
