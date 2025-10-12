import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Character } from '@shared/schema';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useGame } from '@/contexts/GameContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useState } from 'react';

interface StatAllocationProps {
  character: Character;
}

export function StatAllocation({ character }: StatAllocationProps) {
  const { addToActionLog } = useGame();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [tempStats, setTempStats] = useState({
    strength: 0,
    magic: 0,
    agility: 0,
    defense: 0
  });

  const totalAllocated = Object.values(tempStats).reduce((sum, val) => sum + val, 0);
  const remainingPoints = character.unspentPoints - totalAllocated;

  const allocateStatsMutation = useMutation({
    mutationFn: async (stats: typeof tempStats) => {
      const updates = {
        strength: character.strength + stats.strength,
        magic: character.magic + stats.magic,
        agility: character.agility + stats.agility,
        defense: character.defense + stats.defense,
        unspentPoints: character.unspentPoints - totalAllocated
      };
      
      const response = await apiRequest('PATCH', `/api/characters/${character.id}`, updates);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/characters', character.id] });
      addToActionLog(`Allocated ${totalAllocated} stat points!`, 'success');
      setTempStats({ strength: 0, magic: 0, agility: 0, defense: 0 });
      setIsOpen(false);
    },
    onError: (error: any) => {
      addToActionLog(`Failed to allocate stats: ${error.message}`, 'error');
    }
  });

  const adjustTempStat = (stat: keyof typeof tempStats, change: number) => {
    const newValue = tempStats[stat] + change;
    const newTotal = totalAllocated - tempStats[stat] + newValue;
    
    if (newValue >= 0 && newTotal <= character.unspentPoints) {
      setTempStats(prev => ({ ...prev, [stat]: newValue }));
    }
  };

  const handleReset = () => {
    setTempStats({ strength: 0, magic: 0, agility: 0, defense: 0 });
  };

  const handleAllocate = () => {
    if (totalAllocated > 0) {
      allocateStatsMutation.mutate(tempStats);
    }
  };

  if (character.unspentPoints === 0) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button 
          className="pixel-button pixel-border bg-accent text-accent-foreground w-full text-xs animate-pulse"
        >
          ⬆️ ALLOCATE STATS ({character.unspentPoints} points)
        </Button>
      </DialogTrigger>
      <DialogContent className="pixel-border bg-card max-w-md">
        <DialogHeader>
          <DialogTitle className="text-accent">ALLOCATE STAT POINTS</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="text-xs text-center p-2 bg-muted pixel-border">
            <span className="text-accent font-bold">{remainingPoints}</span> points remaining
          </div>

          {/* Stat Allocators */}
          <div className="space-y-3">
            {(['strength', 'magic', 'agility', 'defense'] as const).map(stat => (
              <Card key={stat} className="pixel-border p-3">
                <div className="flex justify-between items-center mb-2">
                  <div>
                    <div className="text-xs font-bold uppercase text-accent">{stat}</div>
                    <div className="text-[10px] text-muted-foreground">
                      Current: {character[stat]} → {character[stat] + tempStats[stat]}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2 justify-between">
                  <Button
                    size="sm"
                    variant="destructive"
                    className="pixel-button pixel-border w-8 h-8 text-xs"
                    onClick={() => adjustTempStat(stat, -1)}
                    disabled={tempStats[stat] === 0}
                  >
                    -
                  </Button>
                  
                  <div className="flex-1 text-center">
                    <span className="text-lg font-bold text-accent">
                      +{tempStats[stat]}
                    </span>
                  </div>
                  
                  <Button
                    size="sm"
                    className="pixel-button pixel-border bg-secondary text-secondary-foreground w-8 h-8 text-xs"
                    onClick={() => adjustTempStat(stat, 1)}
                    disabled={remainingPoints === 0}
                  >
                    +
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Stat Descriptions */}
          <div className="text-[10px] text-muted-foreground space-y-1 p-2 bg-muted pixel-border">
            <div><strong>Strength:</strong> Increases physical damage</div>
            <div><strong>Magic:</strong> Increases magical damage</div>
            <div><strong>Agility:</strong> Improves dodge chance (future)</div>
            <div><strong>Defense:</strong> Reduces incoming damage</div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="pixel-button pixel-border flex-1 text-xs"
              onClick={handleReset}
              disabled={totalAllocated === 0}
            >
              RESET
            </Button>
            <Button
              className="pixel-button pixel-border bg-accent text-accent-foreground flex-1 text-xs"
              onClick={handleAllocate}
              disabled={totalAllocated === 0 || allocateStatsMutation.isPending}
            >
              {allocateStatsMutation.isPending ? 'ALLOCATING...' : `CONFIRM (${totalAllocated})`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
    