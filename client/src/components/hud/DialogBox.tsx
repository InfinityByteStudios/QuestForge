import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CharacterQuest, Quest } from '@shared/schema';
import { npcById } from '@shared/npcs';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';

export function DialogBox({ npcId }: { npcId: string }) {
  const { state, dispatch, addToActionLog } = useGame();
  const qc = useQueryClient();
  const npc = npcById(npcId);
  const [lineIdx, setLineIdx] = useState(0);
  const [shown, setShown] = useState(0);

  const { data: quests = [] } = useQuery<Quest[]>({
    queryKey: ['/api/quests'],
    queryFn: async () => (await apiRequest('GET', '/api/quests')).json(),
  });
  const { data: mine = [] } = useQuery<CharacterQuest[]>({
    queryKey: ['/api/characters', state.characterId, 'quests'],
    queryFn: async () => (await apiRequest('GET', `/api/characters/${state.characterId}/quests`)).json(),
    enabled: !!state.characterId,
  });

  const accept = useMutation({
    mutationFn: async (questId: string) => (await apiRequest('POST', `/api/characters/${state.characterId}/quests`, { questId })).json(),
    onSuccess: (_d, questId) => {
      qc.invalidateQueries({ queryKey: ['/api/characters', state.characterId, 'quests'] });
      const q = quests.find(x => x.id === questId);
      if (q) addToActionLog(`Quest accepted: ${q.title}`, 'info');
    },
    onError: (e: Error) => addToActionLog(e.message.replace(/^\d+:\s*/, '').replace(/^\{"message":"(.*)"\}$/, '$1'), 'error'),
  });

  const lines = npc?.lines ?? [];
  const onQuests = lineIdx >= lines.length;
  const text = lines[lineIdx] ?? '';

  // Typewriter
  useEffect(() => { setShown(0); }, [lineIdx, npcId]);
  useEffect(() => {
    if (onQuests || shown >= text.length) return;
    const id = window.setTimeout(() => setShown(s => s + 1), 22);
    return () => window.clearTimeout(id);
  }, [shown, text, onQuests]);

  const close = () => dispatch({ type: 'SET_DIALOG', payload: null });
  const advance = () => {
    if (onQuests) return;
    if (shown < text.length) { setShown(text.length); return; }
    setLineIdx(i => i + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!npc) return null;
  const offered = npc.quests.map(id => quests.find(q => q.id === id)).filter((q): q is Quest => !!q);

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-2 sm:p-4 pointer-events-none" data-testid="dialog-box">
      <div className="qf-panel qf-rise w-full max-w-3xl pointer-events-auto font-pixel max-h-[70vh] flex flex-col">
        <div className="flex gap-3 sm:gap-4 p-3 sm:p-4 min-h-0">
          <div className="shrink-0 flex flex-col items-center gap-2">
            <div className="w-16 h-16 sm:w-20 sm:h-20 border-[3px] border-[#c99a5b] flex items-end justify-center overflow-hidden" style={{ background: 'linear-gradient(#3b4a8a,#6a4a7a)' }}>
              <div className="relative w-10 sm:w-12 h-12 sm:h-14">
                <div className="absolute left-1.5 top-0 w-7 sm:w-9 h-6 sm:h-7" style={{ background: npc.look.hair }} />
                <div className="absolute left-2 top-2 w-6 sm:w-8 h-5 sm:h-6" style={{ background: '#f0c9a0' }} />
                <div className="absolute left-3 top-4 w-1 h-1 bg-black" /><div className="absolute right-3 top-4 w-1 h-1 bg-black" />
                <div className="absolute inset-x-0 bottom-0 h-5 sm:h-6" style={{ background: npc.look.body, borderTop: `3px solid ${npc.look.trim}` }} />
              </div>
            </div>
          </div>
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-accent text-[11px] qf-title-text">{npc.name.toUpperCase()}</span>
              <span className="text-[8px] text-white/50">{npc.title}</span>
            </div>

            {!onQuests ? (
              <button type="button" onClick={advance} className="text-left mt-3 min-h-[56px] text-[10px] sm:text-[11px] leading-relaxed text-white" data-testid="dialog-text">
                {text.slice(0, shown)}
                {shown >= text.length && <span className="qf-blink text-accent ml-1">▼</span>}
              </button>
            ) : (
              <div className="mt-2 space-y-2 overflow-y-auto min-h-0" data-testid="dialog-quests">
                {offered.length === 0 && <p className="text-[10px] text-white/80 leading-relaxed">Safe travels, adventurer.</p>}
                {offered.map(q => {
                  const cq = mine.find(c => c.questId === q.id);
                  const done = !!cq?.completed;
                  const active = !!cq && cq.active && !cq.completed;
                  return (
                    <div key={q.id} className="bg-black/40 border-[3px] border-[#5a3a1c] p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] text-accent">{q.title.toUpperCase()}</div>
                          <div className="text-[8px] text-white/70 mt-1 leading-relaxed">{q.description}</div>
                          <div className="flex flex-wrap gap-1.5 mt-1.5 text-[7px]">
                            {q.reward.experience ? <span className="text-[#9ec8ff]">+{q.reward.experience} XP</span> : null}
                            {q.reward.gold ? <span className="text-accent">+{q.reward.gold} GOLD</span> : null}
                            {q.reward.items?.map(i => <span key={i.id} className="text-[#7dffb0]">{i.quantity}× {i.id.replace(/_/g, ' ').toUpperCase()}</span>)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {done ? <span className="text-[9px] text-[#5be07a]">✓ DONE</span>
                            : active ? <span className="text-[9px] text-[#9ec8ff]">{cq!.progress}/{q.targetAmount}</span>
                            : (
                              <button
                                type="button" disabled={accept.isPending} onClick={() => accept.mutate(q.id)}
                                className="pixel-button pixel-border bg-accent text-black px-3 py-2 text-[9px]" data-testid={`button-accept-${q.id}`}
                              >ACCEPT</button>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between px-4 py-2 border-t-[3px] border-[#5a3a1c] text-[8px] text-white/50 shrink-0">
          <span>{onQuests ? 'ESC to leave' : 'E / SPACE to continue'}</span>
          <button type="button" onClick={close} className="px-3 py-1.5 bg-[#2a170b] border-2 border-[#c99a5b] text-white hover:border-accent" data-testid="button-dialog-close">
            {onQuests ? 'GOODBYE' : 'SKIP'}
          </button>
        </div>
      </div>
    </div>
  );
}
