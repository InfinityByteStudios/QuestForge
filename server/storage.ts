import { 
  type Character, 
  type InsertCharacter,
  type Location,
  type InsertLocation,
  type Quest,
  type InsertQuest,
  type CharacterQuest,
  type InsertCharacterQuest,
  type Enemy,
  type InsertEnemy,
  type CombatSession,
  type InsertCombatSession,
  type Item,
  type InsertItem,
  type Achievement,
  type InsertAchievement,
  type CharacterAchievement,
  type InsertCharacterAchievement
} from "../shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Character operations
  getCharacter(id: string): Promise<Character | undefined>;
  createCharacter(character: InsertCharacter, userId?: string | null): Promise<Character>;
  updateCharacter(id: string, updates: Partial<Character>): Promise<Character>;
  deleteCharacter(id: string): Promise<void>;
  /** Owner (auth uid) of a character, or null when it is an unowned/guest character. */
  getCharacterOwner(id: string): Promise<string | null>;
  listCharactersByUser(userId: string): Promise<Character[]>;
  getExploreCooldown(characterId: string): Promise<number>;
  setExploreCooldown(characterId: string, until: number): Promise<void>;
  
  // Location operations
  getLocation(id: string): Promise<Location | undefined>;
  getAllLocations(): Promise<Location[]>;
  createLocation(location: InsertLocation): Promise<Location>;
  
  // Quest operations
  getQuest(id: string): Promise<Quest | undefined>;
  getAllQuests(): Promise<Quest[]>;
  getQuestsByLocation(locationId: string): Promise<Quest[]>;
  
  // Character quest operations
  getCharacterQuests(characterId: string): Promise<CharacterQuest[]>;
  createCharacterQuest(characterQuest: InsertCharacterQuest): Promise<CharacterQuest>;
  updateCharacterQuest(id: string, updates: Partial<CharacterQuest>): Promise<CharacterQuest>;
  deleteCharacterQuest(id: string): Promise<void>;
  
  // Enemy operations
  getEnemy(id: string): Promise<Enemy | undefined>;
  getEnemiesByLocation(locationId: string): Promise<Enemy[]>;
  
  // Combat operations
  getCombatSession(characterId: string): Promise<CombatSession | undefined>;
  createCombatSession(session: InsertCombatSession): Promise<CombatSession>;
  updateCombatSession(id: string, updates: Partial<CombatSession>): Promise<CombatSession>;
  /**
   * Atomically claims the enemy's scheduled auto-attack. Resolves to the updated
   * session only for the single caller whose `expectedNextAttackAt` still matches;
   * concurrent pollers get null, so an attack is never applied twice.
   */
  claimEnemyAttack(id: string, expectedNextAttackAt: number, updates: Partial<CombatSession>): Promise<CombatSession | null>;
  deleteCombatSession(id: string): Promise<void>;
  
  // Item operations
  getItem(id: string): Promise<Item | undefined>;
  getAllItems(): Promise<Item[]>;
  
  // Achievement operations
  getAchievement(id: string): Promise<Achievement | undefined>;
  getAllAchievements(): Promise<Achievement[]>;
  getCharacterAchievements(characterId: string): Promise<CharacterAchievement[]>;
  unlockAchievement(characterAchievement: InsertCharacterAchievement): Promise<CharacterAchievement | null>;

  // Hidden chests (each can be opened once per character)
  getOpenedChests(characterId: string): Promise<string[]>;
  /** Marks a chest opened. Resolves false if this character already opened it. */
  openChest(characterId: string, chestId: string): Promise<boolean>;
}

/** Starter kit every new character receives. */
const STARTER_INVENTORY: Character["inventory"] = [
  { id: "wooden_sword", name: "Wooden Sword", type: "weapon", quantity: 1, icon: "🗡️" },
  { id: "shield", name: "Wooden Shield", type: "armor", quantity: 1, icon: "🛡️" },
  { id: "health_potion", name: "Health Potion", type: "consumable", quantity: 3, icon: "💊" }
];

export function buildNewCharacter(id: string, input: InsertCharacter): Character {
  return {
    ...input,
    id,
    level: input.level || 1,
    experience: input.experience || 0,
    health: input.health || 100,
    maxHealth: input.maxHealth || 100,
    strength: input.strength || 10,
    magic: input.magic || 10,
    agility: input.agility || 10,
    defense: input.defense || 10,
    gold: input.gold || 50,
    unspentPoints: input.unspentPoints || 0,
    currentLocationId: input.currentLocationId || "village",
    equipment: input.equipment && Object.keys(input.equipment).length > 0
      ? input.equipment
      : { weapon: "wooden_sword", armor: "shield" },
    inventory: STARTER_INVENTORY.map(i => ({ ...i }))
  };
}

export class MemStorage implements IStorage {
  private characters: Map<string, Character>;
  private locations: Map<string, Location>;
  private quests: Map<string, Quest>;
  private characterQuests: Map<string, CharacterQuest>;
  private enemies: Map<string, Enemy>;
  private combatSessions: Map<string, CombatSession>;
  private items: Map<string, Item>;
  private shopInventories: Map<string, string[]>; // locationId -> item ids
  private explorationCooldowns: Map<string, number>;
  private owners: Map<string, string> = new Map();
  private achievements: Map<string, Achievement>;
  private characterAchievements: Map<string, CharacterAchievement>;
  private openedChests: Set<string>;

  constructor() {
    this.characters = new Map();
    this.locations = new Map();
    this.quests = new Map();
    this.characterQuests = new Map();
    this.enemies = new Map();
    this.combatSessions = new Map();
    this.items = new Map();
    this.shopInventories = new Map();
    // Exploration cooldowns: characterId -> nextAllowedEpochMs
    this.explorationCooldowns = new Map<string, number>();
    this.achievements = new Map();
    this.characterAchievements = new Map();
    this.openedChests = new Set();
    
    this.initializeGameData();
  }

  private initializeGameData() {
    // Initialize locations
    const locations: Location[] = [
      {
        id: "village",
        name: "Village Center",
        description: "The bustling heart of the starting village",
        levelRecommendation: 1,
        x: 32,
        y: 32,
        icon: "🏘️",
        accessible: true
      },
      {
        id: "village_shop",
        name: "Village Shop",
        description: "A small shop selling basic gear and supplies",
        levelRecommendation: 1,
        x: 160,
        y: 40,
        icon: "🛒",
        accessible: true
      },
      {
        id: "training_grounds",
        name: "Training Grounds",
        description: "A safe area to practice combat against a dummy",
        levelRecommendation: 1,
        x: 32,
        y: 176,
        icon: "�",
        accessible: true
      },
      {
        id: "forest",
        name: "Dark Forest",
        description: "A mysterious forest filled with dangerous creatures",
        levelRecommendation: 5,
        x: 240,
        y: 200,
        icon: "🌲",
        accessible: true
      },
      {
        id: "dark_forest_shop",
        name: "Dark Forest Shop",
        description: "An outpost trading in forest spoils",
        levelRecommendation: 5,
        x: 280,
        y: 240,
        icon: "🛒",
        accessible: true
      },
      {
        id: "ruins",
        name: "Ancient Ruins",
        description: "Crumbling structures hiding ancient secrets",
        levelRecommendation: 15,
        x: 400,
        y: 120,
        icon: "🏛️",
        accessible: true
      }
      ,
      {
        id: "ruins_shop",
        name: "Ruins Camp",
        description: "An expedition camp trading ancient relics",
        levelRecommendation: 15,
        x: 440,
        y: 160,
        icon: "🛒",
        accessible: true
      }
    ];
    
    locations.forEach(location => {
      const fullLocation: Location = {
        ...location,
        levelRecommendation: location.levelRecommendation || 1,
        accessible: location.accessible !== false
      };
      this.locations.set(fullLocation.id, fullLocation);
    });

    // Initialize items
    const items: Item[] = [
      {
        id: "wooden_sword",
        name: "Wooden Sword",
        type: "weapon",
        icon: "🗡️",
        description: "A basic wooden practice sword",
        stats: { attack: 2 },
        consumable: false,
        sellValue: 10
      },
      {
        id: "sword",
        name: "Iron Sword",
        type: "weapon",
        icon: "⚔️",
        description: "A sturdy iron sword",
        stats: { attack: 5 },
        consumable: false,
        sellValue: 50
      },
      {
        id: "steel_sword",
        name: "Steel Sword",
        type: "weapon",
        icon: "⚔️",
        description: "A sharp steel sword",
        stats: { attack: 9 },
        consumable: false,
        sellValue: 120
      },
      {
        id: "shield",
        name: "Wooden Shield",
        type: "armor",
        icon: "🛡️",
        description: "A basic wooden shield",
        stats: { defense: 3 },
        consumable: false,
        sellValue: 30
      },
      {
        id: "iron_shield",
        name: "Iron Shield",
        type: "armor",
        icon: "🛡️",
        description: "A reinforced iron shield",
        stats: { defense: 5 },
        consumable: false,
        sellValue: 70
      },
      {
        id: "steel_shield",
        name: "Steel Shield",
        type: "armor",
        icon: "🛡️",
        description: "A durable steel shield",
        stats: { defense: 9 },
        consumable: false,
        sellValue: 140
      },
      {
        id: "health_potion",
        name: "Health Potion",
        type: "consumable",
        icon: "💊",
        description: "Restores 30 HP",
        stats: { health: 30 },
        consumable: true,
        sellValue: 10
      },
      {
        id: "magic_scroll",
        name: "Magic Scroll",
        type: "consumable",
        icon: "🔮",
        description: "Casts a magic spell",
        stats: { magic: 15 },
        consumable: true,
        sellValue: 25
      },
      {
        id: "herb",
        name: "Healing Herb",
        type: "consumable",
        icon: "🌿",
        description: "A natural healing herb",
        stats: { health: 10 },
        consumable: true,
        sellValue: 5
      },
      {
        id: "elixir",
        name: "Elixir",
        type: "consumable",
        icon: "🧪",
        description: "A potent brew that restores 100 HP",
        stats: { health: 100 },
        consumable: true,
        sellValue: 60
      }
    ];
    
  items.forEach(item => this.items.set(item.id, item));

  // Define per-location shop inventories (basic example)
  this.shopInventories.set('village_shop', ['wooden_sword', 'sword', 'shield', 'health_potion', 'herb']);
  const forestInventory = ['sword', 'steel_sword', 'iron_shield', 'health_potion', 'herb'];
  const ruinsInventory = ['steel_sword', 'steel_shield', 'magic_scroll', 'health_potion', 'elixir'];
  this.shopInventories.set('dark_forest_shop', forestInventory);
  this.shopInventories.set('ruins_shop', ruinsInventory);
  // Also allow shopping directly in combat areas if player expects it
  this.shopInventories.set('forest', forestInventory);
  this.shopInventories.set('ruins', ruinsInventory);

    // Initialize enemies
    const enemies: Enemy[] = [
      {
        id: "training_dummy",
        name: "Training Dummy",
        health: 30,
        attack: 3,
        defense: 0,
        experience: 10,
        gold: 0,
        icon: "🪵",
        locationId: "training_grounds"
      },
      {
        id: "goblin",
        name: "Forest Goblin",
        health: 90,
        attack: 8,
        defense: 2,
        experience: 25,
        gold: 10,
        icon: "👹",
        locationId: "forest"
      },
      {
        id: "skeleton",
        name: "Ancient Skeleton",
        health: 100,
        attack: 12,
        defense: 5,
        experience: 50,
        gold: 25,
        icon: "💀",
        locationId: "ruins"
      },
      {
        id: "wolf",
        name: "Grey Wolf",
        health: 70,
        attack: 7,
        defense: 1,
        experience: 20,
        gold: 6,
        icon: "🐺",
        locationId: "forest"
      },
      {
        id: "bandit",
        name: "Road Bandit",
        health: 95,
        attack: 10,
        defense: 3,
        experience: 35,
        gold: 20,
        icon: "🥷",
        locationId: "ruins"
      },
      {
        id: "rat",
        name: "Field Rat",
        health: 25,
        attack: 2,
        defense: 0,
        experience: 8,
        gold: 2,
        icon: "🐀",
        locationId: "village"
      },
      {
        id: "spider",
        name: "Giant Spider",
        health: 85,
        attack: 9,
        defense: 2,
        experience: 30,
        gold: 9,
        icon: "🕷️",
        locationId: "forest"
      },
      {
        id: "wraith",
        name: "Restless Wraith",
        health: 110,
        attack: 14,
        defense: 4,
        experience: 55,
        gold: 30,
        icon: "👻",
        locationId: "ruins"
      },
      {
        id: "bone_king",
        name: "Bone King",
        health: 420,
        attack: 22,
        defense: 10,
        experience: 500,
        gold: 300,
        icon: "👑",
        locationId: "ruins"
      }
    ];
    
    enemies.forEach(enemy => this.enemies.set(enemy.id, enemy));

    // Initialize quests
    const quests: Quest[] = [
      {
        id: "goblin_problem",
        title: "Goblin Problem",
        description: "The village elder asks you to defeat forest goblins threatening travelers",
        type: "kill",
        target: "goblin",
        targetAmount: 5,
        reward: { experience: 200, gold: 50 },
        locationId: "village"
      },
      {
        id: "wolf_menace",
        title: "Wolf Menace",
        description: "Wolves have been spotted near the village. Help protect the livestock!",
        type: "kill",
        target: "wolf",
        targetAmount: 3,
        reward: { experience: 150, gold: 30 },
        locationId: "village"
      },
      {
        id: "bandit_threat",
        title: "Bandit Threat",
        description: "Bandits are raiding merchants on the road. Put an end to their crimes!",
        type: "kill",
        target: "bandit",
        targetAmount: 4,
        reward: { experience: 300, gold: 100, items: [{ id: "sword", quantity: 1 }] },
        locationId: "village"
      },
      {
        id: "training_basics",
        title: "Training Basics",
        description: "The village trainer wants you to practice combat. Use the training dummy!",
        type: "kill",
        target: "training_dummy",
        targetAmount: 1,
        reward: { experience: 50, gold: 10 },
        locationId: "training_grounds"
      },
      {
        id: "combat_mastery",
        title: "Combat Mastery",
        description: "Prove your worth by defeating the training dummy 10 times",
        type: "kill",
        target: "training_dummy",
        targetAmount: 10,
        reward: { experience: 500, gold: 75, items: [{ id: "steel_sword", quantity: 1 }] },
        locationId: "training_grounds"
      },
      {
        id: "forest_patrol",
        title: "Forest Patrol",
        description: "The forest has become dangerous. Clear out any threats you find!",
        type: "kill",
        target: "goblin",
        targetAmount: 10,
        reward: { experience: 400, gold: 120 },
        locationId: "forest"
      },
      {
        id: "rat_catcher",
        title: "Rat Catcher",
        description: "Pip's family farm is overrun with rats. Clear out five of them!",
        type: "kill",
        target: "rat",
        targetAmount: 5,
        reward: { experience: 40, gold: 15, items: [{ id: "herb", quantity: 2 }] },
        locationId: "village"
      },
      {
        id: "spider_nest",
        title: "Spider Nest",
        description: "Giant spiders have woven webs across the forest trails. Cut them down.",
        type: "kill",
        target: "spider",
        targetAmount: 6,
        reward: { experience: 350, gold: 90, items: [{ id: "health_potion", quantity: 2 }] },
        locationId: "forest"
      },
      {
        id: "wraith_hunt",
        title: "Restless Spirits",
        description: "Vael says the wraiths of the ruins cannot rest. Lay six of them to peace.",
        type: "kill",
        target: "wraith",
        targetAmount: 6,
        reward: { experience: 600, gold: 150, items: [{ id: "magic_scroll", quantity: 1 }] },
        locationId: "ruins"
      },
      {
        id: "bone_king_slayer",
        title: "Slay the Bone King",
        description: "A crowned skeleton rules the north end of the ruins. End his reign.",
        type: "kill",
        target: "bone_king",
        targetAmount: 1,
        reward: { experience: 1500, gold: 500, items: [{ id: "steel_shield", quantity: 1 }] },
        locationId: "ruins"
      }
    ];
    
    quests.forEach(quest => this.quests.set(quest.id, quest));
    
    // Initialize achievements
    const achievements: Achievement[] = [
      {
        id: "first_blood",
        title: "First Blood",
        description: "Defeat your first enemy",
        icon: "⚔️",
        category: "combat"
      },
      {
        id: "level_5",
        title: "Getting Stronger",
        description: "Reach level 5",
        icon: "⭐",
        category: "progression"
      },
      {
        id: "level_10",
        title: "Warrior",
        description: "Reach level 10",
        icon: "🏆",
        category: "progression"
      },
      {
        id: "first_quest",
        title: "Quest Begun",
        description: "Complete your first quest",
        icon: "📜",
        category: "quests"
      },
      {
        id: "quest_master",
        title: "Quest Master",
        description: "Complete 5 quests",
        icon: "👑",
        category: "quests"
      },
      {
        id: "goblin_slayer",
        title: "Goblin Slayer",
        description: "Defeat 10 goblins",
        icon: "🗡️",
        category: "combat"
      },
      {
        id: "gold_hoarder",
        title: "Gold Hoarder",
        description: "Accumulate 500 gold",
        icon: "💰",
        category: "progression"
      },
      {
        id: "explorer",
        title: "Explorer",
        description: "Reach the Ancient Ruins",
        icon: "🗺️",
        category: "exploration"
      },
      {
        id: "forest_pioneer",
        title: "Forest Pioneer",
        description: "Step into the Dark Forest",
        icon: "🌲",
        category: "exploration"
      },
      {
        id: "treasure_hunter",
        title: "Treasure Hunter",
        description: "Open your first hidden chest",
        icon: "🧰",
        category: "exploration"
      },
      {
        id: "chest_collector",
        title: "Chest Collector",
        description: "Open every hidden chest",
        icon: "💎",
        category: "exploration"
      },
      {
        id: "crafter",
        title: "Apprentice Brewer",
        description: "Craft your first item",
        icon: "⚗️",
        category: "progression"
      },
      {
        id: "shopper",
        title: "Window Shopper",
        description: "Buy or sell something at a shop",
        icon: "🛒",
        category: "progression"
      },
      {
        id: "boss_slayer",
        title: "Kingslayer",
        description: "Defeat the Bone King",
        icon: "👑",
        category: "combat"
      }
    ];
    
    achievements.forEach(achievement => this.achievements.set(achievement.id, achievement));
  }

  // Character operations
  async getCharacter(id: string): Promise<Character | undefined> {
    return this.characters.get(id);
  }

  async createCharacter(insertCharacter: InsertCharacter, userId: string | null = null): Promise<Character> {
    const id = randomUUID();
    const character: Character = buildNewCharacter(id, insertCharacter);
    this.characters.set(id, character);
    if (userId) this.owners.set(id, userId);
    return character;
  }

  async updateCharacter(id: string, updates: Partial<Character>): Promise<Character> {
    const character = this.characters.get(id);
    if (!character) throw new Error("Character not found");
    
    const updated = { ...character, ...updates, id };
    this.characters.set(id, updated);
    return updated;
  }

  async deleteCharacter(id: string): Promise<void> {
    this.characters.delete(id);
    this.owners.delete(id);
    this.explorationCooldowns.delete(id);
    for (const [qid, q] of Array.from(this.characterQuests.entries())) if (q.characterId === id) this.characterQuests.delete(qid);
    for (const [sid, c] of Array.from(this.combatSessions.entries())) if (c.characterId === id) this.combatSessions.delete(sid);
    for (const [aid, a] of Array.from(this.characterAchievements.entries())) if (a.characterId === id) this.characterAchievements.delete(aid);
    for (const k of Array.from(this.openedChests)) if (k.startsWith(`${id}:`)) this.openedChests.delete(k);
  }

  async getCharacterOwner(id: string): Promise<string | null> {
    return this.owners.get(id) ?? null;
  }

  async listCharactersByUser(userId: string): Promise<Character[]> {
    return Array.from(this.characters.values()).filter(c => this.owners.get(c.id) === userId);
  }

  // Location operations
  async getLocation(id: string): Promise<Location | undefined> {
    return this.locations.get(id);
  }

  async getAllLocations(): Promise<Location[]> {
    return Array.from(this.locations.values());
  }

  async createLocation(location: InsertLocation): Promise<Location> {
    const fullLocation: Location = {
      ...location,
      levelRecommendation: location.levelRecommendation || 1,
      accessible: location.accessible !== false
    };
    this.locations.set(location.id, fullLocation);
    return fullLocation;
  }

  // Quest operations
  async getQuest(id: string): Promise<Quest | undefined> {
    return this.quests.get(id);
  }

  async getAllQuests(): Promise<Quest[]> {
    return Array.from(this.quests.values());
  }

  async getQuestsByLocation(locationId: string): Promise<Quest[]> {
    return Array.from(this.quests.values()).filter(quest => quest.locationId === locationId);
  }

  // Character quest operations
  async getCharacterQuests(characterId: string): Promise<CharacterQuest[]> {
    return Array.from(this.characterQuests.values()).filter(
      quest => quest.characterId === characterId
    );
  }

  async createCharacterQuest(characterQuest: InsertCharacterQuest): Promise<CharacterQuest> {
    const id = randomUUID();
    const quest: CharacterQuest = { 
      ...characterQuest, 
      id,
      progress: characterQuest.progress || 0,
      completed: characterQuest.completed || false,
      active: characterQuest.active !== false
    };
    this.characterQuests.set(id, quest);
    return quest;
  }

  async updateCharacterQuest(id: string, updates: Partial<CharacterQuest>): Promise<CharacterQuest> {
    const quest = this.characterQuests.get(id);
    if (!quest) throw new Error("Character quest not found");
    
    const updated = { ...quest, ...updates };
    this.characterQuests.set(id, updated);
    return updated;
  }

  async deleteCharacterQuest(id: string): Promise<void> {
    this.characterQuests.delete(id);
  }

  // Enemy operations
  async getEnemy(id: string): Promise<Enemy | undefined> {
    return this.enemies.get(id);
  }

  async getEnemiesByLocation(locationId: string): Promise<Enemy[]> {
    return Array.from(this.enemies.values()).filter(enemy => enemy.locationId === locationId);
  }

  async getAllEnemies(): Promise<Enemy[]> {
    return Array.from(this.enemies.values());
  }

  async getExploreCooldown(characterId: string): Promise<number> {
    return this.explorationCooldowns.get(characterId) || 0;
  }

  async setExploreCooldown(characterId: string, until: number): Promise<void> {
    this.explorationCooldowns.set(characterId, until);
  }

  // Combat operations
  async getCombatSession(characterId: string): Promise<CombatSession | undefined> {
    return Array.from(this.combatSessions.values()).find(
      session => session.characterId === characterId && session.active
    );
  }

  async createCombatSession(session: InsertCombatSession): Promise<CombatSession> {
    const id = randomUUID();
    const combat: CombatSession = { 
      ...session, 
      id,
      turn: session.turn || 'player',
      active: session.active !== false,
  nextEnemyAttackAt: (Date.now() + 2500),
      lastEnemyAttackAt: 0,
      lastEnemyAttackDamage: 0
    };
    this.combatSessions.set(id, combat);
    return combat;
  }

  async updateCombatSession(id: string, updates: Partial<CombatSession>): Promise<CombatSession> {
    const session = this.combatSessions.get(id);
    if (!session) throw new Error("Combat session not found");
    
    const updated = { ...session, ...updates };
    this.combatSessions.set(id, updated);
    return updated;
  }

  async claimEnemyAttack(id: string, expectedNextAttackAt: number, updates: Partial<CombatSession>): Promise<CombatSession | null> {
    // No awaits between check and write, so this is atomic on the single JS thread.
    const session = this.combatSessions.get(id);
    if (!session || !session.active || session.nextEnemyAttackAt !== expectedNextAttackAt) return null;
    const updated = { ...session, ...updates };
    this.combatSessions.set(id, updated);
    return updated;
  }

  async deleteCombatSession(id: string): Promise<void> {
    this.combatSessions.delete(id);
  }

  // Item operations
  async getItem(id: string): Promise<Item | undefined> {
    return this.items.get(id);
  }

  async getAllItems(): Promise<Item[]> {
    return Array.from(this.items.values());
  }

  getShopItemsForLocation(locationId: string): Item[] {
    const ids = this.shopInventories.get(locationId) || [];
    return ids.map(id => this.items.get(id)).filter(Boolean) as Item[];
  }
  
  // Achievement operations
  async getAchievement(id: string): Promise<Achievement | undefined> {
    return this.achievements.get(id);
  }
  
  async getAllAchievements(): Promise<Achievement[]> {
    return Array.from(this.achievements.values());
  }
  
  async getCharacterAchievements(characterId: string): Promise<CharacterAchievement[]> {
    return Array.from(this.characterAchievements.values()).filter(
      ca => ca.characterId === characterId
    );
  }
  
  async unlockAchievement(insertAchievement: InsertCharacterAchievement): Promise<CharacterAchievement | null> {
    // Check if already unlocked
    const existing = Array.from(this.characterAchievements.values()).find(
      ca => ca.characterId === insertAchievement.characterId && 
            ca.achievementId === insertAchievement.achievementId
    );
    
    if (existing) {
      return null; // Already unlocked
    }
    
    const id = randomUUID();
    const characterAchievement: CharacterAchievement = {
      ...insertAchievement,
      id
    };
    
    this.characterAchievements.set(id, characterAchievement);
    return characterAchievement;
  }

  async getOpenedChests(characterId: string): Promise<string[]> {
    const prefix = `${characterId}:`;
    return Array.from(this.openedChests).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length));
  }

  async openChest(characterId: string, chestId: string): Promise<boolean> {
    const key = `${characterId}:${chestId}`;
    if (this.openedChests.has(key)) return false;
    this.openedChests.add(key);
    return true;
  }
}

