// Imports the global servers' Daevanion boards from the official AION 2 site (aion2.plaync.com)
// into data/<class>/<board>.csv.
//
//   node scripts/import-boards.ts
//
// NCSOFT publishes no data API, but every public character page loads that character's boards,
// node by node with each node's effect, from the site's own (undocumented) endpoints. This script
// finds one level-45 character per class through the site's character search and reads their
// boards: the layout and values are the same for every character of a class, only which nodes
// are open differs. Only boards listed in data/boards.csv are imported. Re-run after a patch.
//
// The same boards read in French give the French class, stat and skill names, written to
// data/i18n/fr.json for the French version of the page. The CSVs keep the English names.
// The endpoints can change without notice; the script fails loudly if they do.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = 'https://aion2.plaync.com';
const SEARCH = 'https://api-search.plaync.com/aion2global/search/v2/character';
const REGION = 'eu';
const OTHER_REGIONS = ['nae', 'naw', 'as', 'la'];
const LANG = 'en-US';
const FR = 'fr-FR';
const DATA_DIR = join(import.meta.dirname, '..', 'data');
const SOURCE_CENTRE = 8; // their grids are 15x15 (1-based), smaller boards centred in them
const PAUSE_MS = 400; // between requests, to go easy on their servers

const GRADE_PREFIX: Record<string, string> = { Common: '', Rare: 'R:', Legend: 'L:', Unique: 'U:' };
const GRADE_COST: Record<string, number> = { Common: 1, Rare: 2, Legend: 3, Unique: 4 };

// The site words a few stats differently from the node titles we've always used; keep our names
// so saved priorities and presets keep working. Keys end in "%" for percentage stats.
const STAT_NAMES: Record<string, string> = {
  'Attack Bonus': 'Attack',
  'Accuracy Bonus': 'Accuracy',
  HP: 'Max HP',
  // Marchutan's percentage HP, kept apart from the flat Max HP nodes.
  'HP increase%': 'Max HP Increase',
  MP: 'Max MP',
  'Multi-hit Chance%': 'Multi-Hit Chance',
  'Multi-hit Resist%': 'Multi-Hit Resist',
};

interface Node {
  row: number;
  col: number;
  grade: string;
  type: 'None' | 'Start' | 'Stat' | 'SkillLevel';
  name: string;
  effectList: { desc: string }[];
}

/** French names keyed by the English ones the app uses. */
interface French {
  classes: Record<string, string>;
  stats: Record<string, string>;
  /** Per class id: skill names. */
  skills: Record<string, Record<string, string>>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The site now and then answers 404 to a request that works a moment later, so retry a few times.
async function get<T>(url: string, tries = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    await sleep(PAUSE_MS * attempt);
    const res = await fetch(url);
    if (res.ok) return res.json() as Promise<T>;
    if (attempt === tries) throw new Error(`${url}: HTTP ${res.status}`);
  }
}

/** "Critical Hit +5" / "Combat Speed +1.5%" -> "Critical Hit 5" / "Combat Speed 1.5%". */
function stat(desc: string): string {
  const m = /^(.+?) \+([\d.]+)(%?)$/.exec(desc);
  if (!m) throw new Error(`Unexpected stat effect "${desc}"`);
  const name = STAT_NAMES[m[1] + m[3]] ?? m[1];
  return `${name} ${+m[2]}${m[3]}`;
}

/** "Max HP +100" / "Combat Speed +1.5%" -> "Max HP" / "Combat Speed". */
const statName = (desc: string): string => stat(desc).replace(/ [\d.]+%?$/, '');

/** "Wave Blow +1" -> "Wave Blow". */
const skillOf = (n: Node): string => n.effectList[0].desc.replace(/ \+1$/, '');

/**
 * Pairs a node with the same node read in French. Stats take the French node title, as the game
 * shows it ("ATQ" rather than the effect's "ATQ supplémentaire"); a node with several stats is
 * titled "A, B", split to match its effects. Names seen on single-stat nodes win.
 */
function addFrench(fr: French, classId: string, en: Node, frNode: Node, multi: Map<string, string>): void {
  if (en.type === 'SkillLevel') {
    (fr.skills[classId] ??= {})[skillOf(en)] = skillOf(frNode);
  } else if (en.type === 'Stat') {
    const titles = frNode.name.split(', ');
    en.effectList.forEach((e, i) => {
      const name = titles.length === en.effectList.length ? titles[i] : frNode.effectList[i].desc.replace(/ \+[\d.]+%?$/, '');
      if (en.effectList.length === 1) fr.stats[statName(e.desc)] = name;
      else multi.set(statName(e.desc), name);
    });
  }
}

function cell(n: Node): string {
  if (n.type === 'Start') return 'S';
  const prefix = GRADE_PREFIX[n.grade];
  if (prefix === undefined) throw new Error(`Unknown grade "${n.grade}" on ${n.name}`);
  const effects = n.effectList.map((e) => e.desc);
  if (n.type === 'SkillLevel') {
    const m = /^(.+) \+1$/.exec(effects[0] ?? '');
    if (effects.length !== 1 || !m) throw new Error(`Unexpected skill effect ${JSON.stringify(effects)} on ${n.name}`);
    return prefix + m[1];
  }
  return prefix + effects.map(stat).join(' + ');
}

// Classes, by the ids characters carry (one per class, gender and race).
const { pcDataList } = await get<{ pcDataList: { id: number; classText: string }[] }>(
  `${SITE}/${LANG.toLowerCase()}/api/gameinfo/pcdata?lang=${LANG}&region=${REGION}`,
);
const classOf = new Map(pcDataList.map((p) => [p.id, p.classText]));
const french: French = { classes: {}, stats: {}, skills: {} };
const multiStats = new Map<string, string>();
const { pcDataList: frClasses } = await get<{ pcDataList: { id: number; classText: string }[] }>(
  `${SITE}/${FR.toLowerCase()}/api/gameinfo/pcdata?lang=${FR}&region=${REGION}`,
);
for (const p of frClasses) {
  const en = classOf.get(p.id);
  if (en) french.classes[en.toLowerCase()] = p.classText;
}
const classes = [...new Set(classOf.values())];

// One level-45 character per class, from searches for common letters. Boards are the same in every
// global region, so a class with no level-45 character in Europe is looked for in the others
// (the first level-45 Brawler turned up in North America West).
interface Found {
  characterId: string;
  serverId: number;
  region: string;
}
const reference = new Map<string, Found>();
search: for (const region of [REGION, ...OTHER_REGIONS]) {
  for (const keyword of ['a', 'e', 'i', 'o', 'u', 'n', 'l', 'r', 's', 't', 'k', 'm']) {
    for (let page = 1; page <= 10; page++) {
      const url = `${SEARCH}?keyword=${keyword}&serverId=&page=${page}&size=40&region=${region}&localeInfo=${LANG}`;
      const { list } = await get<{ list: { characterId: string; serverId: number; pcId: number; level: number }[] }>(url);
      for (const c of list) {
        const cls = classOf.get(c.pcId);
        if (cls && c.level >= 45 && !reference.has(cls)) reference.set(cls, { ...c, region });
      }
      if (reference.size === classes.length) break search;
      if (list.length < 40) break;
    }
  }
}
// A class too new to have a level-45 character yet (Brawler, at first) is skipped until it has one.
const missing = classes.filter((c) => !reference.has(c));
if (missing.length === classes.length) throw new Error('No level-45 character found for any class');
if (missing.length) console.warn(`Skipped, no level-45 character found yet: ${missing.join(', ')}`);

const boardList = readFileSync(join(DATA_DIR, 'boards.csv'), 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split(','))
  .map(([id, name]) => ({ id, name }));

const statNames = new Set<string>();
for (const cls of classes.filter((c) => reference.has(c))) {
  const { characterId, serverId, region } = reference.get(cls)!;
  // Search results come URL-encoded already.
  const q = `region=${region}&lang=${LANG}&serverId=${serverId}&characterId=${characterId}`;
  const info = await get<{ daevanion: { boardList: { id: number; name: string }[] } }>(`${SITE}/api/character/info?${q}`);
  const dir = join(DATA_DIR, cls.toLowerCase());
  mkdirSync(dir, { recursive: true });

  for (const meta of boardList) {
    const board = info.daevanion.boardList.find((b) => b.name.toLowerCase() === meta.name.toLowerCase());
    if (!board) throw new Error(`${cls} has no board "${meta.name}"`);
    const { nodeList } = await get<{ nodeList: Node[] }>(`${SITE}/api/character/daevanion/detail?${q}&boardId=${board.id}`);
    const frQ = q.replace(`lang=${LANG}`, `lang=${FR}`);
    const { nodeList: frNodes } = await get<{ nodeList: Node[] }>(`${SITE}/api/character/daevanion/detail?${frQ}&boardId=${board.id}`);
    const frAt = new Map(frNodes.map((n) => [`${n.row},${n.col}`, n]));

    // Crop to the smallest square around the centre that holds every node.
    const used = nodeList.filter((n) => n.type !== 'None');
    const half = Math.max(...used.map((n) => Math.max(Math.abs(n.row - SOURCE_CENTRE), Math.abs(n.col - SOURCE_CENTRE))));
    const size = 2 * half + 1;
    const grid: string[][] = Array.from({ length: size }, () => Array<string>(size).fill(''));
    for (const n of used) {
      if (n.type !== 'Start' && GRADE_COST[n.grade] === undefined) throw new Error(`Unknown grade "${n.grade}"`);
      const text = cell(n);
      grid[n.row - SOURCE_CENTRE + half][n.col - SOURCE_CENTRE + half] = text;
      if (n.type === 'Stat') for (const e of n.effectList) statNames.add(statName(e.desc));
      const frNode = frAt.get(`${n.row},${n.col}`);
      if (!frNode || frNode.type !== n.type) throw new Error(`${cls} ${meta.name}: French node at ${n.row},${n.col} doesn't match`);
      addFrench(french, cls.toLowerCase(), n, frNode, multiStats);
    }
    writeFileSync(join(dir, `${meta.id}.csv`), grid.map((r) => r.join(',')).join('\n') + '\n');
  }
  console.log(`${cls}: ${boardList.length} boards`);
}
console.log(`Stats on the boards: ${[...statNames].sort().join(', ')}`);
for (const [en, name] of multiStats) french.stats[en] ??= name;
mkdirSync(join(DATA_DIR, 'i18n'), { recursive: true });
writeFileSync(join(DATA_DIR, 'i18n', 'fr.json'), JSON.stringify(french, null, 2) + '\n');
console.log(`French names: ${Object.keys(french.stats).length} stats, skills for ${Object.keys(french.skills).length} classes`);
