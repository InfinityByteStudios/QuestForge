import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./store";
import { attachUser, requireUser } from "./auth";
import {
  insertCharacterSchema,
  moveCharacterSchema,
  combatActionSchema,
  useItemSchema,
  equipItemSchema
} from "../shared/schema";
import { applyLevelUps, levelFromExperience } from "../shared/leveling";
import { recipeById } from "../shared/crafting";
import { chestById, CHESTS } from "../shared/chests";
import { isZoneId, regionOfZone } from "../shared/world";

type InvEntry = { id: string; name: string; type: string; quantity: number; icon: string };

/** Adds `quantity` of an item to an inventory (returns a new array). */
function addToInventory(
  inventory: InvEntry[] | undefined,
  item: { id: string; name: string; type: string; icon: string },
  quantity: number,
): InvEntry[] {
  const inv = (inventory || []).map(i => ({ ...i }));
  const existing = inv.find(i => i.id === item.id);
  if (existing) existing.quantity += quantity;
  else inv.push({ id: item.id, name: item.name, type: item.type, quantity, icon: item.icon });
  return inv;
}

const updateCharacterSchema = insertCharacterSchema.partial().strict();

/**
 * Registers every /api route on the given app. Shared by the local Express
 * server and the Netlify Function so both expose exactly the same API.
 */
export function registerApiRoutes(app: Express): void {
  // Identify the player from their Neon Auth token. Game data is tied to an account,
  // so every character route requires sign-in and only the owner may touch a character.
  app.use("/api", attachUser);
  app.use("/api/characters", requireUser);
  app.use("/api/characters/:id", async (req, res, next) => {
    try {
      const owner = await storage.getCharacterOwner(req.params.id);
      if (owner === req.userId) return next();
      // No owner: either the character doesn't exist (let the route answer 404) or it
      // predates accounts and belongs to nobody who can prove it.
      if (owner === null && !(await storage.getCharacter(req.params.id))) return next();
      return res.status(403).json({ message: "This character belongs to another player" });
    } catch (error) {
      next(error);
    }
  });

  // Characters owned by the signed-in player
  app.get("/api/characters", async (req, res) => {
    try {
      const characters = await storage.listCharactersByUser(req.userId!);
      res.json(characters);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.delete("/api/characters/:id", async (req, res) => {
    try {
      await storage.deleteCharacter(req.params.id);
      res.json({ message: "Character deleted" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Character routes
  app.post("/api/characters", async (req, res) => {
    try {
      const parsed = insertCharacterSchema.parse(req.body);
      const characterData = {
        name: parsed.name,
        class: parsed.class,
        level: parsed.level ?? 1,
        experience: parsed.experience ?? 0,
        health: parsed.health ?? 100,
        maxHealth: parsed.maxHealth ?? 100,
        strength: parsed.strength ?? 10,
        magic: parsed.magic ?? 10,
        agility: parsed.agility ?? 10,
        defense: parsed.defense ?? 10,
        gold: parsed.gold ?? 0,
        unspentPoints: parsed.unspentPoints ?? 0,
        currentLocationId: parsed.currentLocationId ?? 'village',
        equipment: parsed.equipment ?? {},
        inventory: parsed.inventory ?? []
      };
      const character = await storage.createCharacter(characterData, req.userId!);
      res.json(character);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  app.get("/api/characters/:id", async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        return res.status(404).json({ message: "Character not found" });
      }
      const derivedLevel = levelFromExperience(character.experience);
      if (derivedLevel !== character.level) {
        const updated = await storage.updateCharacter(character.id, { level: derivedLevel });
        return res.json(updated);
      }
      res.json(character);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/characters/:id", async (req, res) => {
    try {
      const updates = updateCharacterSchema.parse(req.body);
      const character = await storage.updateCharacter(req.params.id, updates);
      res.json(character);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Location routes
  app.get("/api/locations", async (req, res) => {
    try {
      const locations = await storage.getAllLocations();
      res.json(locations);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/locations/:id", async (req, res) => {
    try {
      const location = await storage.getLocation(req.params.id);
      if (!location) {
        return res.status(404).json({ message: "Location not found" });
      }
      res.json(location);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Character movement
  app.post("/api/characters/:id/move", async (req, res) => {
    try {
      const { locationId } = moveCharacterSchema.parse(req.body);
      const [current, location] = await Promise.all([
        storage.getCharacter(req.params.id),
        storage.getLocation(locationId)
      ]);
      if (!current) return res.status(404).json({ message: "Character not found" });
      if (!location || !location.accessible) {
        return res.status(404).json({ message: "Location not found" });
      }
      // Level gates are enforced here too, not just in the client
      if (levelFromExperience(current.experience) < location.levelRecommendation) {
        return res.status(403).json({
          message: `You need level ${location.levelRecommendation} to enter ${location.name}`
        });
      }
      const character = await storage.updateCharacter(req.params.id, {
        currentLocationId: locationId
      });

      res.json(character);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Quest routes
  app.get("/api/quests", async (req, res) => {
    try {
      const quests = await storage.getAllQuests();
      res.json(quests);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/characters/:id/quests", async (req, res) => {
    try {
      const characterQuests = await storage.getCharacterQuests(req.params.id);
      res.json(characterQuests);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/quests", async (req, res) => {
    try {
      const quest = await storage.getQuest(req.body?.questId);
      if (!quest) return res.status(404).json({ message: "Quest not found" });
      const existing = (await storage.getCharacterQuests(req.params.id))
        .find(q => q.questId === quest.id && (q.active || q.completed));
      if (existing) return res.status(409).json({ message: "Quest already accepted" });
      const characterQuest = await storage.createCharacterQuest({
        characterId: req.params.id,
        questId: req.body.questId,
        progress: 0,
        completed: false,
        active: true
      });
      res.json(characterQuest);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  app.delete("/api/characters/:id/quests/:questId", async (req, res) => {
    try {
      const owned = (await storage.getCharacterQuests(req.params.id)).some(q => q.id === req.params.questId);
      if (!owned) return res.status(404).json({ message: "Quest not found" });
      await storage.deleteCharacterQuest(req.params.questId);
      res.json({ message: "Quest abandoned successfully" });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Combat routes
  app.get("/api/characters/:id/combat", async (req, res) => {
    try {
      const combat = await storage.getCombatSession(req.params.id);
      if (!combat) return res.json(null);

      const enemy = await storage.getEnemy(combat.enemyId);
      const character = await storage.getCharacter(req.params.id);
      if (!enemy || !character) return res.json(combat); // leave as-is

      // Skip auto-attacks for training dummy
      const now = Date.now();
      if (enemy.id !== 'training_dummy' && combat.active && combat.nextEnemyAttackAt && now >= combat.nextEnemyAttackAt && combat.enemyHealth > 0) {
        const characterLevelFactor = Math.floor(character.level * 0.2);
        const randComponent = Math.floor(Math.random() * Math.max(4, Math.ceil(enemy.attack * 0.5)));
        const raw = (enemy.attack * 0.5) + randComponent * 0.7 + characterLevelFactor;
        const defenseMitigation = Math.floor(character.defense * 0.5);
        const computed = Math.max(1, Math.floor(raw - defenseMitigation));
        // Schedule next attack between 3.5s - 6s for less drain
        const nextIn = 5000 + Math.floor(Math.random() * 3000);

        // Only one concurrent poll wins this claim, so an attack is never applied twice.
        const claimed = await storage.claimEnemyAttack(combat.id, combat.nextEnemyAttackAt, {
          lastEnemyAttackAt: now,
          lastEnemyAttackDamage: computed,
          nextEnemyAttackAt: now + nextIn
        });
        if (claimed) {
          const fresh = (await storage.getCharacter(character.id)) ?? character;
          const newHealth = Math.max(0, fresh.health - computed);
          await storage.updateCharacter(character.id, { health: newHealth });
          if (newHealth <= 0) {
            await storage.deleteCombatSession(combat.id);
            return res.json({ message: "You have been defeated!", defeated: true });
          }
        }
      }

      const updated = await storage.getCombatSession(req.params.id);
      res.json(updated || null);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/combat/start", async (req, res) => {
    try {
      const { enemyId } = req.body;
      const enemy = await storage.getEnemy(enemyId);
      if (!enemy) {
        return res.status(404).json({ message: "Enemy not found" });
      }
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        return res.status(404).json({ message: "Character not found" });
      }

      // Dynamic scaling for training dummy: base 30 + (level-1)*10, capped modestly
      let startingEnemyHealth = enemy.health;
      if (enemy.id === 'training_dummy') {
        startingEnemyHealth = 30 + (character.level - 1) * 10;
        startingEnemyHealth = Math.min(startingEnemyHealth, 30 + 10 * 20); // soft cap at level 21 scaling
      }

      const combat = await storage.createCombatSession({
        characterId: req.params.id,
        enemyId,
        enemyHealth: startingEnemyHealth,
        active: true,
        turn: 'player'
      });
      res.json(combat);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/combat/action", async (req, res) => {
    try {
      const { action } = combatActionSchema.parse(req.body);
      const combat = await storage.getCombatSession(req.params.id);

      if (!combat) {
        return res.status(404).json({ message: "No active combat session" });
      }

      const character = await storage.getCharacter(req.params.id);
      const enemy = await storage.getEnemy(combat.enemyId);

      if (!character || !enemy) {
        return res.status(404).json({ message: "Character or enemy not found" });
      }

      let damage = 0;
      let message = "";

      // Helper to derive equipment bonuses
      const allItems = await storage.getAllItems();
      const weaponId = (character.equipment as any)?.weapon;
      const armorId = (character.equipment as any)?.armor;
      const weaponItem = allItems.find(i => i.id === weaponId);
      const armorItem = allItems.find(i => i.id === armorId);
      const weaponAttack = weaponItem?.stats?.attack || 0;
      const armorDefense = armorItem?.stats?.defense || 0;

      switch (action) {
        case "attack":
          damage = Math.max(1, character.strength + weaponAttack + Math.floor(Math.random() * 10) - enemy.defense);
          message = `You deal ${damage} damage!`;
          break;
        case "defend":
          damage = 0;
          message = "You raise your shield and brace for impact!";
          break;
        case "magic":
          damage = Math.max(1, character.magic + Math.floor(Math.random() * 15) - enemy.defense);
          message = `Your magic deals ${damage} damage!`;
          break;
        case "flee":
          await storage.deleteCombatSession(combat.id);
          return res.json({ message: "You fled from combat!", fled: true });
      }

      const newEnemyHealth = Math.max(0, combat.enemyHealth - damage);

      if (newEnemyHealth <= 0) {
        // Enemy defeated
        // Deactivate session first to prevent race with auto-attack pollers
        try {
          await storage.updateCombatSession(combat.id, { active: false, enemyHealth: newEnemyHealth });
        } catch { }
        await storage.deleteCombatSession(combat.id);
        // Quest kill progress & completion (kill quests only)
        let extraQuestGold = 0;
        let extraQuestExp = 0;
        const gainedItems: { id: string; quantity: number }[] = [];
        try {
          const allQuests = await storage.getAllQuests();
          const characterQuests = await storage.getCharacterQuests(character.id);
          for (const cq of characterQuests) {
            if (cq.completed) continue;
            const quest = allQuests.find(q => q.id === cq.questId);
            if (!quest || quest.type !== 'kill' || quest.target !== enemy.id) continue;
            const newProgress = Math.min(quest.targetAmount, cq.progress + 1);
            if (newProgress >= quest.targetAmount) {
              await storage.updateCharacterQuest(cq.id, { progress: newProgress, completed: true, active: false });
              extraQuestGold += quest.reward.gold || 0;
              extraQuestExp += quest.reward.experience || 0;
              if (quest.reward.items) gainedItems.push(...quest.reward.items);
            } else {
              await storage.updateCharacterQuest(cq.id, { progress: newProgress });
            }
          }
        } catch (err) {
          console.error('Quest progress update failed:', err);
        }

        // Quest XP counts toward levelling, so total it before deriving the level
        const newExp = character.experience + enemy.experience + extraQuestExp;
        let newGold = character.gold + enemy.gold + extraQuestGold;

        const { level: newLevel, statPointsGained } = applyLevelUps(character.level, newExp);
        const existingUnspent = character.unspentPoints || 0;

        // Level up: +5 max HP and +5 gold per level; full heal through level 5
        const levelsGained = newLevel - character.level;
        let newMaxHealth = character.maxHealth;
        let newHealth = character.health;
        const MAX_HEALTH = 250;
        if (levelsGained > 0) {
          const gainedMax = 5 * levelsGained;
          newMaxHealth = Math.min(MAX_HEALTH, character.maxHealth + gainedMax);
          newHealth = newLevel <= 5
            ? newMaxHealth
            : Math.min(character.health + gainedMax, newMaxHealth);
          newGold += 5 * levelsGained;
        }
        newMaxHealth = Math.min(newMaxHealth, MAX_HEALTH);
        newHealth = Math.min(newHealth, newMaxHealth);

        // Apply quest reward items to inventory using their real item data
        const finalInventory = (character.inventory || []).map(i => ({ ...i }));
        for (const gi of gainedItems) {
          const existingInv = finalInventory.find(i => i.id === gi.id);
          if (existingInv) {
            existingInv.quantity += gi.quantity;
          } else {
            const def = await storage.getItem(gi.id);
            finalInventory.push({
              id: gi.id,
              name: def?.name ?? gi.id,
              type: def?.type ?? 'misc',
              quantity: gi.quantity,
              icon: def?.icon ?? '🎁'
            });
          }
        }

        const updated = await storage.updateCharacter(req.params.id, {
          experience: newExp,
          gold: newGold,
          level: newLevel,
          maxHealth: newMaxHealth,
          health: newHealth,
          ...(statPointsGained > 0 ? { unspentPoints: existingUnspent + statPointsGained } : {}),
          ...(gainedItems.length > 0 ? { inventory: finalInventory } : {})
        });

        const questRewardText = (extraQuestGold || extraQuestExp || gainedItems.length > 0)
          ? ` Quest Rewards: ${extraQuestExp ? `+${extraQuestExp} EXP ` : ''}${extraQuestGold ? `+${extraQuestGold} gold ` : ''}${gainedItems.length ? `+items` : ''}`
          : '';
        return res.json({
          message: `Enemy defeated! +${enemy.experience} EXP, +${enemy.gold} gold${levelsGained > 0 ? `, LEVEL UP! (+${statPointsGained} stat points, +${5 * levelsGained} bonus gold, +${5 * levelsGained} max HP & fully healed)` : ''}${questRewardText}`,
          victory: true,
          character: updated
        });
      }

      // Guarantee: training dummy never deals damage. Return immediately after updating enemy health.
      if (enemy.id === 'training_dummy') {
        await storage.updateCombatSession(combat.id, { enemyHealth: newEnemyHealth });
        return res.json({
          message,
          enemyDamage: 0,
          enemyMessage: `${enemy.name} harmlessly sways.`,
          lastEnemyAttackAt: combat.lastEnemyAttackAt,
          lastEnemyAttackDamage: combat.lastEnemyAttackDamage
        });
      }

      // Enemy turn (skip damage entirely for training dummy)
      let enemyDamage = 0;
      let newCharacterHealth = character.health;

      if (enemy.id !== 'training_dummy') {
        // Revised enemy damage: ensure non-dummy enemies feel threatening.
        // Formula: (enemy.attack * 0.8 + random(0..enemy.attack*0.6) + characterLevelFactor) - defenseFactor
        // Where defenseFactor is a fraction of character defense to avoid full negation.
        const characterLevelFactor = Math.floor(character.level * 0.3); // modest scaling with player level
        const randComponent = Math.floor(Math.random() * Math.max(4, Math.ceil(enemy.attack * 0.6)));
        const raw = (enemy.attack * 0.55) + randComponent * 0.7 + characterLevelFactor;
        const defenseMitigation = Math.floor((character.defense + armorDefense) * 0.5); // include armor bonus
        const computed = Math.max(1, Math.floor(raw - defenseMitigation));
        enemyDamage = computed;
        // Defend reduces damage by 70% (more effective than before)
        const appliedDamage = action === "defend" ? Math.max(1, Math.floor(enemyDamage * 0.3)) : enemyDamage;
        newCharacterHealth = Math.max(0, character.health - appliedDamage);
        await storage.updateCharacter(req.params.id, { health: newCharacterHealth });
      }

      await storage.updateCombatSession(combat.id, { enemyHealth: newEnemyHealth });

      if (newCharacterHealth <= 0) {
        await storage.deleteCombatSession(combat.id);
        return res.json({
          message: "You have been defeated!",
          defeated: true
        });
      }

      res.json({
        message,
        enemyDamage: enemy.id === 'training_dummy' ? 0 : (action === "defend" ? Math.floor(enemyDamage * 0.3) : enemyDamage),
        enemyMessage: enemy.id === 'training_dummy' ? `${enemy.name} harmlessly sways.` : `${enemy.name} attacks for ${action === "defend" ? Math.floor(enemyDamage * 0.3) : enemyDamage} damage!${action === "defend" ? ' (Blocked 70%)' : ''}`,
        lastEnemyAttackAt: combat.lastEnemyAttackAt,
        lastEnemyAttackDamage: combat.lastEnemyAttackDamage
      });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Item routes
  app.get("/api/items", async (req, res) => {
    try {
      const items = await storage.getAllItems();
      res.json(items);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Shop purchase route (simple validation)
  app.post("/api/characters/:id/shop/buy", async (req, res) => {
    try {
      const { itemId } = req.body as { itemId?: string };
      if (!itemId) return res.status(400).json({ message: 'Missing itemId' });
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      const item = await storage.getItem(itemId);
      if (!item) return res.status(404).json({ message: 'Item not found' });
      // Restrict purchasing to items available at current location (if shop inventory defined)
      const locationItems = storage.getShopItemsForLocation(character.currentLocationId);
      if (locationItems.length > 0 && !locationItems.find(i => i.id === item.id)) {
        return res.status(400).json({ message: 'Item not sold here' });
      }
      const cost = item.sellValue || 1;
      if (character.gold < cost) return res.status(400).json({ message: 'Not enough gold' });

      // Add or increment item in inventory
      const inventory = [...(character.inventory || [])];
      const existing = inventory.find(i => i.id === item.id);
      if (existing) {
        existing.quantity += 1;
      } else {
        inventory.push({ id: item.id, name: item.name, type: item.type, quantity: 1, icon: item.icon });
      }
      // Auto-equip logic for upgrades (weapon or armor slot). We only compare attack for weapons, defense for armor.
      let equipment = { ...(character.equipment as any) };
      let upgradeMessage = '';
      if (item.type === 'weapon') {
        const allItems = await storage.getAllItems();
        const currentWeaponId = equipment.weapon;
        const currentWeapon = allItems.find(i => i.id === currentWeaponId);
        const currentAttack = currentWeapon?.stats?.attack || 0;
        const newAttack = item.stats?.attack || 0;
        if (!currentWeaponId || newAttack > currentAttack) {
          equipment.weapon = item.id;
          upgradeMessage = ` (auto-equipped new weapon +${newAttack} ATK)`;
        }
      } else if (item.type === 'armor') {
        const allItems = await storage.getAllItems();
        const currentArmorId = equipment.armor;
        const currentArmor = allItems.find(i => i.id === currentArmorId);
        const currentDefense = currentArmor?.stats?.defense || 0;
        const newDefense = item.stats?.defense || 0;
        if (!currentArmorId || newDefense > currentDefense) {
          equipment.armor = item.id;
          upgradeMessage = ` (auto-equipped new shield +${newDefense} DEF)`;
        }
      }

      const updated = await storage.updateCharacter(character.id, { gold: character.gold - cost, inventory, equipment });
      res.json({ character: updated, purchased: item.id, upgradeMessage });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Shop inventory for location
  app.get('/api/locations/:id/shop', async (req, res) => {
    try {
      const locationId = req.params.id;
      const items = storage.getShopItemsForLocation(locationId);
      res.json(items);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/use-item", async (req, res) => {
    try {
      const { itemId } = useItemSchema.parse(req.body);
      const character = await storage.getCharacter(req.params.id);
      const item = await storage.getItem(itemId);

      if (!character || !item) {
        return res.status(404).json({ message: "Character or item not found" });
      }

      const inventoryItem = character.inventory?.find(invItem => invItem.id === itemId);
      if (!inventoryItem || inventoryItem.quantity <= 0) {
        return res.status(400).json({ message: "Item not in inventory" });
      }

      if (!item.consumable) {
        return res.status(400).json({ message: "Item is not consumable" });
      }

      // Apply item effects
      const updates: Partial<typeof character> = {};
      if (item.stats?.health) {
        updates.health = Math.min(character.maxHealth, character.health + item.stats.health);
      }

      // Remove item from inventory
      const newInventory = (character.inventory || []).map(invItem =>
        invItem.id === itemId
          ? { ...invItem, quantity: invItem.quantity - 1 }
          : invItem
      ).filter(invItem => invItem.quantity > 0);

      updates.inventory = newInventory;

      const updatedCharacter = await storage.updateCharacter(req.params.id, updates);
      res.json({ character: updatedCharacter, message: `Used ${item.name}` });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Manual equip route (drag-drop from client)
  app.post('/api/characters/:id/equip', async (req, res) => {
    try {
      const { itemId, slot } = equipItemSchema.parse(req.body);
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      const item = await storage.getItem(itemId);
      if (!item) return res.status(404).json({ message: 'Item not found' });
      // Validate slot compatibility
      const slotToType: Record<string, string> = {
        weapon: 'weapon',
        armor: 'armor',
        helmet: 'helmet',
        boots: 'boots',
        accessory: 'accessory'
      };
      const expectedType = slotToType[slot];
      if (!expectedType) return res.status(400).json({ message: 'Invalid slot' });
      if (item.type !== expectedType) {
        return res.status(400).json({ message: `Cannot equip ${item.type} into ${slot}` });
      }
      // Ensure item exists in inventory
      const invItem = character.inventory?.find(i => i.id === itemId);
      if (!invItem) return res.status(400).json({ message: 'Item not in inventory' });
      const newEquipment = { ...(character.equipment as any), [slot]: itemId };
      const updated = await storage.updateCharacter(character.id, { equipment: newEquipment });
      return res.json({ character: updated, message: `Equipped ${item.name}` });
    } catch (error: any) {
      res.status(400).json({ message: error?.message || 'Failed to equip item' });
    }
  });

  // Enemy routes
  app.get("/api/enemies", async (req, res) => {
    try {
      res.json(await storage.getAllEnemies());
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/enemies/:id", async (req, res) => {
    try {
      const enemy = await storage.getEnemy(req.params.id);
      if (!enemy) {
        return res.status(404).json({ message: "Enemy not found" });
      }
      res.json(enemy);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/locations/:locationId/enemies", async (req, res) => {
    try {
      const enemies = await storage.getEnemiesByLocation(req.params.locationId);
      res.json(enemies);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Exploration: return a random list (2-7) of enemies available in current location context including training grounds enemy
  app.post('/api/characters/:id/explore', async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      const now = Date.now();
      const nextAllowed = await storage.getExploreCooldown(character.id);
      if (now < nextAllowed) {
        return res.status(429).json({ message: 'Explore on cooldown', retryAt: nextAllowed });
      }
      // Determine base pool: enemies in current location + always include training dummy if exists
      const locationEnemies = await storage.getEnemiesByLocation(character.currentLocationId);
      const allEnemies = await storage.getAllEnemies();
      const dummy = allEnemies.find(e => e.id === 'training_dummy');
      const poolMap: Record<string, (typeof locationEnemies)[number]> = {};
      for (const e of locationEnemies) poolMap[e.id] = e;
      if (dummy) poolMap[dummy.id] = dummy;
      const pool = Object.values(poolMap);
      if (pool.length === 0) return res.json({ enemies: [], cooldownMs: 0 });
      const count = 2 + Math.floor(Math.random() * 6); // 2-7
      const shuffled = pool.sort(() => Math.random() - 0.5);
      const selection = shuffled.slice(0, Math.min(count, shuffled.length));
      // Set cooldown (e.g., 5 seconds)
      const cooldownMs = 5000;
      await storage.setExploreCooldown(character.id, now + cooldownMs);
      res.json({ enemies: selection, cooldownMs, nextAllowed: now + cooldownMs });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Selling: shops buy back at half the listed value. Equipped items must be unequipped first.
  app.post("/api/characters/:id/shop/sell", async (req, res) => {
    try {
      const { itemId, quantity: rawQty } = req.body as { itemId?: string; quantity?: number };
      if (!itemId) return res.status(400).json({ message: 'Missing itemId' });
      const quantity = Math.max(1, Math.min(99, Math.floor(Number(rawQty) || 1)));
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      if (!character.currentLocationId.endsWith('_shop')) {
        return res.status(400).json({ message: 'You need to be at a shop to sell' });
      }
      const item = await storage.getItem(itemId);
      if (!item) return res.status(404).json({ message: 'Item not found' });
      const entry = (character.inventory || []).find(i => i.id === itemId);
      if (!entry || entry.quantity < quantity) return res.status(400).json({ message: 'Not enough of that item' });
      const equippedIds = Object.values(character.equipment || {});
      if (equippedIds.includes(itemId) && entry.quantity - quantity < 1) {
        return res.status(400).json({ message: 'Unequip it before selling' });
      }
      const unit = Math.max(1, Math.floor((item.sellValue || 2) / 2));
      const inventory = (character.inventory || [])
        .map(i => (i.id === itemId ? { ...i, quantity: i.quantity - quantity } : i))
        .filter(i => i.quantity > 0);
      const updated = await storage.updateCharacter(character.id, { gold: character.gold + unit * quantity, inventory });
      res.json({ character: updated, sold: item.name, gold: unit * quantity });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Inn: pay gold to restore full health. Only available in a shop building.
  app.post("/api/characters/:id/inn/rest", async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      if (!character.currentLocationId.endsWith('_shop')) {
        return res.status(400).json({ message: 'You need to be inside a shop to rest' });
      }
      if (character.health >= character.maxHealth) return res.status(400).json({ message: 'You are already fully rested' });
      const cost = 5 + character.level * 3;
      if (character.gold < cost) return res.status(400).json({ message: `Resting costs ${cost} gold` });
      const updated = await storage.updateCharacter(character.id, { gold: character.gold - cost, health: character.maxHealth });
      res.json({ character: updated, cost });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Blacksmith: permanent stat training for gold. Price rises with the stat.
  app.post("/api/characters/:id/forge", async (req, res) => {
    try {
      const stat = String(req.body?.stat || '');
      if (stat !== 'strength' && stat !== 'defense') return res.status(400).json({ message: 'Unknown upgrade' });
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      if (!character.currentLocationId.endsWith('_shop')) {
        return res.status(400).json({ message: 'You need to be inside a shop to use the blacksmith' });
      }
      const current = character[stat];
      const cost = 40 + current * 15;
      if (character.gold < cost) return res.status(400).json({ message: `This upgrade costs ${cost} gold` });
      const updated = await storage.updateCharacter(character.id, { gold: character.gold - cost, [stat]: current + 1 });
      res.json({ character: updated, stat, cost });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Sell every spare (unequipped) weapon and armor piece at once.
  app.post("/api/characters/:id/shop/sell-spare", async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      if (!character.currentLocationId.endsWith('_shop')) {
        return res.status(400).json({ message: 'You need to be inside a shop to sell' });
      }
      const equippedIds = Object.values(character.equipment || {});
      let gold = 0, count = 0;
      const inventory: typeof character.inventory = [];
      for (const entry of character.inventory || []) {
        if (entry.type !== 'weapon' && entry.type !== 'armor') { inventory.push(entry); continue; }
        const keep = equippedIds.includes(entry.id) ? 1 : 0;
        const sellQty = entry.quantity - keep;
        if (sellQty > 0) {
          const item = await storage.getItem(entry.id);
          gold += Math.max(1, Math.floor(((item?.sellValue) || 2) / 2)) * sellQty;
          count += sellQty;
        }
        if (keep > 0) inventory.push({ ...entry, quantity: keep });
      }
      if (count === 0) return res.status(400).json({ message: 'You have no spare gear to sell' });
      const updated = await storage.updateCharacter(character.id, { gold: character.gold + gold, inventory });
      res.json({ character: updated, count, gold });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Crafting
  app.post("/api/characters/:id/craft", async (req, res) => {
    try {
      const recipe = recipeById(String(req.body?.recipeId || ''));
      if (!recipe) return res.status(404).json({ message: 'Unknown recipe' });
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      let inventory: InvEntry[] = (character.inventory || []).map(i => ({ ...i }));
      for (const ing of recipe.ingredients) {
        const have = inventory.find(i => i.id === ing.id);
        if (!have || have.quantity < ing.quantity) {
          return res.status(400).json({ message: `You need ${ing.quantity} x ${ing.id.replace(/_/g, ' ')}` });
        }
        have.quantity -= ing.quantity;
      }
      inventory = inventory.filter(i => i.quantity > 0);
      const result = await storage.getItem(recipe.result.id);
      if (!result) return res.status(500).json({ message: 'Recipe result is missing' });
      inventory = addToInventory(inventory, result, recipe.result.quantity);
      const updated = await storage.updateCharacter(character.id, { inventory });
      res.json({ character: updated, crafted: result.name });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Hidden chests: one reward per chest per character
  app.get("/api/characters/:id/chests", async (req, res) => {
    try {
      res.json({ opened: await storage.getOpenedChests(req.params.id), total: CHESTS.length });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/chests/:chestId/open", async (req, res) => {
    try {
      const chest = chestById(req.params.chestId);
      if (!chest) return res.status(404).json({ message: 'Chest not found' });
      const character = await storage.getCharacter(req.params.id);
      if (!character) return res.status(404).json({ message: 'Character not found' });
      const loc = character.currentLocationId;
      if (!isZoneId(loc) || regionOfZone(loc) !== chest.region) {
        return res.status(400).json({ message: 'That chest is too far away' });
      }
      const fresh = await storage.openChest(character.id, chest.id);
      if (!fresh) return res.status(409).json({ message: 'You already opened this chest' });
      let inventory: InvEntry[] = character.inventory || [];
      const names: string[] = [];
      for (const reward of chest.reward.items || []) {
        const item = await storage.getItem(reward.id);
        if (!item) continue;
        inventory = addToInventory(inventory, item, reward.quantity);
        names.push(`${reward.quantity} x ${item.name}`);
      }
      const updated = await storage.updateCharacter(character.id, { gold: character.gold + chest.reward.gold, inventory });
      const opened = await storage.getOpenedChests(character.id);
      res.json({ character: updated, gold: chest.reward.gold, items: names, openedCount: opened.length, total: CHESTS.length });
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  });

  // Achievement routes
  app.get("/api/achievements", async (req, res) => {
    try {
      const achievements = await storage.getAllAchievements();
      res.json(achievements);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/characters/:id/achievements", async (req, res) => {
    try {
      const characterAchievements = await storage.getCharacterAchievements(req.params.id);
      res.json(characterAchievements);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/characters/:id/achievements/:achievementId", async (req, res) => {
    try {
      const character = await storage.getCharacter(req.params.id);
      if (!character) {
        return res.status(404).json({ message: "Character not found" });
      }

      const achievement = await storage.getAchievement(req.params.achievementId);
      if (!achievement) {
        return res.status(404).json({ message: "Achievement not found" });
      }

      const unlocked = await storage.unlockAchievement({
        characterId: req.params.id,
        achievementId: req.params.achievementId,
        unlockedAt: Date.now()
      });

      if (!unlocked) {
        return res.status(409).json({ message: "Achievement already unlocked" });
      }

      res.json(unlocked);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

}

export async function registerRoutes(app: Express): Promise<Server> {
  registerApiRoutes(app);
  return createServer(app);
}
