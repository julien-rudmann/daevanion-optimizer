import { expect, it } from 'vitest';
import { presetGold, presetWeights } from './priorities.ts';

const PVE_GOLD = [
  'Combat Speed',
  'Cooldown Reduction',
  'Damage Tolerance',
  'Damage Boost',
  'Critical Damage Boost',
  'Critical Damage Tolerance',
  'Multi-Hit Resist',
  'Multi-Hit Chance',
];

it('support favours HP, MP and armour, and takes Combat Speed then Damage Boost first', () => {
  const w = presetWeights('support', ['Attack', 'Max HP', 'Max MP', 'Defense Bonus']);
  expect(w['Max HP']).toBe(100);
  expect(w['Max MP']).toBe(100);
  expect(w['Defense Bonus']).toBeGreaterThan(w.Attack);
  expect(presetGold('support', PVE_GOLD).slice(0, 2)).toEqual(['Combat Speed', 'Damage Boost']);
});

it('presets keep every gold stat, and balanced keeps the board order', () => {
  for (const p of ['damage', 'tank', 'support'] as const) expect([...presetGold(p, PVE_GOLD)].sort()).toEqual([...PVE_GOLD].sort());
  expect(presetGold('balanced', PVE_GOLD)).toEqual(PVE_GOLD);
  expect(presetGold('tank', ['PvP Damage Boost', 'PvP Damage Tolerance'])).toEqual(['PvP Damage Tolerance', 'PvP Damage Boost']);
});
