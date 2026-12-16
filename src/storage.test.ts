import { expect, it } from 'vitest';
import { parsePriorities } from './model/priorities.ts';
import { newBuildId, parseBudgets, parseBuilds } from './storage.ts';

it('reads stored budgets and drops anything invalid', () => {
  expect(parseBudgets({ daevanion: 300, battle: 0 })).toEqual(
    new Map([
      ['daevanion', 300],
      ['battle', 0],
    ]),
  );
  expect(parseBudgets({ daevanion: -1, battle: 2.5, x: '7' })).toEqual(new Map());
  expect(parseBudgets('nonsense')).toEqual(new Map());
  expect(parseBudgets(null)).toEqual(new Map());
});

it('reads stored priorities and drops anything invalid', () => {
  const p = parsePriorities({
    pve: { weights: { Attack: 80, HP: 150, MP: 'x' }, goldOrder: ['Combat Speed'], skillWeight: 20 },
    pvp: 'broken',
    both: { weights: { Block: 70 }, goldOrder: [] },
    skillGoal: { ranger: { Snipe: 15, Gale: 0, Arrow: 'x' } },
    skillSources: { ranger: { Snipe: { base: 10, gear: 2 }, Deadshot: { base: -1, gear: 0 }, Arrow: { base: 9, gear: 0, arcana: 2 } } },
  });
  expect(p.pve).toEqual({ weights: { Attack: 80 }, goldOrder: ['Combat Speed'] });
  expect(p.pvp).toEqual({ weights: {}, goldOrder: [] });
  expect(p.both).toEqual({ weights: { Block: 70 }, goldOrder: [] });
  expect(p.skillGoal).toEqual({ ranger: { Snipe: 15 } });
  expect(p.skillSources).toEqual({ ranger: { Snipe: { base: 10, gear: 2, arcana: 0 }, Arrow: { base: 9, gear: 0, arcana: 2 } } });
  expect(parsePriorities(null).pve).toEqual({ weights: {}, goldOrder: [] });
});

it('reads saved builds and drops malformed ones', () => {
  const ok = { id: 'k7qm2x', label: 'Cleric', classId: 'cleric', hash: '#c=cleric', budgets: { daevanion: 354 }, savedAt: '2026-10-10T08:00:00Z' };
  expect(parseBuilds([ok, { ...ok, id: 3 }, { ...ok, budgets: { daevanion: -1 } }, null])).toEqual([ok]);
  expect(parseBuilds('nope')).toEqual([]);
});

it('makes build ids that are short and unused', () => {
  const id = newBuildId(['aaaaaa']);
  expect(id).toMatch(/^[a-z2-9]{6}$/);
  expect(id).not.toBe('aaaaaa');
});
