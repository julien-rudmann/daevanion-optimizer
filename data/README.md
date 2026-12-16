# Board data

All Daevanion board data lives here as CSV files you can edit in Excel, LibreOffice or a text editor.
Data is for the **global** version of Aion 2.

```
data/
  boards.csv          # the boards every class has
  <class>/            # one folder per class, e.g. ranger/
    <board id>.csv    # one grid per board, e.g. nezekan.csv
```

## Source

The boards are imported from the official AION 2 site, which shows every character's boards node by
node on their public character page:

```
npm run import:boards
```

The script finds one level-45 character per class with the site's character search and reads their
boards (the layout and values are the same for every character of a class). It rewrites the CSV of
every board listed in `boards.csv`, so to add a board when it reaches global, add its row
there and re-run. NCSOFT doesn't document these endpoints, so they may change; the script stops with
an error if they do.

Skill icons come from [TalentBuilds](https://talentbuilds.com/aion2/daevanionplanner) (same art, smaller
files): `npm run import:icons` downloads any that are missing into `public/skill-icons/`.

Hand edits are fine, but a re-import overwrites them.

## boards.csv

| Column | Meaning |
|---|---|
| `id` | File name of that board in each class folder (`nezekan` → `nezekan.csv`) |
| `name` | Display name, also used to match the board in the import |
| `mode` | `pve`, `pvp`, or `both` for a board whose stats count for both (Marchutan) |
| `unlock_level` | Character level that unlocks the board |
| `pool` | Point pool the board spends from. Boards with the same pool share points. |

## Board grids

Each board file is the board as it looks in game: one CSV cell per grid cell, top row first, with
the start in the centre. The grid is square, and its size comes from the number of rows (11×11 to 15×15).

A cell is an optional grade prefix, then either a stat with its value or a skill name:

| Prefix | Grade | Colour | Cost |
|---|---|---|---|
| *(none)* | Common | grey | 1 |
| `R:` | Rare | green | 2 |
| `L:` | Legend | blue | 3 |
| `U:` | Unique | gold | 4 |

| Example | Node |
|---|---|
| *(blank)* | Empty block |
| `S` | Start |
| `Attack 3` | Common stat |
| `R:Concentrated Fire` | Rare skill, +1 level |
| `L:Snipe` | Legend skill, +1 level |
| `R:PvP Attack 3 + PvP Defense 30` | Rare node granting two stats |
| `U:Combat Speed 1.5%` | Unique stat |

- Stats end with their value, as the game shows it, with `%` for percentages (`1.5%` and `1,5%` both work). Anything without a value is a skill.
- A node granting several stats separates them with ` + ` (spaces around the plus).
- Prefixes are case-insensitive (`r:` works too).
- Cells can't contain commas or semicolons.
- Comma- and semicolon-separated files both work, so saving as CSV from a French Excel is fine.

## Checking your work

```
npm run dev
```

Any mistake shows in a red panel at the top of the page with the file and cell, e.g.
`ranger/nezekan.csv C4: "Max HP" is a stat but has no value`.
`npm run build` runs the same checks and fails on errors, so a broken file never gets deployed.
