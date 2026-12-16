import { expect, it } from 'vitest';
import { parseBoard } from '../data/csv.ts';
import { BoardGraph } from './board.ts';
import { selectionFromOfficial } from './official-board.ts';

const META = { id: 't', name: 'Test', mode: 'pve', unlockLevel: 1, pool: 'p' } as const;
// A 3x3 board sits at official rows/columns 7-9, its start at 8,8.
const graph = new BoardGraph(parseBoard('HP 1,HP 1,\n,S,HP 1\n,,\n', META).board);

it('maps open official nodes onto our board', () => {
  const nodes = [
    { row: 7, col: 7, open: true },
    { row: 7, col: 8, open: true },
    { row: 8, col: 8, open: false }, // the start, never "open" on the site
    { row: 8, col: 9, open: false },
  ];
  expect(selectionFromOfficial(graph, nodes)).toEqual(new Set(['1,1', '0,0', '1,0']));
});

it('gives up when the layouts differ', () => {
  expect(selectionFromOfficial(graph, [{ row: 9, col: 9, open: true }])).toBeUndefined();
});
