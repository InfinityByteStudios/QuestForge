import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Character } from '@shared/schema';
import { useGame } from '@/contexts/GameContext';
import { apiRequest } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface DeathModalProps {
  character: Character;
}

export function DeathModal({ character }: DeathModalProps) {
  const { addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(character.health <= 0);

  const respawnMutation = useMutation({
    mutationFn: async () => {
      const goldLoss = Math.floor(character.gold * 0.1);
      const newGold = character.gold - goldLoss;
      
      const response = await apiRequest('PATCH', `/api/characters/${character.id}`, {
        health: character.maxHealth,
        currentLocationId: 'village',
        gold: Math.max(0, newGold)
      });
      
      return response.json();
    },
    onSuccess: (updatedCharacter) => {
      queryClient.setQueryData(['/api/characters', character.id], updatedCharacter);
      queryClient.invalidateQueries({
        queryKey: ['/api/characters', character.id, 'combat']
      });
      setIsOpen(false);
      addToActionLog('You have respawned at the village. Rest and prepare for your next adventure.', 'info');
    }
  });

  const goldLoss = Math.floor(character.gold * 0.1);

  return (
    <Dialog open={isOpen} onOpenChange={() => {}}>
      <DialogContent className="pixel-border bg-card p-6 max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-destructive text-center text-xl mb-2">💀 DEFEATED 💀</DialogTitle>
          <DialogDescription className="text-center space-y-3">
            <p className="text-sm">
              You have been defeated in battle!
            </p>
            <div className="pixel-border bg-background p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Death Penalty:</p>
              <p className="text-xs text-destructive">-{goldLoss} gold ({character.gold} → {Math.max(0, character.gold - goldLoss)})</p>
              <p className="text-xs text-accent">Respawn at: Village Center</p>
              <p className="text-xs text-accent">Health restored: {character.maxHealth}</p>
            </div>
            <p className="text-xs text-muted-foreground italic">
              "Defeat is not the end, but a lesson learned. Rise again, adventurer!"
            </p>
          </DialogDescription>
        </DialogHeader>
        
        <div className="mt-4 space-y-2">
          <Button
            className="pixel-button pixel-border bg-accent text-accent-foreground w-full py-3 text-sm font-bold"
            onClick={() => respawnMutation.mutate()}
            disabled={respawnMutation.isPending}
          >
            {respawnMutation.isPending ? 'RESPAWNING...' : '⚰️ RESPAWN AT VILLAGE'}
          </Button>
          
          {goldLoss === 0 && (
            <p className="text-xs text-center text-muted-foreground">
              (No gold to lose)
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
