/** Node grades, which set the cost and colour: grey, green, blue, gold. */
export type Grade = 'common' | 'rare' | 'legend' | 'unique';

export const GRADE_COST: Record<Grade, number> = {
  common: 1,
  rare: 2,
  legend: 3,
  unique: 4,
};

export interface StatBonus {
  name: string;
  value: number;
  /** "Combat Speed 2.5%" and "Attack 5" are different kinds of bonus. */
  percent: boolean;
}

interface NodeBase {
  /** Unique within its board: "x,y", with 0,0 the top-left cell. */
  id: string;
  x: number;
  y: number;
  /** Daevanion points needed to open the node. */
  cost: number;
}

export type BoardNode = NodeBase &
  (
    | { kind: 'start' }
    // Usually one stat; some green PvP nodes grant two (e.g. PvP Attack and PvP Defense).
    | { kind: 'stat'; grade: Grade; stats: StatBonus[] }
    // Skill nodes always grant +1 level.
    | { kind: 'skill'; grade: Grade; skill: string }
  );

/** One row of data/boards.csv: what a board of that name is, for every class. */
export interface BoardMeta {
  id: string;
  name: string;
  /** Which content its stats count for; 'both' boards (Marchutan) count for PvE and PvP. */
  mode: 'pve' | 'pvp' | 'both';
  unlockLevel: number;
  /** Which point pool this board spends from. Boards sharing a pool compete for points. */
  pool: string;
}

export interface Board extends BoardMeta {
  /** Boards are square grids of size x size cells. It can differ between classes. */
  size: number;
  nodes: BoardNode[];
}

export interface ClassData {
  id: string;
  name: string;
  boards: Board[];
}
