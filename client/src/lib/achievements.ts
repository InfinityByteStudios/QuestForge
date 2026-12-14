import { apiRequest } from '@/lib/queryClient';
import type { Character, CharacterQuest } from '@shared/schema';

/**
 * Check and unlock achievements based on game events
 */
export async function checkAchievements(
  characterId: string,
  event: 'combat_victory' | 'level_up' | 'quest_complete' | 'gold_earned' | 'zone_enter' | 'craft' | 'shop' | 'chest_open',
  context: {
    character?: Character;
    enemyId?: string;
    zoneId?: string;
    chestsOpened?: number;
    chestsTotal?: number;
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

    if (event === 'combat_victory' && context.enemyId === 'bone_king') {
      if (await tryUnlockAchievement(characterId, 'boss_slayer')) unlockedAchievements.push('Kingslayer');
    }

    if (event === 'zone_enter') {
      const z = context.zoneId ?? '';
      if (z === 'forest' || z === 'dark_forest_shop' || z === 'ruins' || z === 'ruins_shop') {
        if (await tryUnlockAchievement(characterId, 'forest_pioneer')) unlockedAchievements.push('Forest Pioneer');
      }
      if (z === 'ruins' || z === 'ruins_shop') {
        if (await tryUnlockAchievement(characterId, 'explorer')) unlockedAchievements.push('Explorer');
      }
    }

    if (event === 'craft') {
      if (await tryUnlockAchievement(characterId, 'crafter')) unlockedAchievements.push('Apprentice Brewer');
    }

    if (event === 'shop') {
      if (await tryUnlockAchievement(characterId, 'shopper')) unlockedAchievements.push('Window Shopper');
    }

    if (event === 'chest_open') {
      if (await tryUnlockAchievement(characterId, 'treasure_hunter')) unlockedAchievements.push('Treasure Hunter');
      if (context.chestsOpened !== undefined && context.chestsOpened >= (context.chestsTotal ?? Infinity)) {
        if (await tryUnlockAchievement(characterId, 'chest_collector')) unlockedAchievements.push('Chest Collector');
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
