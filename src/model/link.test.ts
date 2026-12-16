import { describe, expect, it } from 'vitest';
import { parseBoard } from '../data/csv.ts';
import { BoardGraph } from './board.ts';
import { buildHash, decodeSelection, encodeSelection, parseHash } from './link.ts';

const META = { id: 't', name: 'Test', mode: 'pve', unlockLevel: 1, pool: 'p' } as const;
const { board } = parseBoard('HP 1,HP 1,HP 1\nHP 1,S,HP 1\nHP 1,HP 1,HP 1\n', META);
const graph = new BoardGraph(board);

describe('build links', () => {
  it('round-trips a selection', () => {
    const selected = new Set(['1,1', '1,0', '0,0', '2,1']);
    expect(decodeSelection(graph, encodeSelection(board, selected))).toEqual(selected);
  });

  it('keeps the start and drops nodes cut off from it', () => {
    // Only the far corner: not connected, so it's dropped.
    expect(decodeSelection(graph, encodeSelection(board, new Set(['2,2'])))).toEqual(new Set(['1,1']));
    expect(decodeSelection(graph, '!!not base64!!')).toEqual(new Set(['1,1']));
  });

  it('round-trips a hash, skill names included', () => {
    const state = {
      classId: 'cleric',
      boards: { nezekan: 'AB-_', zikel: 'Cw' },
      game: { nezekan: 'AA-_' },
      name: 'Eirulan',
      levels: { "Earth's Grace": { base: 10, gear: 0, arcana: 1 }, 'Heal Block': { base: 8, gear: 2, arcana: 0 } },
    };
    expect(parseHash(buildHash(state))).toEqual(state);
    expect(buildHash({ boards: {}, game: {}, levels: {} })).toBe('');
    expect(parseHash('#b=k7qm2x').buildId).toBe('k7qm2x');
  });

  it('reads skill levels from links made before Arcana was tracked', () => {
    expect(parseHash('#lv=Heal%3A+2:8:2').levels).toEqual({ 'Heal: 2': { base: 8, gear: 2, arcana: 0 } });
  });
});
