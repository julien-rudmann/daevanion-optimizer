import type { Board, BoardNode, StatBonus } from './types.ts';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export const nodeId = (x: number, y: number): string => `${x},${y}`;

/** Precomputed lookups for one board. Nodes connect to their orthogonal neighbours. */
export class BoardGraph {
  readonly byId = new Map<string, BoardNode>();
  readonly neighbours = new Map<string, string[]>();
  readonly startId: string;
  readonly board: Board;

  constructor(board: Board) {
    this.board = board;
    for (const n of board.nodes) this.byId.set(n.id, n);

    const start = board.nodes.find((n) => n.kind === 'start');
    if (!start) throw new Error(`Board ${board.id} has no start node`);
    this.startId = start.id;

    for (const n of board.nodes) {
      const adj: string[] = [];
      for (const [dx, dy] of DIRS) {
        const id = nodeId(n.x + dx, n.y + dy);
        if (this.byId.has(id)) adj.push(id);
      }
      this.neighbours.set(n.id, adj);
    }
  }

  /** A node can be opened when it touches an already opened node. */
  canSelect(selected: ReadonlySet<string>, id: string): boolean {
    if (selected.has(id) || !this.byId.has(id)) return false;
    return this.neighbours.get(id)!.some((nb) => selected.has(nb));
  }

  /** Nodes reachable from the start through the given set. */
  connected(selected: ReadonlySet<string>): Set<string> {
    const seen = new Set<string>([this.startId]);
    const queue = [this.startId];
    while (queue.length) {
      const cur = queue.pop()!;
      for (const nb of this.neighbours.get(cur)!) {
        if (selected.has(nb) && !seen.has(nb)) {
          seen.add(nb);
          queue.push(nb);
        }
      }
    }
    return seen;
  }

  /** Removes a node and everything that only hung on to the start through it. */
  deselect(selected: ReadonlySet<string>, id: string): Set<string> {
    if (id === this.startId) return new Set(selected);
    const next = new Set(selected);
    next.delete(id);
    return this.connected(next);
  }

  cost(selected: Iterable<string>): number {
    let total = 0;
    for (const id of selected) total += this.byId.get(id)?.cost ?? 0;
    return total;
  }
}

export interface Totals {
  /** Keyed by stat name plus unit, so flat and % bonuses of the same stat stay apart. */
  stats: Map<string, StatBonus>;
  skills: Map<string, number>;
}

export function totals(nodes: Iterable<BoardNode>): Totals {
  const stats = new Map<string, StatBonus>();
  const skills = new Map<string, number>();
  for (const n of nodes) {
    if (n.kind === 'stat') {
      for (const s of n.stats) {
        const key = `${s.name}|${s.percent ? '%' : ''}`;
        stats.set(key, { ...s, value: (stats.get(key)?.value ?? 0) + s.value });
      }
    } else if (n.kind === 'skill') {
      skills.set(n.skill, (skills.get(n.skill) ?? 0) + 1);
    }
  }
  return { stats, skills };
}
