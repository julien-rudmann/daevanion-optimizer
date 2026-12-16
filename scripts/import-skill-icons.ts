// Downloads the icon of every skill on our boards into public/skill-icons/<class>/, from
// talentbuilds.com's Daevanion planner (the same art as the game, as small WebP files).
//
//   node scripts/import-skill-icons.ts
//
// Skill names come from data/<class>/*.csv, so run it after scripts/import-boards.ts adds skills.
// Icons already downloaded are kept. Brawler's came from the official site instead (its icons
// field, converted to 256px WebP), as TalentBuilds hadn't uploaded them yet.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseCsv } from '../src/data/csv.ts';
import { skillIconPath } from '../src/model/skills.ts';

const SKILLS_SOURCE = 'https://talentbuilds.com/aion2/daevanionplanner/skills.json';
const ICON_SOURCE = 'https://talentbuilds.com/aion2/images/skills/';
const ROOT = join(import.meta.dirname, '..');
const DATA_DIR = join(ROOT, 'data');
// TalentBuilds uses the class's internal name where the global client shows another.
const SOURCE_CLASS: Record<string, string> = { spiritmaster: 'Elementalist' };
// Skills the global client names differently from TalentBuilds.
const SOURCE_SKILL: Record<string, string> = { 'Vicious Strike': 'Ferocious Strike' };

const skillList: Record<string, { name: string; image?: string }[]> = JSON.parse(
  (await (await fetch(SKILLS_SOURCE)).text()).replace(/^\uFEFF/, ''),
);
// A few skills are filed under the wrong class there (Gladiator's "Attack Preparation" sits
// under Chanter), so fall back to any class with that skill name.
const anyClass = new Map(Object.values(skillList).flatMap((list) => list.map((s) => [s.name, s.image] as const)));

const downloads: { url: string; file: string }[] = [];
for (const entry of readdirSync(DATA_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const cls = entry.name;
  const sourceClass = SOURCE_CLASS[cls] ?? cls.charAt(0).toUpperCase() + cls.slice(1);
  const images = new Map((skillList[sourceClass] ?? []).map((s) => [s.name, s.image]));

  // Skill cells are an R:/L: grade prefix and a name without a value.
  const skills = new Set<string>();
  for (const file of readdirSync(join(DATA_DIR, cls))) {
    if (!file.endsWith('.csv')) continue; // data/i18n holds translations, not boards
    for (const row of parseCsv(readFileSync(join(DATA_DIR, cls, file), 'utf8'))) {
      for (const text of row) {
        const m = /^[RL]:(.*[^\d%])$/.exec(text);
        if (m) skills.add(m[1].trim());
      }
    }
  }
  for (const skill of skills) {
    const name = SOURCE_SKILL[skill] ?? skill;
    const image = images.get(name) ?? anyClass.get(name);
    if (!image) {
      console.warn(`! No icon for ${cls} skill "${skill}"`);
      continue;
    }
    const file = join(ROOT, 'public', skillIconPath(cls, skill));
    if (!existsSync(file)) downloads.push({ url: ICON_SOURCE + image, file });
  }
}

let missing = 0;
// A few at a time, to go easy on their server.
for (let i = 0; i < downloads.length; i += 4) {
  await Promise.all(
    downloads.slice(i, i + 4).map(async ({ url, file }) => {
      const res = await fetch(url);
      // Some icons they list aren't uploaded (a few of Brawler's, at first); the app then shows
      // the plain node, and a later run picks the icon up.
      if (res.status === 404) {
        console.warn(`! Icon missing on their server: ${url}`);
        missing++;
        return;
      }
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    }),
  );
}
console.log(`Downloaded ${downloads.length - missing} skill icons${missing ? `, ${missing} missing` : ''}.`);
