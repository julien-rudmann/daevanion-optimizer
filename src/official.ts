// Reads public character data from the official AION 2 site (aion2.plaync.com).
//
// NCSOFT has no public API and refuses requests sent from other websites, so the browser calls
// our own /official/... paths and our host forwards them: the Vite dev server locally (see
// vite.config.ts), a rewrite rule on Render (see render.yaml). The endpoints are the ones the
// official character pages use; they're undocumented and may change.

const SITE = '/official/site';
const SEARCH = '/official/search';
const LANG = 'en-US';

export const REGIONS = [
  { id: 'eu', name: 'Europe' },
  { id: 'nae', name: 'North America East' },
  { id: 'naw', name: 'North America West' },
  { id: 'la', name: 'Latin America' },
  { id: 'as', name: 'Asia' },
] as const;

export interface Server {
  serverId: number;
  serverName: string;
}

export interface CharacterHit {
  characterId: string;
  name: string;
  serverId: number;
  serverName: string;
  level: number;
  /** Class as the game shows it, e.g. "Cleric". */
  className: string;
}

/** One board's nodes as the site lays them out: a 15x15 grid, rows and columns from 1. */
export interface OfficialNode {
  row: number;
  col: number;
  open: boolean;
}

export interface OfficialCharacter extends CharacterHit {
  /** Nodes per board name, e.g. "Nezekan". */
  boards: Record<string, OfficialNode[]>;
  /** Current level of each skill the character has, from every source. */
  skillLevels: Record<string, number>;
  /** Levels each skill gets from equipped gear. */
  skillGear: Record<string, number>;
  /** Skill levels from the equipped Arcana cards (slots Arcana1-5), kept apart from other gear. */
  skillArcana: Record<string, number>;
}

// The site now and then answers 404 or a server error to a request that works a moment later,
// so those are retried a few times.
async function get<T>(url: string, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      throw new Error("Couldn't reach the official AION 2 site.");
    }
    if (res.ok) return res.json() as Promise<T>;
    const transient = res.status === 404 || res.status >= 500;
    if (!transient || attempt === tries) throw new Error(`The official AION 2 site answered ${res.status}.`);
    await new Promise((r) => setTimeout(r, 400 * attempt));
  }
}

export async function fetchServers(region: string): Promise<Server[]> {
  const { serverList } = await get<{ serverList: Server[] }>(
    `${SITE}/${LANG.toLowerCase()}/api/gameinfo/servers?lang=${LANG}&region=${region}`,
  );
  return serverList.sort((a, b) => a.serverName.localeCompare(b.serverName));
}

// Characters carry a pcId (one per class, gender and race); this maps it to the class.
let classNames: Promise<Map<number, string>> | undefined;
function classOf(region: string): Promise<Map<number, string>> {
  classNames ??= get<{ pcDataList: { id: number; classText: string }[] }>(
    `${SITE}/${LANG.toLowerCase()}/api/gameinfo/pcdata?lang=${LANG}&region=${region}`,
  ).then(({ pcDataList }) => new Map(pcDataList.map((p) => [p.id, p.classText])));
  classNames.catch(() => (classNames = undefined)); // retry next time
  return classNames;
}

export async function searchCharacters(region: string, name: string, serverId?: number): Promise<CharacterHit[]> {
  const params = new URLSearchParams({
    keyword: name,
    serverId: serverId ? String(serverId) : '',
    page: '1',
    size: '20',
    region,
    localeInfo: LANG,
  });
  const [{ list }, classes] = await Promise.all([
    get<{ list: { characterId: string; name: string; serverId: number; serverName: string; level: number; pcId: number }[] }>(
      `${SEARCH}/aion2global/search/v2/character?${params}`,
    ),
    classOf(region),
  ]);
  return list.map((c) => ({
    // Search results arrive URL-encoded, with the matched text wrapped in <strong>.
    characterId: decodeURIComponent(c.characterId),
    name: c.name.replace(/<[^>]*>/g, ''),
    serverId: c.serverId,
    serverName: c.serverName,
    level: c.level,
    className: classes.get(c.pcId) ?? 'Unknown class',
  }));
}

export async function fetchCharacter(region: string, hit: CharacterHit): Promise<OfficialCharacter> {
  const q = new URLSearchParams({ region, lang: LANG, serverId: String(hit.serverId), characterId: hit.characterId });
  const [info, equipment] = await Promise.all([
    get<{ daevanion: { boardList: { id: number; name: string }[] } }>(`${SITE}/api/character/info?${q}`),
    get<{
      equipment: { equipmentList: { id: number; enchantLevel: number; slotPos: number; slotPosName: string }[] };
      skill: { skillList: { name: string; skillLevel: number }[] };
    }>(`${SITE}/api/character/equipment?${q}`),
  ]);
  const boards: Record<string, OfficialNode[]> = {};
  await Promise.all(
    info.daevanion.boardList.map(async (b) => {
      const { nodeList } = await get<{ nodeList: { row: number; col: number; open: number; type: string }[] }>(
        `${SITE}/api/character/daevanion/detail?${q}&boardId=${b.id}`,
      );
      boards[b.name] = nodeList.filter((n) => n.type !== 'None').map((n) => ({ row: n.row, col: n.col, open: n.open === 1 }));
    }),
  );
  // Gear skill levels are only in each item's details.
  const skillGear: Record<string, number> = {};
  const skillArcana: Record<string, number> = {};
  await Promise.all(
    equipment.equipment.equipmentList.map(async (item) => {
      const params = new URLSearchParams({
        id: String(item.id),
        enchantLevel: String(item.enchantLevel),
        characterId: hit.characterId,
        serverId: String(hit.serverId),
        slotPos: String(item.slotPos),
        lang: LANG,
        region,
      });
      const { subSkills } = await get<{ subSkills?: { name: string; level: number }[] }>(
        `${SITE}/api/character/equipment/item?${params}`,
      );
      const into = item.slotPosName.startsWith('Arcana') ? skillArcana : skillGear;
      for (const s of subSkills ?? []) into[s.name] = (into[s.name] ?? 0) + s.level;
    }),
  );
  const skillLevels = Object.fromEntries(equipment.skill.skillList.map((s) => [s.name, s.skillLevel]));
  return { ...hit, boards, skillLevels, skillGear, skillArcana };
}
