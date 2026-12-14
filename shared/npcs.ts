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
    id: 'elder_maren', name: 'Elder Maren', title: 'Village Elder', x: 17, y: 26, region: 'village',
    look: { body: '#6a4fc4', trim: '#43307f', hair: '#e8e8e8' },
    lines: [
      'Welcome, traveller. The village has stood for two hundred years.',
      'Lately goblins and wolves creep out of the Dark Forest. We need a brave soul.',
    ],
    quests: ['goblin_problem', 'wolf_menace'],
  },
  {
    id: 'pip', name: 'Pip', title: 'Farm Kid', x: 9, y: 36, region: 'village',
    look: { body: '#d9a441', trim: '#a47a22', hair: '#8b4a1c' },
    lines: [
      'Psst! Rats got into our crops again!',
      'They are tiny, but there are SO many. Could you help?',
    ],
    quests: ['rat_catcher'],
  },
  {
    id: 'trainer_gorn', name: 'Trainer Gorn', title: 'Arms Master', x: 17, y: 8, region: 'training_grounds',
    look: { body: '#b53a3a', trim: '#7e2222', hair: '#3b2a1a' },
    lines: [
      'Hit the dummies until your arms ache. That is how heroes are made.',
      'Come back stronger and I will test you properly.',
    ],
    quests: ['training_basics', 'combat_mastery'],
  },
  {
    id: 'ranger_elowen', name: 'Ranger Elowen', title: 'Forest Ranger', x: 32, y: 26, region: 'forest',
    look: { body: '#3c9a57', trim: '#256b3a', hair: '#c9863a' },
    lines: [
      'Quiet now. The forest is watching.',
      'Goblins in the trees, spiders in the dark. I cannot hold them back alone.',
    ],
    quests: ['forest_patrol', 'spider_nest'],
  },
  {
    id: 'hermit_vael', name: 'Vael the Hermit', title: 'Ruins Scholar', x: 54, y: 25, region: 'ruins',
    look: { body: '#555a66', trim: '#33363e', hair: '#bdbdbd' },
    lines: [
      'You walk where kings once walked. Mind the bones.',
      'Something old stirs at the top of the ruins. A crowned skeleton, it is said.',
    ],
    quests: ['bandit_threat', 'wraith_hunt', 'bone_king_slayer'],
  },
];

export const npcById = (id: string): Npc | undefined => NPCS.find(n => n.id === id);
