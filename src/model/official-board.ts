// Maps a board as the official site lays it out onto ours.
import { BoardGraph } from './board.ts';

/** The official grids are 15x15 with rows and columns from 1; smaller boards sit in the centre. */
const OFFICIAL_CENTRE = 8;

/**
 * Our node ids for the open nodes of an official board, plus our start. Returns undefined when
 * the boards don't line up (an official node where we have none), e.g. after a game patch.
 */
export function selectionFromOfficial(graph: BoardGraph, nodes: { row: number; col: number; open: boolean }[]): Set<string> | undefined {
  const half = (graph.board.size - 1) / 2;
  const selected = new Set([graph.startId]);
  for (const n of nodes) {
    const id = `${n.col - OFFICIAL_CENTRE + half},${n.row - OFFICIAL_CENTRE + half}`;
    if (!graph.byId.has(id)) return undefined;
    if (n.open) selected.add(id);
  }
  return graph.connected(selected);
}
