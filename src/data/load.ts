import type { Board, ClassData } from '../model/types.ts';
import { cellRef, parseBoard, parseBoardList } from './csv.ts';

export interface GameData {
  classes: ClassData[];
  /** Human-readable problems found in the CSVs, each prefixed with its file. */
  errors: string[];
}

const titleCase = (s: string): string => s.replace(/(^|[-_ ])(\w)/g, (_, sep: string, c: string) => (sep ? ' ' : '') + c.toUpperCase());

/**
 * Builds the game data from CSV files keyed by path: "/data/boards.csv" and
 * "/data/<class>/<board id>.csv". A class only shows the boards that have a file,
 * so classes can be transcribed one board at a time.
 */
export function loadData(files: Record<string, string>): GameData {
  const errors: string[] = [];
  const listPath = '/data/boards.csv';
  if (!(listPath in files)) return { classes: [], errors: [`${listPath} is missing`] };

  const list = parseBoardList(files[listPath]);
  errors.push(...list.errors.map((e) => `boards.csv ${e}`));
  const order = list.boards.map((b) => b.id);

  const byClass = new Map<string, Board[]>();
  for (const [path, text] of Object.entries(files)) {
    const m = /^\/data\/([^/]+)\/([^/]+)\.csv$/.exec(path);
    if (!m) continue;
    const [, classId, boardId] = m;
    const file = `${classId}/${boardId}.csv`;
    const meta = list.boards.find((b) => b.id === boardId);
    if (!meta) {
      errors.push(`${file}: "${boardId}" isn't listed in boards.csv (expected one of: ${order.join(', ')})`);
      continue;
    }
    const { board, errors: boardErrors } = parseBoard(text, meta);
    errors.push(...boardErrors.map((e) => `${file} ${e}`));
    if (!byClass.has(classId)) byClass.set(classId, []);
    byClass.get(classId)!.push(board);
  }

  // A stat whose value was left out reads as a skill; catch it by name.
  const statNames = new Set<string>();
  for (const boards of byClass.values())
    for (const b of boards) for (const n of b.nodes) if (n.kind === 'stat') for (const s of n.stats) statNames.add(s.name);
  for (const [classId, boards] of byClass)
    for (const b of boards)
      for (const n of b.nodes)
        if (n.kind === 'skill' && statNames.has(n.skill))
          errors.push(`${classId}/${b.id}.csv ${cellRef(n.x, n.y)}: "${n.skill}" is a stat but has no value`);

  const classes = [...byClass]
    .map(([id, boards]) => ({
      id,
      name: titleCase(id),
      boards: boards.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { classes, errors };
}
