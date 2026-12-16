// What the player wants from their boards: a weight per stat (the radar), the order to take
// gold nodes in, and a goal level per skill.
import type { Board, BoardMeta, BoardNode } from './types.ts';

export type Mode = BoardMeta['mode'];

export interface ModePriorities {
  /** 0-100 per radar stat; stats without an entry count as DEFAULT_WEIGHT. */
  weights: Record<string, number>;
  /** Gold stats, most wanted first. */
  goldOrder: string[];
}

/** Where a skill's levels come from besides the Daevanion boards, as read from a loaded character. */
export interface SkillSource {
  /** Levels the character has trained. */
  base: number;
  /** Levels from equipped gear other than Arcana. */
  gear: number;
  /** Levels from equipped Arcana cards. */
  arcana: number;
}

/** A skill's level without the Daevanion boards. */
export const levelOutsideBoards = (s: SkillSource | undefined): number => (s ? s.base + s.gear + s.arcana : 0);

export interface Priorities {
  pve: ModePriorities;
  pvp: ModePriorities;
  /** Boards counting for PvE and PvP alike (Marchutan). */
  both: ModePriorities;
  /**
   * Per class id, then per skill name: the total level wanted. Optimize takes the skill's
   * Daevanion nodes until base, gear, Arcana and Daevanion levels add up to it, before anything else.
   */
  skillGoal: Record<string, Record<string, number>>;
  /** Per class id, then per skill name: base, gear and Arcana levels of the last loaded character. */
  skillSources: Record<string, Record<string, SkillSource>>;
}

export const MODES: Mode[] = ['pve', 'pvp', 'both'];

/** Squares in a skill's level bar; more show when a goal or level goes beyond. */
export const LEVEL_SQUARES = 25;

export const DEFAULT_WEIGHT = 50;

/** Gold (unique) nodes are always wanted, so they're ranked rather than weighted. */
export const isGold = (n: BoardNode): boolean => n.kind === 'stat' && n.grade === 'unique';

// Radar order: offence clockwise down the right side, defence back up the left,
// so mirrored stats (Critical Hit / Critical Hit Resist...) face each other.
const AXIS_ORDER: Record<Mode, string[]> = {
  pve: [
    'Attack',
    'PvE Attack',
    'Boss Attack',
    'Critical Hit',
    'PvE Accuracy',
    'Boss Damage Boost',
    'Max MP',
    'Max HP',
    'Boss Damage Tolerance',
    'PvE Evasion',
    'Critical Hit Resist',
    'Boss Defense',
    'PvE Defense',
    'Defense Bonus',
  ],
  pvp: [
    'PvP Attack',
    'PvP Critical Hit',
    'PvP Accuracy',
    'Status Effect Chance',
    'Max MP',
    'Max HP',
    'Status Effect Resist',
    'PvP Evasion',
    'PvP Critical Hit Resist',
    'PvP Defense',
  ],
  both: [
    'Attack',
    'Accuracy',
    'Critical Hit',
    'Endurance Penetration',
    'Restoration Penetration',
    'Max HP Increase',
    'Max HP',
    'Restoration',
    'Endurance',
    'Critical Hit Resist',
    'Block',
    'Defense Bonus',
  ],
};

/** The stats a radar shows for these boards: every non-gold stat, in radar order. */
export function radarAxes(boards: Board[], mode: Mode): string[] {
  const names = new Set<string>();
  for (const b of boards) for (const n of b.nodes) if (n.kind === 'stat' && !isGold(n)) for (const s of n.stats) names.add(s.name);
  const rank = (s: string): number => {
    const i = AXIS_ORDER[mode].indexOf(s);
    return i < 0 ? Infinity : i;
  };
  return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** Gold stat names on these boards, in board order. Gold nodes grant a single stat. */
export function goldStats(boards: Board[]): string[] {
  const names = new Set<string>();
  for (const b of boards) for (const n of b.nodes) if (isGold(n) && n.kind === 'stat') names.add(n.stats[0].name);
  return [...names];
}

/** The player's gold order limited to what exists, with any new gold stats appended. */
export function orderGold(order: string[], available: string[]): string[] {
  const kept = order.filter((s) => available.includes(s));
  return [...kept, ...available.filter((s) => !kept.includes(s))];
}

export const weightOf = (p: ModePriorities, stat: string): number => p.weights[stat] ?? DEFAULT_WEIGHT;

export type Preset = 'balanced' | 'damage' | 'tank' | 'support';

export const PRESETS: Preset[] = ['balanced', 'damage', 'tank', 'support'];

/** Radar weights per preset; stats not listed (and every stat for Balanced) get DEFAULT_WEIGHT. */
const PRESET_WEIGHTS: Record<Preset, Record<string, number>> = {
  balanced: {},
  damage: {
    Attack: 100,
    'Critical Hit': 90,
    'Max MP': 20,
    'Max HP': 30,
    'Critical Hit Resist': 20,
    'Defense Bonus': 20,
    'PvE Attack': 100,
    'Boss Attack': 90,
    'PvE Accuracy': 80,
    'Boss Damage Boost': 90,
    'PvE Defense': 20,
    'PvE Evasion': 20,
    'Boss Defense': 20,
    'Boss Damage Tolerance': 20,
    'PvP Attack': 100,
    'PvP Critical Hit': 90,
    'PvP Accuracy': 80,
    'Status Effect Chance': 70,
    'Status Effect Resist': 20,
    'PvP Evasion': 20,
    'PvP Critical Hit Resist': 20,
    'PvP Defense': 30,
    'Accuracy': 80,
    'Endurance Penetration': 70,
    'Restoration Penetration': 70,
    'Max HP Increase': 30,
    'Restoration': 20,
    'Endurance': 20,
    'Block': 20,
  },
  tank: {
    Attack: 30,
    'Critical Hit': 20,
    'Max MP': 30,
    'Max HP': 100,
    'Critical Hit Resist': 80,
    'Defense Bonus': 100,
    'PvE Attack': 30,
    'Boss Attack': 20,
    'PvE Accuracy': 20,
    'Boss Damage Boost': 20,
    'PvE Defense': 100,
    'PvE Evasion': 80,
    'Boss Defense': 90,
    'Boss Damage Tolerance': 90,
    'PvP Attack': 30,
    'PvP Critical Hit': 20,
    'PvP Accuracy': 20,
    'Status Effect Chance': 30,
    'Status Effect Resist': 80,
    'PvP Evasion': 80,
    'PvP Critical Hit Resist': 90,
    'PvP Defense': 100,
    'Accuracy': 20,
    'Endurance Penetration': 20,
    'Restoration Penetration': 20,
    'Max HP Increase': 100,
    'Restoration': 70,
    'Endurance': 80,
    'Block': 90,
  },
  // Healers and buffers: a deep HP/MP pool and armour to stay up, some damage on the side.
  support: {
    Attack: 30,
    'Critical Hit': 20,
    'Max MP': 100,
    'Max HP': 100,
    'Critical Hit Resist': 50,
    'Defense Bonus': 80,
    'PvE Attack': 30,
    'Boss Attack': 20,
    'PvE Accuracy': 30,
    'Boss Damage Boost': 20,
    'PvE Defense': 80,
    'PvE Evasion': 50,
    'Boss Defense': 60,
    'Boss Damage Tolerance': 60,
    'PvP Attack': 30,
    'PvP Critical Hit': 20,
    'PvP Accuracy': 30,
    'Status Effect Chance': 50,
    'Status Effect Resist': 60,
    'PvP Evasion': 50,
    'PvP Critical Hit Resist': 50,
    'PvP Defense': 80,
    'Accuracy': 30,
    'Endurance Penetration': 30,
    'Restoration Penetration': 30,
    'Max HP Increase': 90,
    'Restoration': 80,
    'Endurance': 60,
    'Block': 50,
  },
};

/**
 * Gold stats each preset wants first. Gold stats not listed follow in board order, so
 * Balanced keeps the boards' own order.
 */
const PRESET_GOLD: Record<Preset, string[]> = {
  balanced: [],
  damage: [
    'Damage Boost',
    'PvE Damage Boost',
    'Critical Damage Boost',
    'Combat Speed',
    'Multi-Hit Chance',
    'Cooldown Reduction',
    'PvP Damage Boost',
    'Weapon Damage Boost',
  ],
  tank: ['Damage Tolerance', 'PvE Damage Tolerance', 'Critical Damage Tolerance', 'Multi-Hit Resist', 'Cooldown Reduction', 'PvP Damage Tolerance', 'Weapon Damage Tolerance'],
  // Combat Speed is the closest thing to cast speed on the boards.
  support: ['Combat Speed', 'Damage Boost', 'Cooldown Reduction', 'Damage Tolerance', 'PvE Damage Boost', 'PvP Damage Boost', 'Weapon Damage Boost'],
};

export function presetWeights(preset: Preset, axes: string[]): Record<string, number> {
  return Object.fromEntries(axes.map((a) => [a, PRESET_WEIGHTS[preset][a] ?? DEFAULT_WEIGHT]));
}

/** A preset's gold order for the gold stats available. */
export const presetGold = (preset: Preset, available: string[]): string[] => orderGold(PRESET_GOLD[preset], available);

const emptyMode = (): ModePriorities => ({ weights: {}, goldOrder: [] });

export const defaultPriorities = (): Priorities => ({
  pve: emptyMode(),
  pvp: emptyMode(),
  both: emptyMode(),
  skillGoal: {},
  skillSources: {},
});

const isWeight = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100;
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const entries = (raw: unknown): [string, unknown][] => (raw && typeof raw === 'object' ? Object.entries(raw) : []);

/** Per class, per skill: keeps the values `parse` accepts. */
function parsePerClass<T>(raw: unknown, parse: (v: unknown) => T | undefined): Record<string, Record<string, T>> {
  const out: Record<string, Record<string, T>> = {};
  for (const [cls, skills] of entries(raw)) {
    out[cls] = {};
    for (const [skill, v] of entries(skills)) {
      const value = parse(v);
      if (value !== undefined) out[cls][skill] = value;
    }
  }
  return out;
}

function parseMode(raw: unknown): ModePriorities {
  const mode = emptyMode();
  if (!raw || typeof raw !== 'object') return mode;
  const r = raw as Record<string, unknown>;
  if (r.weights && typeof r.weights === 'object') {
    for (const [k, v] of Object.entries(r.weights)) if (isWeight(v)) mode.weights[k] = v;
  }
  if (isStringArray(r.goldOrder)) mode.goldOrder = r.goldOrder;
  return mode;
}

/** Rebuilds priorities from stored JSON, dropping anything malformed. */
export function parsePriorities(raw: unknown): Priorities {
  const p = defaultPriorities();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Record<string, unknown>;
  p.pve = parseMode(r.pve);
  p.pvp = parseMode(r.pvp);
  p.both = parseMode(r.both);
  p.skillGoal = parsePerClass(r.skillGoal, (v) => (isWhole(v) && v > 0 ? v : undefined));
  p.skillSources = parsePerClass(r.skillSources, (v) => {
    // Arcana came in later; sources saved before then have none.
    const { base, gear, arcana = 0 } = (v ?? {}) as Record<string, unknown>;
    return isWhole(base) && isWhole(gear) && isWhole(arcana) ? { base, gear, arcana } : undefined;
  });
  return p;
}
