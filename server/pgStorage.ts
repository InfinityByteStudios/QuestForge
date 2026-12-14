import { randomUUID } from "crypto";
import type {
  Character,
  InsertCharacter,
  CharacterQuest,
  InsertCharacterQuest,
  CombatSession,
  InsertCombatSession,
  CharacterAchievement,
  InsertCharacterAchievement,
} from "../shared/schema";
import { MemStorage, buildNewCharacter } from "./storage";
import { ensureSchema, query } from "./db";

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

function rowToCharacter(r: Record<string, any>): Character {
  return {
    id: r.id,
    name: r.name,
    class: r.class,
    level: r.level,
    experience: r.experience,
    health: r.health,
    maxHealth: r.max_health,
    strength: r.strength,
    magic: r.magic,
    agility: r.agility,
    defense: r.defense,
    gold: r.gold,
    unspentPoints: r.unspent_points,
    currentLocationId: r.current_location_id,
    equipment: r.equipment ?? {},
    inventory: r.inventory ?? [],
  };
}

function rowToCombat(r: Record<string, any>): CombatSession {
  return {
    id: r.id,
    characterId: r.character_id,
    enemyId: r.enemy_id,
    enemyHealth: r.enemy_health,
    turn: r.turn,
    active: r.active,
    nextEnemyAttackAt: num(r.next_enemy_attack_at),
    lastEnemyAttackAt: num(r.last_enemy_attack_at),
    lastEnemyAttackDamage: r.last_enemy_attack_damage,
  };
}

function rowToCharacterQuest(r: Record<string, any>): CharacterQuest {
  return {
    id: r.id,
    characterId: r.character_id,
    questId: r.quest_id,
    progress: r.progress,
    completed: r.completed,
    active: r.active,
  };
}

/** Maps Character field names to their column names (only fields that may be updated). */
const CHARACTER_COLUMNS: Record<string, string> = {
  name: "name",
  class: "class",
  level: "level",
  experience: "experience",
  health: "health",
  maxHealth: "max_health",
  strength: "strength",
  magic: "magic",
  agility: "agility",
  defense: "defense",
  gold: "gold",
  unspentPoints: "unspent_points",
  currentLocationId: "current_location_id",
  equipment: "equipment",
  inventory: "inventory",
};

const COMBAT_COLUMNS: Record<string, string> = {
  enemyHealth: "enemy_health",
  turn: "turn",
  active: "active",
  nextEnemyAttackAt: "next_enemy_attack_at",
  lastEnemyAttackAt: "last_enemy_attack_at",
  lastEnemyAttackDamage: "last_enemy_attack_damage",
};

/** Builds "col = $n, ..." plus params from an updates object, JSON-encoding jsonb columns. */
function buildSet(
  updates: Record<string, unknown>,
  columns: Record<string, string>,
  startAt = 2,
): { set: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(updates)) {
    const col = columns[key];
    if (!col || value === undefined) continue;
    const isJson = col === "equipment" || col === "inventory";
    params.push(isJson ? JSON.stringify(value) : value);
    parts.push(`${col} = $${startAt + params.length - 1}${isJson ? "::jsonb" : ""}`);
  }
  return { set: parts.join(", "), params };
}

/**
 * Neon-backed storage. Static game content (locations, items, enemies, quests,
 * achievements) is inherited from MemStorage because it is defined in code and
 * identical on every instance; everything a player owns lives in Postgres so it
 * survives cold starts and is shared by all function instances.
 */
export class PgStorage extends MemStorage {
  private ready() {
    return ensureSchema();
  }

  // Characters
  async getCharacter(id: string): Promise<Character | undefined> {
    await this.ready();
    const rows = await query("SELECT * FROM characters WHERE id = $1", [id]);
    return rows[0] ? rowToCharacter(rows[0]) : undefined;
  }

  async createCharacter(input: InsertCharacter, userId: string | null = null): Promise<Character> {
    await this.ready();
    const c = buildNewCharacter(randomUUID(), input);
    await query(
      `INSERT INTO characters (id, user_id, name, class, level, experience, health, max_health,
        strength, magic, agility, defense, gold, unspent_points, current_location_id, equipment, inventory)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb)`,
      [c.id, userId, c.name, c.class, c.level, c.experience, c.health, c.maxHealth, c.strength, c.magic,
        c.agility, c.defense, c.gold, c.unspentPoints, c.currentLocationId,
        JSON.stringify(c.equipment), JSON.stringify(c.inventory)],
    );
    return c;
  }

  async updateCharacter(id: string, updates: Partial<Character>): Promise<Character> {
    await this.ready();
    const { set, params } = buildSet(updates as Record<string, unknown>, CHARACTER_COLUMNS);
    const sql = `UPDATE characters SET ${set ? set + ", " : ""}updated_at = now() WHERE id = $1 RETURNING *`;
    const rows = await query(sql, [id, ...params]);
    if (!rows[0]) throw new Error("Character not found");
    return rowToCharacter(rows[0]);
  }

  async deleteCharacter(id: string): Promise<void> {
    await this.ready();
    await query("DELETE FROM characters WHERE id = $1", [id]); // children cascade
  }

  async getCharacterOwner(id: string): Promise<string | null> {
    await this.ready();
    const rows = await query("SELECT user_id FROM characters WHERE id = $1", [id]);
    return rows[0]?.user_id ?? null;
  }

  async listCharactersByUser(userId: string): Promise<Character[]> {
    await this.ready();
    const rows = await query("SELECT * FROM characters WHERE user_id = $1 ORDER BY updated_at DESC", [userId]);
    return rows.map(rowToCharacter);
  }

  async getExploreCooldown(characterId: string): Promise<number> {
    await this.ready();
    const rows = await query("SELECT explore_cooldown_until FROM characters WHERE id = $1", [characterId]);
    return rows[0] ? num(rows[0].explore_cooldown_until) : 0;
  }

  async setExploreCooldown(characterId: string, until: number): Promise<void> {
    await this.ready();
    await query("UPDATE characters SET explore_cooldown_until = $2 WHERE id = $1", [characterId, until]);
  }

  // Character quests
  async getCharacterQuests(characterId: string): Promise<CharacterQuest[]> {
    await this.ready();
    const rows = await query("SELECT * FROM character_quests WHERE character_id = $1", [characterId]);
    return rows.map(rowToCharacterQuest);
  }

  async createCharacterQuest(cq: InsertCharacterQuest): Promise<CharacterQuest> {
    await this.ready();
    const quest: CharacterQuest = {
      id: randomUUID(),
      characterId: cq.characterId,
      questId: cq.questId,
      progress: cq.progress || 0,
      completed: cq.completed || false,
      active: cq.active !== false,
    };
    await query(
      "INSERT INTO character_quests (id, character_id, quest_id, progress, completed, active) VALUES ($1,$2,$3,$4,$5,$6)",
      [quest.id, quest.characterId, quest.questId, quest.progress, quest.completed, quest.active],
    );
    return quest;
  }

  async updateCharacterQuest(id: string, updates: Partial<CharacterQuest>): Promise<CharacterQuest> {
    await this.ready();
    const { set, params } = buildSet(updates as Record<string, unknown>, { progress: "progress", completed: "completed", active: "active" });
    if (!set) {
      const rows = await query("SELECT * FROM character_quests WHERE id = $1", [id]);
      if (!rows[0]) throw new Error("Character quest not found");
      return rowToCharacterQuest(rows[0]);
    }
    const rows = await query(`UPDATE character_quests SET ${set} WHERE id = $1 RETURNING *`, [id, ...params]);
    if (!rows[0]) throw new Error("Character quest not found");
    return rowToCharacterQuest(rows[0]);
  }

  async deleteCharacterQuest(id: string): Promise<void> {
    await this.ready();
    await query("DELETE FROM character_quests WHERE id = $1", [id]);
  }

  // Combat
  async getCombatSession(characterId: string): Promise<CombatSession | undefined> {
    await this.ready();
    const rows = await query("SELECT * FROM combat_sessions WHERE character_id = $1 AND active LIMIT 1", [characterId]);
    return rows[0] ? rowToCombat(rows[0]) : undefined;
  }

  async createCombatSession(session: InsertCombatSession): Promise<CombatSession> {
    await this.ready();
    // One active fight per character: replace any stale session.
    await query("DELETE FROM combat_sessions WHERE character_id = $1", [session.characterId]);
    const combat: CombatSession = {
      id: randomUUID(),
      characterId: session.characterId,
      enemyId: session.enemyId,
      enemyHealth: session.enemyHealth,
      turn: session.turn || "player",
      active: session.active !== false,
      nextEnemyAttackAt: Date.now() + 2500,
      lastEnemyAttackAt: 0,
      lastEnemyAttackDamage: 0,
    };
    await query(
      `INSERT INTO combat_sessions (id, character_id, enemy_id, enemy_health, turn, active,
        next_enemy_attack_at, last_enemy_attack_at, last_enemy_attack_damage)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [combat.id, combat.characterId, combat.enemyId, combat.enemyHealth, combat.turn, combat.active,
        combat.nextEnemyAttackAt, combat.lastEnemyAttackAt, combat.lastEnemyAttackDamage],
    );
    return combat;
  }

  async updateCombatSession(id: string, updates: Partial<CombatSession>): Promise<CombatSession> {
    await this.ready();
    const { set, params } = buildSet(updates as Record<string, unknown>, COMBAT_COLUMNS);
    if (!set) {
      const rows = await query("SELECT * FROM combat_sessions WHERE id = $1", [id]);
      if (!rows[0]) throw new Error("Combat session not found");
      return rowToCombat(rows[0]);
    }
    const rows = await query(`UPDATE combat_sessions SET ${set} WHERE id = $1 RETURNING *`, [id, ...params]);
    if (!rows[0]) throw new Error("Combat session not found");
    return rowToCombat(rows[0]);
  }

  async claimEnemyAttack(id: string, expectedNextAttackAt: number, updates: Partial<CombatSession>): Promise<CombatSession | null> {
    await this.ready();
    // The WHERE clause on next_enemy_attack_at makes the claim atomic: only one
    // concurrent request can move it forward.
    const { set, params } = buildSet(updates as Record<string, unknown>, COMBAT_COLUMNS, 3);
    const rows = await query(
      `UPDATE combat_sessions SET ${set} WHERE id = $1 AND active AND next_enemy_attack_at = $2 RETURNING *`,
      [id, expectedNextAttackAt, ...params],
    );
    return rows[0] ? rowToCombat(rows[0]) : null;
  }

  async deleteCombatSession(id: string): Promise<void> {
    await this.ready();
    await query("DELETE FROM combat_sessions WHERE id = $1", [id]);
  }

  // Achievements
  async getCharacterAchievements(characterId: string): Promise<CharacterAchievement[]> {
    await this.ready();
    const rows = await query("SELECT * FROM character_achievements WHERE character_id = $1", [characterId]);
    return rows.map((r) => ({
      id: r.id,
      characterId: r.character_id,
      achievementId: r.achievement_id,
      unlockedAt: num(r.unlocked_at),
    }));
  }

  async unlockAchievement(input: InsertCharacterAchievement): Promise<CharacterAchievement | null> {
    await this.ready();
    const id = randomUUID();
    const rows = await query(
      `INSERT INTO character_achievements (id, character_id, achievement_id, unlocked_at)
       VALUES ($1,$2,$3,$4) ON CONFLICT (character_id, achievement_id) DO NOTHING RETURNING id`,
      [id, input.characterId, input.achievementId, input.unlockedAt],
    );
    return rows[0] ? { id, ...input } : null;
  }

  // Hidden chests
  async getOpenedChests(characterId: string): Promise<string[]> {
    await this.ready();
    const rows = await query("SELECT chest_id FROM character_chests WHERE character_id = $1", [characterId]);
    return rows.map((r) => r.chest_id as string);
  }

  async openChest(characterId: string, chestId: string): Promise<boolean> {
    await this.ready();
    const rows = await query(
      `INSERT INTO character_chests (character_id, chest_id) VALUES ($1,$2)
       ON CONFLICT (character_id, chest_id) DO NOTHING RETURNING chest_id`,
      [characterId, chestId],
    );
    return rows.length > 0;
  }
}
