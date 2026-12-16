// Player settings remembered in the browser between visits. Storage can be missing, blocked
// (some private windows) or hold old data, so every read falls back to defaults.
import { parsePriorities, type Priorities } from './model/priorities.ts';

const BUDGETS_KEY = 'daevanion-optimizer:budgets';
const PRIORITIES_KEY = 'daevanion-optimizer:priorities';
const LOOKUP_KEY = 'daevanion-optimizer:lookup';
const BUILDS_KEY = 'daevanion-optimizer:builds';
const CHARACTER_BUDGETS_KEY = 'daevanion-optimizer:character-budgets';

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not saved this time; the page still works.
  }
}

/** Points the player owns per pool. A pool with no entry has no limit. */
export type Budgets = Map<string, number>;

/** Keeps only whole, non-negative numbers, so a bad or old stored value can't break the page. */
export function parseBudgets(raw: unknown): Budgets {
  const budgets: Budgets = new Map();
  if (raw && typeof raw === 'object') {
    for (const [pool, v] of Object.entries(raw)) {
      if (Number.isInteger(v) && (v as number) >= 0) budgets.set(pool, v as number);
    }
  }
  return budgets;
}

export const loadBudgets = (): Budgets => parseBudgets(readJson(BUDGETS_KEY));
export const saveBudgets = (budgets: Budgets): void => writeJson(BUDGETS_KEY, Object.fromEntries(budgets));

/** Where the player last looked up a character. */
export interface Lookup {
  region: string;
  serverId?: number;
}

export function loadLookup(): Lookup {
  const raw = readJson(LOOKUP_KEY) as Partial<Lookup> | null;
  return {
    region: typeof raw?.region === 'string' ? raw.region : 'eu',
    serverId: Number.isInteger(raw?.serverId) ? raw!.serverId : undefined,
  };
}
export const saveLookup = (lookup: Lookup): void => writeJson(LOOKUP_KEY, lookup);

export const loadPriorities = (): Priorities => parsePriorities(readJson(PRIORITIES_KEY));
export const savePriorities = (p: Priorities): void => writeJson(PRIORITIES_KEY, p);

/** A build saved in this browser, reloadable by its short id (#b=<id>). */
export interface SavedBuild {
  id: string;
  /** e.g. "Cleric · Eirulan". */
  label: string;
  classId: string;
  /** The build's link hash: class, picked nodes and any loaded character's in-game boards. */
  hash: string;
  /** Points owned per pool when it was saved. */
  budgets: Record<string, number>;
  /** ISO date. */
  savedAt: string;
}

/** Most recent first; older builds beyond this are dropped. */
export const MAX_SAVED_BUILDS = 50;

export function parseBuilds(raw: unknown): SavedBuild[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (b): b is SavedBuild =>
      !!b &&
      typeof b === 'object' &&
      ['id', 'label', 'classId', 'hash', 'savedAt'].every((k) => typeof b[k] === 'string') &&
      parseBudgets(b.budgets).size === Object.keys(b.budgets ?? {}).length,
  );
}

export const loadBuilds = (): SavedBuild[] => parseBuilds(readJson(BUILDS_KEY));
export const saveBuilds = (builds: SavedBuild[]): void => writeJson(BUILDS_KEY, builds.slice(0, MAX_SAVED_BUILDS));

/** A short id not used by any of these builds, e.g. "k7qm2x". */
export function newBuildId(taken: Iterable<string>): string {
  const used = new Set(taken);
  for (;;) {
    const id = Array.from({ length: 6 }, () => '23456789abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 31)]).join('');
    if (!used.has(id)) return id;
  }
}

/**
 * Points owned per pool for each character loaded from the official site, keyed "<class>:<name>".
 * The site only shows points spent, so what the player typed is kept for the next load.
 */
export type CharacterBudgets = Record<string, Record<string, number>>;

export function loadCharacterBudgets(): CharacterBudgets {
  const out: CharacterBudgets = {};
  const raw = readJson(CHARACTER_BUDGETS_KEY);
  if (raw && typeof raw === 'object') {
    for (const [key, pools] of Object.entries(raw)) out[key] = Object.fromEntries(parseBudgets(pools));
  }
  return out;
}
export const saveCharacterBudgets = (b: CharacterBudgets): void => writeJson(CHARACTER_BUDGETS_KEY, b);
