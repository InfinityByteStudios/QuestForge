import { useQuery } from '@tanstack/react-query';
import type { Achievement, CharacterAchievement } from '@shared/schema';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';

interface AchievementsPanelProps {
  characterId: string;
}

export function AchievementsPanel({ characterId }: AchievementsPanelProps) {
  const { data: allAchievements = [], isLoading: achievementsLoading } = useQuery<Achievement[]>({
    queryKey: ['/api/achievements'],
  });

  const { data: characterAchievements = [], isLoading: unlockedLoading } = useQuery<CharacterAchievement[]>({
    queryKey: ['/api/characters', characterId, 'achievements'],
  });

  if (achievementsLoading || unlockedLoading) {
    return (
      <div className="pixel-border bg-card p-4">
        <div className="text-xs">Loading achievements...</div>
      </div>
    );
  }

  const unlockedIds = new Set(characterAchievements.map(ca => ca.achievementId));
  
  // Group by category
  const categories: Record<string, Achievement[]> = {
    combat: [],
    progression: [],
    exploration: [],
    quests: []
  };
  
  allAchievements.forEach(achievement => {
    if (categories[achievement.category]) {
      categories[achievement.category].push(achievement);
    }
  });

  const unlocked = allAchievements.filter(a => unlockedIds.has(a.id));
  const locked = allAchievements.filter(a => !unlockedIds.has(a.id));

  return (
    <div className="pixel-border bg-card p-4 h-full flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-accent text-sm">ACHIEVEMENTS</h2>
        <Badge variant="outline" className="pixel-border">
          {unlocked.length}/{allAchievements.length}
        </Badge>
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-4">
          {/* Unlocked Achievements */}
          {unlocked.length > 0 && (
            <div>
              <h3 className="text-xs text-accent mb-2">UNLOCKED</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {unlocked.map(achievement => {
                  const charAchievement = characterAchievements.find(
                    ca => ca.achievementId === achievement.id
                  );
                  return (
                    <Card key={achievement.id} className="pixel-border bg-background p-3">
                      <div className="flex items-start gap-3">
                        <div className="text-2xl">{achievement.icon}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="text-xs font-bold text-accent">{achievement.title}</h4>
                            <Badge variant="secondary" className="text-[10px] px-1">
                              {achievement.category}
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground mb-1">
                            {achievement.description}
                          </p>
                          {charAchievement && (
                            <p className="text-[9px] text-muted-foreground">
                              Unlocked: {new Date(charAchievement.unlockedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* Locked Achievements */}
          {locked.length > 0 && (
            <div>
              <h3 className="text-xs text-accent mb-2">LOCKED</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {locked.map(achievement => (
                  <Card key={achievement.id} className="pixel-border bg-background p-3 opacity-50">
                    <div className="flex items-start gap-3">
                      <div className="text-2xl grayscale">{achievement.icon}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="text-xs font-bold">???</h4>
                          <Badge variant="secondary" className="text-[10px] px-1">
                            {achievement.category}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          {achievement.description}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {allAchievements.length === 0 && (
            <div className="text-center text-xs text-muted-foreground py-8">
              No achievements available yet.
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
