// Townsfolk who give quests and flavour. Positions are tile coordinates.
// Types only (no runtime imports) so world.ts can use this without a cycle.
import type { RegionId } from './world';

export interface Npc {
  id: string;
  name: string;
  title: string;
  x: number;
  y: number;
  region: RegionId;
  /** Colours for the pixel sprite */
  look: { body: string; trim: string; hair: string; skin?: string };
  /** What they say first. Shown one line at a time. */
  lines: string[];
  /** Quest ids this NPC hands out (from the server's quest list). */
  quests: string[];
}

export const NPCS: Npc[] = [
  {
    id: 'elder_maren', name: 'Elder Maren', title: 'Village Elder', x: 27, y: 30, region: 'village',
    look: { body: '#6a4fc4', trim: '#43307f', hair: '#e8e8e8' },
    lines: [
      'Welcome, traveller. The village has stood for two hundred years.',
      'Lately goblins and wolves creep out of the Dark Forest. We need a brave soul.',
    ],
    quests: ['goblin_problem', 'wolf_menace'],
  },
  {
    id: 'pip', name: 'Pip', title: 'Farm Kid', x: 23, y: 71, region: 'village',
    look: { body: '#d9a441', trim: '#a47a22', hair: '#8b4a1c' },
    lines: [
      'Psst! Rats got into our crops again!',
      'They are tiny, but there are SO many. Could you help?',
    ],
    quests: ['rat_catcher'],
  },
  {
    id: 'trainer_gorn', name: 'Trainer Gorn', title: 'Arms Master', x: 24, y: 7, region: 'training_grounds',
    look: { body: '#b53a3a', trim: '#7e2222', hair: '#3b2a1a' },
    lines: [
      'Hit the dummies until your arms ache. That is how heroes are made.',
      'Come back stronger and I will test you properly.',
    ],
    quests: ['training_basics', 'combat_mastery'],
  },
  {
    id: 'ranger_elowen', name: 'Ranger Elowen', title: 'Forest Ranger', x: 50, y: 49, region: 'forest',
    look: { body: '#3c9a57', trim: '#256b3a', hair: '#c9863a' },
    lines: [
      'Quiet now. The forest is watching.',
      'Goblins in the trees, spiders in the dark. I cannot hold them back alone.',
    ],
    quests: ['forest_patrol', 'spider_nest'],
  },
  {
    id: 'hermit_vael', name: 'Vael the Hermit', title: 'Ruins Scholar', x: 96, y: 41, region: 'ruins',
    look: { body: '#555a66', trim: '#33363e', hair: '#bdbdbd' },
    lines: [
      'You walk where kings once walked. Mind the bones.',
      'Something old stirs at the top of the ruins. A crowned skeleton, it is said.',
    ],
    quests: ['bandit_threat', 'wraith_hunt', 'bone_king_slayer'],
  },

  // --- Townsfolk with no quests, just a bit of life in the world
  {
    id: 'innkeeper_bess', name: 'Bess', title: 'Innkeeper', x: 9, y: 51, region: 'village',
    look: { body: '#c26a3d', trim: '#8a4524', hair: '#5a2d14' },
    lines: [
      'Welcome to the Gilded Boar! Rest your bones in the shop. The beds are only a little lumpy.',
      'The elder pays well for anyone willing to chase goblins out of the forest.',
    ],
    quests: [],
  },
  {
    id: 'smith_dorn', name: 'Dorn', title: 'Blacksmith', x: 12, y: 58, region: 'village',
    look: { body: '#4a4f5c', trim: '#2b2f39', hair: '#2a1b10' },
    lines: [
      'Steel does not forgive laziness. Neither do I.',
      'Bring me good ore and I will make you a blade the Bone King himself would respect.',
    ],
    quests: [],
  },
  {
    id: 'merchant_tilda', name: 'Tilda', title: 'Market Trader', x: 21, y: 47, region: 'village',
    look: { body: '#2f8f8a', trim: '#1f5f5c', hair: '#b0481e' },
    lines: [
      'Fresh herbs! Sharp knives! A genuine lucky rabbit foot, only slightly used!',
      'I hear the chests scattered around the realm hold more gold than the shop does.',
    ],
    quests: [],
  },
  {
    id: 'gravekeeper_osk', name: 'Osk', title: 'Gravekeeper', x: 8, y: 38, region: 'village',
    look: { body: '#3a3a45', trim: '#22222a', hair: '#9a9a9a' },
    lines: [
      'Quiet folk, the ones I look after. Mind your step.',
      'Odd things stir in the Ancient Ruins at night. The dead there do not rest easy.',
    ],
    quests: [],
  },
  {
    id: 'fisher_bram', name: 'Old Bram', title: 'Fisher', x: 13, y: 71, region: 'village',
    look: { body: '#4f78b5', trim: '#34527f', hair: '#e5e0d5' },
    lines: [
      'Forty years on this dock and I have caught exactly one boot.',
      'The big one in the mill pond is still out there. I can feel it.',
    ],
    quests: [],
  },
  {
    id: 'guard_halric', name: 'Halric', title: 'Gate Guard', x: 43, y: 55, region: 'village',
    look: { body: '#8d8f99', trim: '#5c5e68', hair: '#3a2a1a' },
    lines: [
      'The Dark Forest lies beyond this gate. I would not enter below level five.',
      'Further east are the Ancient Ruins. Level fifteen, they say, and even that is optimistic.',
    ],
    quests: [],
  },
  {
    id: 'archer_lyra', name: 'Lyra', title: 'Range Instructor', x: 30, y: 16, region: 'training_grounds',
    look: { body: '#4d9a4d', trim: '#2f6a2f', hair: '#e0b040' },
    lines: [
      'Steady breath. Eyes on the target. Let it go.',
      'Gorn teaches you to hit things up close. I teach you to hit them before they arrive.',
    ],
    quests: [],
  },
  {
    id: 'hunter_garrick', name: 'Garrick', title: 'Hunter', x: 55, y: 66, region: 'forest',
    look: { body: '#6b5a2e', trim: '#463a1a', hair: '#7a4a20' },
    lines: [
      'Spiders have taken the south end of the woods. Webs thick as rope.',
      'If you find the chest down there, leave me a share, eh?',
    ],
    quests: [],
  },
  {
    id: 'druid_sera', name: 'Sera', title: 'Grove Keeper', x: 78, y: 22, region: 'forest',
    look: { body: '#4aa38a', trim: '#2e6f5d', hair: '#7bd88f' },
    lines: [
      'This ring of mushrooms is older than the village. Do not step in it after dark.',
      'The forest remembers everything. It remembers you, too.',
    ],
    quests: [],
  },
  {
    id: 'scout_kell', name: 'Kell', title: 'Camp Scout', x: 99, y: 34, region: 'ruins',
    look: { body: '#7a5a8f', trim: '#523c63', hair: '#1f1f2a' },
    lines: [
      'The great hall is north, past the courtyard. The Bone King does not like visitors.',
      'South is the crypt. I counted forty graves before I decided to stop counting.',
    ],
    quests: [],
  },
];

export const npcById = (id: string): Npc | undefined => NPCS.find(n => n.id === id);
