// A build as a URL hash, e.g. #c=cleric&nezekan=_v8B...&zikel=...&lv=Bolt:10:0:1,Heal%20Block:10:2:0
//
// Each board's selection is a bit per node, in the board's node order (top row first), packed into
// bytes and written as base64url. A loaded character also brings their in-game boards (g.<board>)
// and name (n), which the plan is compared with. `lv` carries the character's base, gear and
// Arcana level of each skill (older links have no Arcana part); it's applied once and isn't kept in the URL.
import { BoardGraph } from './board.ts';
import type { SkillSource } from './priorities.ts';
import type { Board } from './types.ts';

export interface LinkState {
  /** A build saved in this browser (#b=<id>); the rest of the link is empty then. */
  buildId?: string;
  classId?: string;
  /** Encoded selection per board id. */
  boards: Record<string, string>;
  /** A loaded character's in-game selection per board id, to compare the plan with. */
  game: Record<string, string>;
  /** That character's name. */
  name?: string;
  /** Base, gear and Arcana levels per skill name, from a loaded character. */
  levels: Record<string, SkillSource>;
}

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

function fromBase64Url(code: string): Uint8Array {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function encodeSelection(board: Board, selected: ReadonlySet<string>): string {
  const bytes = new Uint8Array(Math.ceil(board.nodes.length / 8));
  board.nodes.forEach((n, i) => {
    if (selected.has(n.id)) bytes[i >> 3] |= 1 << (i & 7);
  });
  return toBase64Url(bytes);
}

/**
 * The selection a code describes. Always includes the start, and drops nodes that wouldn't be
 * connected to it (a code made for a board that has since changed shape).
 */
export function decodeSelection(graph: BoardGraph, code: string): Set<string> {
  const selected = new Set([graph.startId]);
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(code);
  } catch {
    return selected;
  }
  graph.board.nodes.forEach((n, i) => {
    if ((bytes[i >> 3] ?? 0) & (1 << (i & 7))) selected.add(n.id);
  });
  return graph.connected(selected);
}

export function parseHash(hash: string): LinkState {
  const state: LinkState = { boards: {}, game: {}, levels: {} };
  for (const [key, value] of new URLSearchParams(hash.replace(/^#/, ''))) {
    if (key === 'b') state.buildId = value;
    else if (key === 'c') state.classId = value;
    else if (key === 'n') state.name = value;
    else if (key.startsWith('g.')) state.game[key.slice(2)] = value;
    else if (key === 'lv') {
      for (const part of value.split(',')) {
        const m = /^(.+?):(\d+):(\d+)(?::(\d+))?$/.exec(part);
        if (m) state.levels[m[1]] = { base: Number(m[2]), gear: Number(m[3]), arcana: Number(m[4] ?? 0) };
      }
    } else if (value) state.boards[key] = value;
  }
  return state;
}

export function buildHash(state: LinkState): string {
  const params = new URLSearchParams();
  if (state.buildId) params.set('b', state.buildId);
  if (state.classId) params.set('c', state.classId);
  for (const [board, code] of Object.entries(state.boards)) params.set(board, code);
  if (state.name) params.set('n', state.name);
  for (const [board, code] of Object.entries(state.game)) params.set(`g.${board}`, code);
  const levels = Object.entries(state.levels).map(([skill, l]) => `${skill}:${l.base}:${l.gear}:${l.arcana}`);
  if (levels.length) params.set('lv', levels.join(','));
  const s = params.toString();
  return s ? `#${s}` : '';
}
