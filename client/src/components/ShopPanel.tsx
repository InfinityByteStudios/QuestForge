import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Item, Character } from '@shared/schema';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { checkAchievements } from '@/lib/achievements';

const locationNames: Record<string, string> = {
  village_shop: 'Village Shop',
  dark_forest_shop: 'Dark Forest Shop',
  ruins_shop: 'Ruins Camp',
  forest: 'Dark Forest Shop',
  ruins: 'Ruins Camp',
};

const clean = (m: string) => m.replace(/^\d+:\s*/, '').replace(/^\{"message":"(.*)"\}$/, '$1');

export function ShopPanel() {
  const { state, addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'buy' | 'sell' | 'inn' | 'smith'>('buy');

  const { data: character } = useQuery<Character>({
    queryKey: ['/api/characters', state.characterId],
    enabled: !!state.characterId,
  });
  const currentLocationId = character?.currentLocationId;
  const { data: items = [] } = useQuery<Item[]>({
    queryKey: ['/api/locations', currentLocationId, 'shop'],
    enabled: !!currentLocationId,
    queryFn: async () => (await apiRequest('GET', `/api/locations/${currentLocationId}/shop`)).json(),
  });
  const { data: allItems = [] } = useQuery<Item[]>({
    queryKey: ['/api/items'],
    queryFn: async () => (await apiRequest('GET', '/api/items')).json(),
  });

  const unlock = async () => {
    if (!state.characterId) return;
    const titles = await checkAchievements(state.characterId, 'shop', {});
    titles.forEach(t => addToActionLog(`Achievement unlocked: ${t}!`, 'success'));
  };

  const buyMutation = useMutation({
    mutationFn: async (itemId: string) => (await apiRequest('POST', `/api/characters/${state.characterId}/shop/buy`, { itemId })).json(),
    onSuccess: (data) => {
      if (data?.character) {
        queryClient.setQueryData(['/api/characters', state.characterId], data.character);
        addToActionLog(`Purchased ${data.purchased}!${data.upgradeMessage || ''}`, 'success');
        unlock();
      }
    },
    onError: (err: Error) => addToActionLog(clean(err?.message || 'Purchase failed'), 'error'),
  });

  const sellMutation = useMutation({
    mutationFn: async (itemId: string) => (await apiRequest('POST', `/api/characters/${state.characterId}/shop/sell`, { itemId })).json(),
    onSuccess: (data) => {
      queryClient.setQueryData(['/api/characters', state.characterId], data.character);
      addToActionLog(`Sold ${data.sold} for ${data.gold} gold.`, 'success');
      unlock();
    },
    onError: (err: Error) => addToActionLog(clean(err?.message || 'Could not sell'), 'error'),
  });

  const post = (path: string, body?: object) => async () => (await apiRequest('POST', `/api/characters/${state.characterId}/${path}`, body)).json();
  const onCharacter = (msg: (d: any) => string) => (d: any) => {
    queryClient.setQueryData(['/api/characters', state.characterId], d.character);
    addToActionLog(msg(d), 'success');
  };
  const onFail = (fb: string) => (err: Error) => addToActionLog(clean(err?.message || fb), 'error');
  const restMutation = useMutation({
    mutationFn: post('inn/rest'), onSuccess: onCharacter(d => `You rest at the inn for ${d.cost} gold and feel fully restored.`), onError: onFail('Could not rest'),
  });
  const forgeMutation = useMutation({
    mutationFn: async (stat: string) => post('forge', { stat })(),
    onSuccess: onCharacter(d => `The blacksmith improves your ${d.stat === 'strength' ? 'strength' : 'defense'} for ${d.cost} gold.`), onError: onFail('Upgrade failed'),
  });
  const spareMutation = useMutation({
    mutationFn: post('shop/sell-spare'), onSuccess: onCharacter(d => `Sold ${d.count} spare item(s) for ${d.gold} gold.`), onError: onFail('Could not sell'),
  });

  if (!character) return null;
  const restCost = 5 + character.level * 3;
  const forgeCost = (v: number) => 40 + v * 15;
  const title = locationNames[currentLocationId || ''] || 'Shop';
  const equipped = new Set(Object.values(character.equipment || {}));
  const sellable = (character.inventory || []).filter(i => !(equipped.has(i.id) && i.quantity <= 1));
  const priceOf = (id: string) => Math.max(1, Math.floor(((allItems.find(i => i.id === id)?.sellValue) || 2) / 2));

  return (
    <div className="qf-panel p-3 font-pixel w-full" data-testid="shop-panel">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-accent text-[10px] qf-title-text">🛒 {title.toUpperCase()}</h2>
        <span className="text-[10px] text-accent" data-testid="shop-gold">🪙 {character.gold}</span>
      </div>
      <div className="grid grid-cols-4 border-[3px] border-[#5a3a1c] bg-black/40 mb-2" role="tablist">
        {(['buy', 'sell', 'inn', 'smith'] as const).map(t => (
          <button
            key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`py-1.5 text-[9px] ${tab === t ? 'bg-accent text-black' : 'text-white/70 hover:bg-white/10'}`} data-testid={`tab-shop-${t}`}
          >{t.toUpperCase()}</button>
        ))}
      </div>
      <div className="space-y-1.5 max-h-[38vh] overflow-auto pr-1">
        {tab === 'buy' && items.map(item => (
          <div key={item.id} className="flex items-center justify-between gap-2 bg-black/40 border-2 border-[#5a3a1c] px-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg">{item.icon}</span>
              <div className="min-w-0">
                <div className="text-[9px] text-white truncate">{item.name}</div>
                <div className="text-[7px] text-white/50 truncate">{item.description}</div>
                <div className="text-[8px] text-accent">🪙 {item.sellValue}</div>
              </div>
            </div>
            <button
              type="button" disabled={buyMutation.isPending || character.gold < (item.sellValue || 1)}
              onClick={() => buyMutation.mutate(item.id)}
              className="pixel-button pixel-border bg-accent text-black px-2.5 py-1.5 text-[8px] disabled:opacity-40 shrink-0"
              data-testid={`button-buy-${item.id}`}
            >BUY</button>
          </div>
        ))}
        {tab === 'sell' && sellable.map(inv => (
          <div key={inv.id} className="flex items-center justify-between gap-2 bg-black/40 border-2 border-[#5a3a1c] px-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg">{inv.icon}</span>
              <div className="min-w-0">
                <div className="text-[9px] text-white truncate">{inv.name} <span className="text-white/50">×{inv.quantity}</span></div>
                <div className="text-[8px] text-accent">🪙 {priceOf(inv.id)} each</div>
              </div>
            </div>
            <button
              type="button" disabled={sellMutation.isPending} onClick={() => sellMutation.mutate(inv.id)}
              className="pixel-button pixel-border bg-secondary text-secondary-foreground px-2.5 py-1.5 text-[8px] disabled:opacity-40 shrink-0"
              data-testid={`button-sell-${inv.id}`}
            >SELL</button>
          </div>
        ))}
        {tab === 'sell' && sellable.length > 0 && (
          <button type="button" disabled={spareMutation.isPending} onClick={() => spareMutation.mutate()}
            className="pixel-button pixel-border bg-secondary text-secondary-foreground w-full py-1.5 text-[8px] disabled:opacity-40" data-testid="button-sell-spare">
            SELL ALL SPARE GEAR</button>
        )}
        {tab === 'inn' && (
          <div className="bg-black/40 border-2 border-[#5a3a1c] p-2 space-y-2">
            <div className="text-[9px] text-white">🛏️ Rest by the fire and recover all your health.</div>
            <div className="text-[8px] text-white/60">HP {character.health}/{character.maxHealth}</div>
            <button type="button" disabled={restMutation.isPending || character.gold < restCost || character.health >= character.maxHealth}
              onClick={() => restMutation.mutate()}
              className="pixel-button pixel-border bg-accent text-black px-2.5 py-1.5 text-[8px] disabled:opacity-40" data-testid="button-inn-rest">
              REST 🪙 {restCost}</button>
          </div>
        )}
        {tab === 'smith' && (['strength', 'defense'] as const).map(stat => (
          <div key={stat} className="flex items-center justify-between gap-2 bg-black/40 border-2 border-[#5a3a1c] px-2 py-1.5">
            <div>
              <div className="text-[9px] text-white">{stat === 'strength' ? '⚔️ Sharpen weapons (+1 STR)' : '🛡️ Reinforce armor (+1 DEF)'}</div>
              <div className="text-[8px] text-white/60">Now {character[stat]} · 🪙 {forgeCost(character[stat])}</div>
            </div>
            <button type="button" disabled={forgeMutation.isPending || character.gold < forgeCost(character[stat])}
              onClick={() => forgeMutation.mutate(stat)}
              className="pixel-button pixel-border bg-accent text-black px-2.5 py-1.5 text-[8px] disabled:opacity-40 shrink-0" data-testid={`button-forge-${stat}`}>UPGRADE</button>
          </div>
        ))}
        {tab === 'buy' && items.length === 0 && <div className="text-[9px] text-white/60">No items available.</div>}
        {tab === 'sell' && sellable.length === 0 && <div className="text-[9px] text-white/60">Nothing to sell. Equipped gear can't be sold.</div>}
      </div>
    </div>
  );
}
