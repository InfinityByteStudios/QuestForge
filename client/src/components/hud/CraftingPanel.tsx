import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Character } from '@shared/schema';
import { RECIPES } from '@shared/crafting';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { checkAchievements } from '@/lib/achievements';

const nameOf = (id: string) => id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export function CraftingPanel() {
  const { state, addToActionLog } = useGame();
  const qc = useQueryClient();
  const { data: character } = useQuery<Character>({ queryKey: ['/api/characters', state.characterId], enabled: !!state.characterId });

  const craft = useMutation({
    mutationFn: async (recipeId: string) => (await apiRequest('POST', `/api/characters/${state.characterId}/craft`, { recipeId })).json(),
    onSuccess: async (out) => {
      qc.setQueryData(['/api/characters', state.characterId], out.character);
      addToActionLog(`Crafted ${out.crafted}!`, 'success');
      if (state.characterId) {
        const titles = await checkAchievements(state.characterId, 'craft', {});
        titles.forEach(t => addToActionLog(`Achievement unlocked: ${t}!`, 'success'));
      }
    },
    onError: (e: Error) => addToActionLog(e.message.replace(/^\d+:\s*/, '').replace(/^\{"message":"(.*)"\}$/, '$1'), 'error'),
  });

  if (!character) return null;
  const have = (id: string) => character.inventory?.find(i => i.id === id)?.quantity ?? 0;

  return (
    <div className="space-y-3" data-testid="crafting-panel">
      <p className="text-[9px] text-white/70 leading-relaxed">Combine ingredients anywhere you like. Healing herbs are sold in the village and forest shops and found in chests.</p>
      {RECIPES.map(r => {
        const ok = r.ingredients.every(i => have(i.id) >= i.quantity);
        return (
          <div key={r.id} className="flex items-center gap-3 bg-black/40 border-[3px] border-[#5a3a1c] p-3">
            <div className="text-3xl w-12 text-center">{r.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-[10px] text-accent">{r.name.toUpperCase()}</div>
              <div className="text-[8px] text-white/60 mt-1 leading-relaxed">{r.description}</div>
              <div className="flex flex-wrap gap-2 mt-2">
                {r.ingredients.map(i => (
                  <span key={i.id} className={`text-[8px] px-1.5 py-0.5 border ${have(i.id) >= i.quantity ? 'border-[#5be07a] text-[#5be07a]' : 'border-[#ff6a6a] text-[#ff6a6a]'}`}>
                    {nameOf(i.id)} {have(i.id)}/{i.quantity}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button" disabled={!ok || craft.isPending} onClick={() => craft.mutate(r.id)}
              className="pixel-button pixel-border bg-accent text-black px-3 py-2 text-[10px] disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid={`button-craft-${r.id}`}
            >CRAFT</button>
          </div>
        );
      })}
    </div>
  );
}
