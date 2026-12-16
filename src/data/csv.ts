// Parses the hand-written board CSVs in data/. See data/README.md for the format.
import { BoardGraph, nodeId } from '../model/board.ts';
import { GRADE_COST, type Board, type BoardMeta, type BoardNode, type Grade, type StatBonus } from '../model/types.ts';

/**
 * Splits CSV text into rows of trimmed cells. Accepts ',' or ';' as the separator
 * (Excel in a French locale saves with ';') and strips Excel's BOM and quotes.
 * Cells can't contain the separator; board cells never need to.
 */
export function parseCsv(text: string): string[][] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  const sep = lines.some((l) => l.includes(';')) ? ';' : ',';
  return lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim()));
}

/** Spreadsheet-style reference, e.g. x=2, y=0 -> "C1". */
export const cellRef = (x: number, y: number): string => `${String.fromCharCode(65 + x)}${y + 1}`;

/** "Attack 3", "Attack +3", "Combat Speed 1.5%", "Combat Speed 1,5%". */
export function parseStat(text: string): StatBonus {
  const m = /^(.*?)\s*\+?(\d+(?:[.,]\d+)?)\s*(%?)$/.exec(text);
  if (!m || !m[1]) throw new Error(`"${text}" should be a stat and a value, like "Attack 3" or "Combat Speed 1.5%"`);
  return { name: m[1], value: Number(m[2].replace(',', '.')), percent: m[3] === '%' };
}

const PREFIXES: Record<string, Grade> = { C: 'common', R: 'rare', L: 'legend', U: 'unique' };

/**
 * One board cell. Returns null for an empty cell and throws on anything it can't read.
 * An optional grade prefix (none = common), then either a stat with a value or a skill name.
 */
export function parseCell(text: string, x: number, y: number): BoardNode | null {
  if (text === '') return null;
  const base = { id: nodeId(x, y), x, y };
  if (text.toUpperCase() === 'S') return { ...base, kind: 'start', cost: 0 };

  const m = /^([A-Z])\s*:\s*(.*)$/i.exec(text);
  const grade = m ? PREFIXES[m[1].toUpperCase()] : 'common';
  if (!grade) throw new Error(`"${m![1]}:" isn't a grade, use R: (rare), L: (legend) or U: (unique)`);
  const rest = m ? m[2].trim() : text;
  if (!rest) throw new Error(`"${text}" has nothing after the grade`);

  const cost = GRADE_COST[grade];
  // Stats end in a number ("Attack 5", "Combat Speed 2.5%"), skills don't. A node granting
  // two stats lists both: "PvP Attack 3 + PvP Defense 30".
  if (/\d%?$/.test(rest)) return { ...base, kind: 'stat', grade, cost, stats: rest.split(/\s\+\s/).map(parseStat) };
  return { ...base, kind: 'skill', grade, cost, skill: rest };
}

/** Parses a board grid and checks it: square, a single centred start, every node reachable. */
export function parseBoard(text: string, meta: BoardMeta): { board: Board; errors: string[] } {
  const errors: string[] = [];
  const nodes: BoardNode[] = [];
  const rows = parseCsv(text);

  // The row count sets the size. Excel may pad rows with trailing empty cells, so only
  // filled cells past the square are a problem (usually a missing row).
  const size = rows.length;
  const width = Math.max(0, ...rows.map((r) => r.findLastIndex((c) => c !== '') + 1));
  if (width > size) errors.push(`is ${size} rows but ${width} columns wide, boards must be square`);
  else if (size % 2 === 0) errors.push(`is ${size}x${size}, boards have an odd size so the start can sit in the centre`);

  rows.forEach((row, y) =>
    row.forEach((text, x) => {
      try {
        const node = parseCell(text, x, y);
        if (node) nodes.push(node);
      } catch (e) {
        errors.push(`${cellRef(x, y)}: ${(e as Error).message}`);
      }
    }),
  );

  const board: Board = { ...meta, size, nodes };
  const starts = nodes.filter((n) => n.kind === 'start');
  const mid = (size - 1) / 2;
  if (starts.length !== 1) {
    errors.push(`needs exactly one start cell "S", found ${starts.length}`);
  } else if (starts[0].x !== mid || starts[0].y !== mid) {
    errors.push(`start is at ${cellRef(starts[0].x, starts[0].y)}, expected the centre ${cellRef(mid, mid)}`);
  } else {
    const graph = new BoardGraph(board);
    const reached = graph.connected(new Set(graph.byId.keys()));
    const cut = nodes.filter((n) => !reached.has(n.id)).map((n) => cellRef(n.x, n.y));
    if (cut.length) errors.push(`not connected to the start: ${cut.join(', ')}`);
  }
  return { board, errors };
}

const BOARD_COLUMNS = ['id', 'name', 'mode', 'unlock_level', 'pool'] as const;

/** Parses data/boards.csv, which lists the boards every class has, in display order. */
export function parseBoardList(text: string): { boards: BoardMeta[]; errors: string[] } {
  const [header = [], ...rows] = parseCsv(text);
  const col = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, header.indexOf(c)]));
  const missing = BOARD_COLUMNS.filter((c) => col[c] < 0);
  if (missing.length) return { boards: [], errors: [`missing columns: ${missing.join(', ')}`] };

  const errors: string[] = [];
  const boards: BoardMeta[] = [];
  rows.forEach((r, i) => {
    const line = i + 2;
    const mode = r[col.mode];
    const unlockLevel = Number(r[col.unlock_level]);
    if (mode !== 'pve' && mode !== 'pvp' && mode !== 'both') errors.push(`line ${line}: mode must be pve, pvp or both`);
    else if (!Number.isInteger(unlockLevel)) errors.push(`line ${line}: unlock_level must be a number`);
    else boards.push({ id: r[col.id], name: r[col.name], mode, unlockLevel, pool: r[col.pool] });
  });
  return { boards, errors };
}
