import type { ReactNode } from 'react';
import { useGame } from '@/contexts/GameContext';

export function PanelFrame({ title, icon, children, wide = false }: { title: string; icon: string; children: ReactNode; wide?: boolean }) {
  const { dispatch } = useGame();
  const close = () => dispatch({ type: 'SET_PANEL', payload: null });
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-6 bg-black/65 backdrop-blur-[2px]"
      onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}
      role="dialog" aria-modal="true" aria-label={title}
    >
      <div className={`qf-panel qf-rise w-full ${wide ? 'max-w-5xl' : 'max-w-3xl'} max-h-full flex flex-col font-pixel`}>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b-[3px] border-[#5a3a1c] shrink-0">
          <h2 className="text-accent text-xs sm:text-sm qf-title-text"><span aria-hidden className="mr-2">{icon}</span>{title}</h2>
          <button
            type="button" onClick={close} aria-label="Close"
            className="w-8 h-8 bg-[#2a170b] border-2 border-[#c99a5b] text-white hover:border-accent hover:text-accent text-sm"
            data-testid="button-close-panel"
          >✕</button>
        </div>
        <div className="p-3 sm:p-4 overflow-y-auto min-h-0">{children}</div>
      </div>
    </div>
  );
}
