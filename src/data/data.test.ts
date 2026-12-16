// Checks the real CSVs in data/. Runs as part of `npm run build`, so a bad file fails the deploy.
import { expect, it } from 'vitest';
import { DATA } from './index.ts';

it('all board files in data/ are valid', () => {
  expect(DATA.errors).toEqual([]);
  expect(DATA.classes.length).toBeGreaterThan(0);
});

it('every class, stat and skill on the boards has a French name', async () => {
  const fr = (await import('../../data/i18n/fr.json')).default as {
    classes: Record<string, string>;
    stats: Record<string, string>;
    skills: Record<string, Record<string, string>>;
  };
  const missing: string[] = [];
  for (const cls of DATA.classes) {
    if (!fr.classes[cls.id]) missing.push(`class ${cls.id}`);
    for (const b of cls.boards)
      for (const n of b.nodes) {
        if (n.kind === 'skill' && !fr.skills[cls.id]?.[n.skill]) missing.push(`${cls.id} skill ${n.skill}`);
        if (n.kind === 'stat') for (const s of n.stats) if (!fr.stats[s.name]) missing.push(`stat ${s.name}`);
      }
  }
  // Re-run `npm run import:boards` to fill them in.
  expect([...new Set(missing)]).toEqual([]);
});
