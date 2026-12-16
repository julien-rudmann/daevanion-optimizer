import { describe, expect, it } from 'vitest';
import { BoardGraph, nodeId, totals } from './board.ts';
import type { Board, BoardNode } from './types.ts';

// A 3-wide line: A - S - B, with C hanging below B.
//   A S B
//   . . C
const node = (x: number, y: number, cost: number, stat = 'Attack'): BoardNode =>
  cost === 0
    ? { id: nodeId(x, y), x, y, cost, kind: 'start' }
    : { id: nodeId(x, y), x, y, cost, kind: 'stat', grade: 'common', stats: [{ name: stat, value: 2, percent: false }] };
const board: Board = {
  id: 't',
  name: 'Test',
  mode: 'pve',
  size: 3,
  unlockLevel: 1,
  pool: 'p',
  nodes: [node(0, 0, 1), node(1, 0, 0), node(2, 0, 1), node(2, 1, 2, 'HP')],
};
const g = new BoardGraph(board);
const S = '1,0', A = '0,0', B = '2,0', C = '2,1';

describe('BoardGraph', () => {
  it('finds the start node', () => {
    expect(g.startId).toBe(S);
  });

  it('only allows nodes adjacent to the selection', () => {
    const sel = new Set([S]);
    expect(g.canSelect(sel, A)).toBe(true);
    expect(g.canSelect(sel, C)).toBe(false);
    expect(g.canSelect(new Set([S, B]), C)).toBe(true);
  });

  it('drops nodes cut off from the start on deselect', () => {
    expect(g.deselect(new Set([S, A, B, C]), B)).toEqual(new Set([S, A]));
  });

  it('never deselects the start', () => {
    expect(g.deselect(new Set([S, A]), S)).toEqual(new Set([S, A]));
  });

  it('sums costs and stats', () => {
    const sel = [S, A, B, C];
    expect(g.cost(sel)).toBe(4);
    const t = totals(sel.map((id) => g.byId.get(id)!));
    expect(t.stats.get('Attack|')?.value).toBe(4);
    expect(t.stats.get('HP|')?.value).toBe(2);
  });
});
