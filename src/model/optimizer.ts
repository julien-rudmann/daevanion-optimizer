// Picks which nodes to open with the points a player owns, following their priorities.
//
// 1. Targets the player always wants, in this order: the skill goals, then the gold stats in the
//    player's ranking. A skill's goal is the Daevanion levels it still needs once base, gear and
//    Arcana are counted, since the boards are the part of a character that's easy to change;
//    skills go cheapest first. Each target is reached by its cheapest path; equal-cost paths are
//    broken by the radar, so the way there picks up the stats the player wants.
//    If the points run out on the way to one, they're spent heading towards it and the
//    optimizer stops there: spending them elsewhere would only delay that target.
// 2. Whatever is left goes to the best value per point by the radar: repeatedly take the path
//    with the highest value/cost ratio, which lets a weak node through if it opens strong ones.
//
// Nodes already selected are kept; only the points left over are spent.
import type { BoardGraph } from './board.ts';
import { goldStats, isGold, orderGold, weightOf, type ModePriorities } from './priorities.ts';
import type { BoardNode } from './types.ts';

export interface PoolBoard {
  graph: BoardGraph;
  selected: ReadonlySet<string>;
}

export interface OptimizeOptions {
  /** Every board spending from one point pool. */
  boards: PoolBoard[];
  /** Points owned in that pool; Infinity for no limit. */
  budget: number;
  priorities: ModePriorities;
  /**
   * Daevanion levels wanted per skill, from the player's goal level; skills without a goal are
   * only taken on the way.
   */
  skillGoal: ReadonlyMap<string, number>;
}

export interface OptimizeResult {
  /** New selection for each board, in the same order as the input. */
  selected: Set<string>[];
  spent: number;
  /** Set when the points ran out on the way to a target: the gold stat or skill. */
  blocked?: { target: string; missing: number };
}

/**
 * How much the radar values each node. Stats are measured as a share of that stat's total on
 * these boards, so one HP node (+100) and one Attack node (+5) compare fairly. Gold nodes and
 * skills aren't on the radar: they're targets, and skills beyond the wanted level are worth 0.
 */
export function valueFunction(boards: PoolBoard[], p: ModePriorities) {
  const statTotals = new Map<string, number>();
  for (const { graph } of boards) {
    for (const n of graph.board.nodes) {
      if (n.kind === 'stat' && !isGold(n)) for (const s of n.stats) statTotals.set(s.name, (statTotals.get(s.name) ?? 0) + s.value);
    }
  }
  return (n: BoardNode): number =>
    n.kind === 'stat' && !isGold(n)
      ? n.stats.reduce((sum, s) => sum + (weightOf(p, s.name) / 100) * (s.value / statTotals.get(s.name)!), 0)
      : 0;
}

const targetName = (n: BoardNode): string => (n.kind === 'stat' ? n.stats[0].name : n.kind === 'skill' ? n.skill : 'Start');

interface Paths {
  /** Points needed to reach each node from the selection, counting the node itself. */
  cost: Map<string, number>;
  /** Value picked up along that path. */
  value: Map<string, number>;
  prev: Map<string, string>;
}

/**
 * Cheapest path from the current selection to every node of a board (Dijkstra, with node
 * costs). Ties go to the path with more value. Boards have at most ~150 nodes, so a plain
 * scan for the next node is fast enough.
 */
function cheapestPaths(graph: BoardGraph, selected: ReadonlySet<string>, valueOf: (n: BoardNode) => number): Paths {
  const cost = new Map<string, number>();
  const value = new Map<string, number>();
  const prev = new Map<string, string>();
  const open = new Set<string>();
  for (const id of graph.byId.keys()) {
    cost.set(id, selected.has(id) ? 0 : Infinity);
    value.set(id, 0);
    open.add(id);
  }
  while (open.size) {
    let cur: string | undefined;
    for (const id of open) {
      if (cur === undefined || cost.get(id)! < cost.get(cur)! || (cost.get(id) === cost.get(cur) && value.get(id)! > value.get(cur)!)) cur = id;
    }
    if (cur === undefined || cost.get(cur) === Infinity) break;
    open.delete(cur);
    for (const nb of graph.neighbours.get(cur)!) {
      if (!open.has(nb) || selected.has(nb)) continue;
      const node = graph.byId.get(nb)!;
      const c = cost.get(cur)! + node.cost;
      const v = value.get(cur)! + valueOf(node);
      if (c < cost.get(nb)! || (c === cost.get(nb) && v > value.get(nb)!)) {
        cost.set(nb, c);
        value.set(nb, v);
        prev.set(nb, cur);
      }
    }
  }
  return { cost, value, prev };
}

/** The unselected nodes on the way to a target, nearest the selection first. */
function pathTo(paths: Paths, selected: ReadonlySet<string>, target: string): string[] {
  const path: string[] = [];
  for (let id: string | undefined = target; id !== undefined && !selected.has(id); id = paths.prev.get(id)) path.push(id);
  return path.reverse();
}

export function optimize({ boards, budget, priorities, skillGoal }: OptimizeOptions): OptimizeResult {
  const selected = boards.map((b) => new Set(b.selected));
  // Daevanion levels each skill has in the selection, to stop at the goal.
  const levels = new Map<string, number>();
  const countSkill = (n: BoardNode): void => {
    if (n.kind === 'skill') levels.set(n.skill, (levels.get(n.skill) ?? 0) + 1);
  };
  boards.forEach((b, i) => selected[i].forEach((id) => countSkill(b.graph.byId.get(id)!)));
  const wanted = (skill: string): boolean => (levels.get(skill) ?? 0) < (skillGoal.get(skill) ?? 0);
  const spent = (): number => boards.reduce((sum, b, i) => sum + b.graph.cost(selected[i]), 0);
  let left = budget - spent();
  const valueOf = valueFunction(boards, priorities);

  const cache = new Map<number, Paths>();
  const paths = (i: number): Paths => {
    if (!cache.has(i)) cache.set(i, cheapestPaths(boards[i].graph, selected[i], valueOf));
    return cache.get(i)!;
  };
  const take = (i: number, ids: string[]): void => {
    for (const id of ids) {
      selected[i].add(id);
      const node = boards[i].graph.byId.get(id)!;
      left -= node.cost;
      countSkill(node);
    }
    cache.delete(i);
  };

  // 1. Targets: skill goals, then each gold stat on its own so the ranking is followed.
  const order = orderGold(priorities.goldOrder, goldStats(boards.map((b) => b.graph.board)));
  const targets: ((n: BoardNode) => boolean)[] = [
    (n) => n.kind === 'skill' && wanted(n.skill),
    ...order.map((stat) => (n: BoardNode) => isGold(n) && n.kind === 'stat' && n.stats[0].name === stat),
  ];
  for (const isTarget of targets) {
    for (;;) {
      let best: { i: number; id: string; cost: number; value: number } | undefined;
      boards.forEach(({ graph }, i) => {
        for (const n of graph.board.nodes) {
          if (!isTarget(n) || selected[i].has(n.id)) continue;
          const c = paths(i).cost.get(n.id)!;
          const v = paths(i).value.get(n.id)!;
          if (!best || c < best.cost || (c === best.cost && v > best.value)) best = { i, id: n.id, cost: c, value: v };
        }
      });
      if (!best) break;
      const path = pathTo(paths(best.i), selected[best.i], best.id);
      if (best.cost <= left) {
        take(best.i, path);
        continue;
      }
      // Not enough points: get as close as they allow and keep the rest for this target.
      let remaining = best.cost;
      for (const id of path) {
        const c = boards[best.i].graph.byId.get(id)!.cost;
        if (c > left) break;
        take(best.i, [id]);
        remaining -= c;
      }
      const target = targetName(boards[best.i].graph.byId.get(best.id)!);
      return { selected, spent: spent(), blocked: { target, missing: remaining - left } };
    }
  }

  // 2. Best value per point with what's left.
  for (;;) {
    let best: { i: number; id: string; cost: number; ratio: number } | undefined;
    boards.forEach((_, i) => {
      const { cost, value } = paths(i);
      for (const [id, c] of cost) {
        if (selected[i].has(id) || c > left || c === Infinity) continue;
        const ratio = value.get(id)! / c;
        if (!best || ratio > best.ratio || (ratio === best.ratio && c < best.cost)) best = { i, id, cost: c, ratio };
      }
    });
    if (!best) break;
    take(best.i, pathTo(paths(best.i), selected[best.i], best.id));
  }
  return { selected, spent: spent() };
}
