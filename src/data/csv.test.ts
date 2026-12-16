import { describe, expect, it } from 'vitest';
import type { BoardMeta } from '../model/types.ts';
import { parseBoard, parseBoardList, parseCell, parseCsv, parseStat } from './csv.ts';
import { loadData } from './load.ts';

const META: BoardMeta = { id: 'tiny', name: 'Tiny', mode: 'pve', unlockLevel: 1, pool: 'pve' };

describe('parseCsv', () => {
  it('reads Excel exports: BOM, CRLF, semicolons, quotes', () => {
    expect(parseCsv('﻿"a";b\r\n;c\r\n\r\n')).toEqual([
      ['a', 'b'],
      ['', 'c'],
    ]);
  });
});

describe('parseStat', () => {
  it('reads flat and percent values, with dot or comma decimals', () => {
    expect(parseStat('Attack 3')).toEqual({ name: 'Attack', value: 3, percent: false });
    expect(parseStat('Attack Bonus +2')).toEqual({ name: 'Attack Bonus', value: 2, percent: false });
    expect(parseStat('Combat Speed 1,5%')).toEqual({ name: 'Combat Speed', value: 1.5, percent: true });
  });

  it('rejects a stat without a value', () => {
    expect(() => parseStat('Attack')).toThrow(/stat and a value/);
  });
});

describe('parseCell', () => {
  it('reads the grade prefix and tells stats from skills', () => {
    expect(parseCell('', 0, 0)).toBeNull();
    expect(parseCell('S', 1, 1)).toMatchObject({ kind: 'start', cost: 0 });
    expect(parseCell('Max HP 100', 0, 0)).toMatchObject({ kind: 'stat', grade: 'common', cost: 1 });
    expect(parseCell('R:Wind Vigor', 0, 0)).toMatchObject({ kind: 'skill', grade: 'rare', cost: 2, skill: 'Wind Vigor' });
    expect(parseCell('r: PvP Accuracy 10', 0, 0)).toMatchObject({ kind: 'stat', grade: 'rare', cost: 2 });
    expect(parseCell('L:Snipe', 0, 0)).toMatchObject({ kind: 'skill', grade: 'legend', cost: 3 });
    expect(parseCell('U:Combat Speed 2.5%', 0, 0)).toMatchObject({
      kind: 'stat',
      grade: 'unique',
      cost: 4,
      stats: [{ name: 'Combat Speed', value: 2.5, percent: true }],
    });
  });

  it('reads a node granting two stats', () => {
    expect(parseCell('R:PvP Attack 3 + PvP Defense +30', 0, 0)).toMatchObject({
      kind: 'stat',
      grade: 'rare',
      stats: [
        { name: 'PvP Attack', value: 3, percent: false },
        { name: 'PvP Defense', value: 30, percent: false },
      ],
    });
  });

  it('rejects unknown grades and empty cells after a grade', () => {
    expect(() => parseCell('X:Snipe', 0, 0)).toThrow(/isn't a grade/);
    expect(() => parseCell('R:', 0, 0)).toThrow(/nothing after the grade/);
  });
});

describe('parseBoard', () => {
  it('parses a valid board and takes its size from the grid', () => {
    const { board, errors } = parseBoard('HP 100,Attack 3,\nL:Snipe,S,\n,,\n', META);
    expect(errors).toEqual([]);
    expect(board.size).toBe(3);
    expect(board.nodes).toHaveLength(4);
  });

  it('ignores trailing empty cells Excel adds', () => {
    expect(parseBoard(',HP 1,,,\n,S,,\n,,,\n', META).errors).toEqual([]);
  });

  it('reports typos with a spreadsheet cell reference', () => {
    expect(parseBoard(',X:Attack 3,\n,S,\n,,\n', META).errors).toEqual([expect.stringMatching(/^B1: "X:" isn't a grade/)]);
  });

  it('reports non-square or even grids, an off-centre start and disconnected nodes', () => {
    expect(parseBoard(',S,\n,,HP 1\n', META).errors).toContainEqual(expect.stringMatching(/2 rows but 3 columns wide/));
    expect(parseBoard('S,HP 1\nHP 1,HP 1\n', META).errors).toContainEqual(expect.stringMatching(/odd size/));
    expect(parseBoard('S,,\n,,\n,,HP 1\n', META).errors).toContainEqual(expect.stringMatching(/expected the centre B2/));
    expect(parseBoard('HP 1,,\n,S,\n,,\n', META).errors).toEqual(['not connected to the start: A1']);
  });
});

describe('parseBoardList', () => {
  it('rejects bad rows', () => {
    const { boards, errors } = parseBoardList('id,name,mode,unlock_level,pool\na,A,pve,12,p\nb,B,pvx,20,p\n');
    expect(boards.map((b) => b.id)).toEqual(['a']);
    expect(errors).toEqual(['line 3: mode must be pve, pvp or both']);
  });
});

describe('loadData', () => {
  const LIST = 'id,name,mode,unlock_level,pool\nfirst,First,pve,1,p\nsecond,Second,pve,1,p\n';

  it('groups boards by class folder in boards.csv order and flags unknown boards', () => {
    const { classes, errors } = loadData({
      '/data/boards.csv': LIST,
      '/data/spirit-master/second.csv': ',,\n,S,\n,,\n',
      '/data/spirit-master/first.csv': ',,\n,S,\n,,\n',
      '/data/spirit-master/typo.csv': ',,\n,S,\n,,\n',
    });
    expect(classes.map((c) => c.name)).toEqual(['Spirit Master']);
    expect(classes[0].boards.map((b) => b.id)).toEqual(['first', 'second']);
    expect(errors).toEqual([expect.stringMatching(/^spirit-master\/typo.csv: "typo" isn't listed/)]);
  });

  it('flags a stat written without its value', () => {
    const { errors } = loadData({
      '/data/boards.csv': LIST,
      '/data/ranger/first.csv': ',Max HP 100,\nMax HP,S,\n,,\n',
    });
    expect(errors).toEqual(['ranger/first.csv A2: "Max HP" is a stat but has no value']);
  });
});
