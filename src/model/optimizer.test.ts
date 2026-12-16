import { describe, expect, it } from 'vitest';
import { parseBoard } from '../data/csv.ts';
import { BoardGraph } from './board.ts';
import { optimize } from './optimizer.ts';
import type { ModePriorities } from './priorities.ts';

const META = { id: 't', name: 'Test', mode: 'pve', unlockLevel: 1, pool: 'p' } as const;

function setup(csv: string) {
  const { board, errors } = parseBoard(csv, META);
  expect(errors).toEqual([]);
  const graph = new BoardGraph(board);
  return { graph, selected: new Set([graph.startId]) };
}

const prio = (p: Partial<ModePriorities> = {}): ModePriorities => ({ weights: {}, goldOrder: [], ...p });
/** `goals`: Daevanion levels wanted per skill. */
const run = (csv: string, budget: number, p: Partial<ModePriorities> = {}, goals: Record<string, number> = {}) => {
  const board = setup(csv);
  const res = optimize({ boards: [board], budget, priorities: prio(p), skillGoal: new Map(Object.entries(goals)) });
  return { ...res, ids: [...res.selected[0]].sort() };
};

// Two gold corners, each 7 points away: 3 common nodes then the 4-point gold node.
//   A1 gold Combat Speed  <- A2 <- A3 <- B3 <- S -> D3 -> E3 -> E2 -> E1 gold Damage Boost
const GOLD_BOARD = `
U:Combat Speed 2.5%,Attack 5,,Max HP 100,U:Damage Boost 2.5%
Attack 5,,,,Max HP 100
Attack 5,Attack 5,S,Max HP 100,Max HP 100
,,,,
,,,,
`.trim();

describe('optimize', () => {
  it('takes every node when there is no limit', () => {
    const res = run(GOLD_BOARD, Infinity);
    expect(res.ids).toHaveLength(11);
    expect(res.spent).toBe(16);
    expect(res.blocked).toBeUndefined();
  });

  it('reaches gold nodes in the player order, even when another is as cheap', () => {
    const res = run(GOLD_BOARD, 7, { goldOrder: ['Damage Boost', 'Combat Speed'] });
    expect(res.ids).toEqual(['2,2', '3,2', '4,0', '4,1', '4,2']);
    expect(res.blocked).toEqual({ target: 'Combat Speed', missing: 7 });
  });

  it('spends leftover points heading to the next gold node', () => {
    const res = run(GOLD_BOARD, 9, { goldOrder: ['Combat Speed', 'Damage Boost'] });
    expect(res.ids).toEqual(['0,0', '0,1', '0,2', '1,2', '2,2', '3,2', '4,2']);
    expect(res.spent).toBe(9);
    expect(res.blocked).toEqual({ target: 'Damage Boost', missing: 5 });
  });

  it('follows the radar weights with spare points', () => {
    const board = 'Attack 5,Attack 5,Max HP 100\n,S,Max HP 100\n,,\n';
    expect(run(board, 2, { weights: { Attack: 100, 'Max HP': 0 } }).ids).toEqual(['0,0', '1,0', '1,1']);
    expect(run(board, 2, { weights: { Attack: 0, 'Max HP': 100 } }).ids).toEqual(['1,1', '2,0', '2,1']);
  });

  it('goes through an unwanted node when it opens a wanted one', () => {
    // MP is mildly wanted and right there; HP is unwanted but leads to Attack.
    const board = ',,Attack 5\nMax MP 50,S,Max HP 100\n,,\n';
    const res = run(board, 2, { weights: { Attack: 100, 'Max HP': 0, 'Max MP': 10 } });
    expect(res.ids).toEqual(['1,1', '2,0', '2,1']);
  });

  it('takes skills with a goal before anything the radar wants', () => {
    const board = ',,\nAttack 5,S,L:Snipe\n,,\n';
    expect(run(board, 3, { weights: { Attack: 100 } }, { Snipe: 1 }).ids).toEqual(['1,1', '2,1']);
  });

  it('takes as many nodes of a skill as its goal needs', () => {
    const board = ',,\nR:Snipe,S,R:Snipe\n,,\n';
    expect(run(board, 4, {}, { Snipe: 2 }).ids).toEqual(['0,1', '1,1', '2,1']);
    expect(run(board, 4, {}, { Snipe: 5 }).ids).toEqual(['0,1', '1,1', '2,1']);
  });

  it('stops taking a skill once its goal is reached and spends the rest on the radar', () => {
    const res = run(',Attack 5,\nR:Snipe,S,R:Snipe\n,,\n', 3, { weights: { Attack: 100 } }, { Snipe: 1 });
    expect(res.ids.filter((id) => id === '0,1' || id === '2,1')).toHaveLength(1);
    expect(res.ids).toContain('1,0');
  });

  it('takes skills without a goal only on the way', () => {
    const board = ',,\nR:Gale Arrow,S,R:Snipe\n,,\n';
    expect(run(board, 2, {}, { Snipe: 1 }).ids).toEqual(['1,1', '2,1']);
    expect(run(board, 2, {}, { 'Gale Arrow': 1 }).ids).toEqual(['0,1', '1,1']);
  });

  it('reaches skill goals before gold nodes, then reports the gold stat it is saving for', () => {
    const res = run(',U:Combat Speed 2.5%,\nR:Snipe,S,\n,,\n', 4, {}, { Snipe: 1 });
    expect(res.ids).toEqual(['0,1', '1,1']);
    expect(res.blocked).toEqual({ target: 'Combat Speed', missing: 2 });
  });

  it('reports the skill it is saving for when a goal is out of reach', () => {
    const res = run(',,\nAttack 5,S,L:Snipe\n,,\n', 2, { weights: { Attack: 100 } }, { Snipe: 1 });
    expect(res.ids).toEqual(['1,1']);
    expect(res.blocked).toEqual({ target: 'Snipe', missing: 1 });
  });

  it('keeps nodes already selected and only spends what is left', () => {
    const board = setup('Attack 5,Attack 5,Max HP 100\n,S,Max HP 100\n,,\n');
    board.selected.add('2,1');
    const res = optimize({ boards: [board], budget: 2, priorities: prio({ weights: { Attack: 100 } }), skillGoal: new Map() });
    expect([...res.selected[0]].sort()).toEqual(['1,0', '1,1', '2,1']);
    expect(res.spent).toBe(2);
  });

  it('shares one budget across the boards of a pool', () => {
    const a = setup(',,\nAttack 5,S,\n,,\n');
    const b = setup(',,\nMax HP 100,S,\n,,\n');
    const res = optimize({
      boards: [a, b],
      budget: 1,
      priorities: prio({ weights: { Attack: 10, 'Max HP': 90 } }),
      skillGoal: new Map(),
    });
    expect(res.selected.map((s) => s.size)).toEqual([1, 2]);
  });
});
