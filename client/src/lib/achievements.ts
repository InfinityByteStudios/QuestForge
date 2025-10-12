import { apiRequest } from '@/lib/queryClient';
import type { Character, CharacterQuest } from '@shared/schema';

/**
 * Check and unlock achievements based on game events
 */
export async function checkAchievements(
  characterId: string,
  event: 'combat_victory' | 'level_up' | 'quest_complete' | 'gold_earned',
  context: {
    character?: Character;
    enemyId?: string;
    newLevel?: number;
    questsCompleted?: number;
    currentGold?: number;
  }
): Promise<string[]> {
  const unlockedAchievements: string[] = [];

  try {
    // First Blood: Defeat your first enemy
    if (event === 'combat_victory') {
      const firstBloodUnlocked = await tryUnlockAchievement(characterId, 'first_blood');
      if (firstBloodUnlocked) unlockedAchievements.push('First Blood');
      
      // Goblin Slayer: Defeat 10 goblins
      if (context.enemyId === 'goblin') {
        // We'd need to track goblin kills separately, for now just attempt unlock
        const goblinSlayerUnlocked = await tryUnlockAchievement(characterId, 'goblin_slayer');
        if (goblinSlayerUnlocked) unlockedAchievements.push('Goblin Slayer');
      }
    }

    // Level achievements
    if (event === 'level_up' && context.newLevel) {
      if (context.newLevel >= 5) {
        const level5Unlocked = await tryUnlockAchievement(characterId, 'level_5');
        if (level5Unlocked) unlockedAchievements.push('Getting Stronger');
      }
      if (context.newLevel >= 10) {
        const level10Unlocked = await tryUnlockAchievement(characterId, 'level_10');
        if (level10Unlocked) unlockedAchievements.push('Warrior');
      }
    }

    // Quest achievements
    if (event === 'quest_complete' && context.questsCompleted !== undefined) {
      if (context.questsCompleted >= 1) {
        const firstQuestUnlocked = await tryUnlockAchievement(characterId, 'first_quest');
        if (firstQuestUnlocked) unlockedAchievements.push('Quest Begun');
      }
      if (context.questsCompleted >= 5) {
        const questMasterUnlocked = await tryUnlockAchievement(characterId, 'quest_master');
        if (questMasterUnlocked) unlockedAchievements.push('Quest Master');
      }
    }

    // Gold achievement
    if (event === 'gold_earned' && context.currentGold !== undefined) {
      if (context.currentGold >= 500) {
        const goldHoarderUnlocked = await tryUnlockAchievement(characterId, 'gold_hoarder');
        if (goldHoarderUnlocked) unlockedAchievements.push('Gold Hoarder');
      }
    }
  } catch (error) {
    console.error('Error checking achievements:', error);
  }

  return unlockedAchievements;
}

async function tryUnlockAchievement(characterId: string, achievementId: string): Promise<boolean> {
  try {
    const response = await apiRequest(
      'POST',
      `/api/characters/${characterId}/achievements/${achievementId}`,
      {}
    );
    
    if (!response.ok) {
      if (response.status === 409) {
        // Already unlocked
        return false;
      }
      throw new Error(`Failed to unlock achievement: ${response.statusText}`);
    }
    
    return true;
  } catch (error) {
    console.error(`Error unlocking achievement ${achievementId}:`, error);
    return false;
  }
}
