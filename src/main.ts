import './style.css';
import { DATA } from './data/index.ts';
import { BoardGraph, totals } from './model/board.ts';
import { buildHash, decodeSelection, encodeSelection, parseHash, type LinkState } from './model/link.ts';
import { selectionFromOfficial } from './model/official-board.ts';
import { optimize } from './model/optimizer.ts';
import { isGold, levelOutsideBoards } from './model/priorities.ts';
import type { BoardNode, ClassData, StatBonus } from './model/types.ts';
import type { OfficialCharacter } from './official.ts';
import {
  loadBudgets,
  loadBuilds,
  loadCharacterBudgets,
  loadPriorities,
  MAX_SAVED_BUILDS,
  newBuildId,
  saveBudgets,
  saveBuilds,
  saveCharacterBudgets,
  savePriorities,
  type SavedBuild,
} from './storage.ts';
import { className, LANG, LANGS, LOCALE, num, setLang, skillName, statName, t } from './i18n.ts';
import { CharacterLoader } from './ui/character-loader.ts';
import { esc, skillIconUrl } from './ui/html.ts';
import { PrioritiesPanel } from './ui/priorities-panel.ts';

const app = document.querySelector<HTMLElement>('#app')!;

/** Classes in the order the dropdown shows them: by name in the page's language. */
const CLASSES = [...DATA.classes].sort((a, b) => className(a.id).localeCompare(className(b.id), LOCALE));

// The header's language toggle, and the parts of the page outside #app.
document.documentElement.lang = LANG;
document.querySelector('[data-credits]')!.innerHTML = t.footer;
const langToggle = document.querySelector<HTMLElement>('[data-lang-toggle]')!;
langToggle.setAttribute('aria-label', t.langLabel);
langToggle.innerHTML = LANGS.map(
  (l) => `<button type="button" data-lang="${l}" lang="${l}" aria-pressed="${l === LANG}" title="${t.langName[l]}">${l.toUpperCase()}</button>`,
).join('');
langToggle.addEventListener('click', (ev) => {
  const lang = (ev.target as HTMLElement).closest<HTMLElement>('[data-lang]')?.dataset.lang;
  if (lang === 'en' || lang === 'fr') setLang(lang);
});

const fmtStat = (s: StatBonus): string => `+${num(s.value)}${s.percent ? '%' : ''}`;

function describeNode(n: BoardNode): string {
  if (n.kind === 'start') return t.start;
  const what = n.kind === 'skill' ? `${skillName(current.id, n.skill)} +1` : n.stats.map((s) => `${statName(s.name)} ${fmtStat(s)}`).join(', ');
  return `${what} (${t.grade[n.grade]} · ${t.points(n.cost)})`;
}

if (DATA.errors.length) {
  const panel = document.createElement('section');
  panel.className = 'data-errors';
  panel.innerHTML = `<h2>${esc(t.dataErrors)}</h2><ul>${DATA.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`;
  document.body.insertBefore(panel, app);
}

// Per class: the graph and selected node ids of each board, keyed by board id.
interface BoardState {
  graph: BoardGraph;
  selected: Set<string>;
}
let current: ClassData;
let states = new Map<string, BoardState>();
let activeBoard = '';
/** A loaded character's boards as they are in game; the plan is shown as changes against them. */
let inGame: { name: string; boards: Map<string, Set<string>> } | undefined;
const budgets = loadBudgets();
/** Points owned the player entered for each loaded character, so a new load doesn't lose them. */
const characterBudgets = loadCharacterBudgets();
const characterKey = (classId: string, name: string): string => `${classId}:${name}`;
/** Builds saved in this browser, most recent first. */
let builds = loadBuilds();
/** The saved build on screen, if any; the address bar shows its id while nothing has changed. */
let loadedBuild: SavedBuild | undefined;
const priorities = loadPriorities();

/** Points spent in a pool across all of the current class's boards. */
function spentIn(pool: string): number {
  let spent = 0;
  for (const s of states.values()) if (s.graph.board.pool === pool) spent += s.graph.cost(s.selected);
  return spent;
}

/** Whether the pool still has room for a node, given the points the player said they own. */
function affordable(pool: string, cost: number): boolean {
  const budget = budgets.get(pool);
  return budget === undefined || spentIn(pool) + cost <= budget;
}

app.innerHTML = `
  <section class="loader" data-loader></section>
  <section class="board-panel">
    <div class="controls">
      <label>${t.classLabel} <select data-class>${CLASSES
        .map((c) => `<option value="${esc(c.id)}">${esc(className(c.id))}</option>`)
        .join('')}</select></label>
    </div>
    <nav class="tabs" data-tabs></nav>
    <div class="compare" data-compare hidden>
      <span>
        ${t.changesFrom}
        <span class="key new">${t.keyOpen}</span> <span class="key reset">${t.keyReset}</span>
        <span class="muted" data-compare-total></span>
      </span>
      <span class="compare-actions">
        <button type="button" data-action="back-to-game">${t.backToGame}</button>
        <button type="button" data-action="stop-compare">${t.stopCompare}</button>
      </span>
    </div>
    <div class="board"></div>
    <p class="board-meta" data-meta></p>
    <div class="actions">
      <button type="button" data-action="reset">${t.resetBoard}</button>
      <button type="button" data-action="save-build">${t.saveBuild}</button>
      <button type="button" data-action="copy-link">${t.copyLink}</button>
    </div>
    <p class="build-status" data-build-status></p>
  </section>
  <aside class="summary">
    <h3>${t.pointsTitle}</h3>
    <div data-pools></div>
    <div class="optimize">
      <button type="button" class="primary" data-action="optimize">${t.optimize}</button>
      <button type="button" data-action="reset-all">${t.resetAll}</button>
    </div>
    <p class="hint" data-optimize-hint></p>
    <ul class="optimize-result" data-optimize-result></ul>
    <h3>${t.savedBuilds}</h3>
    <p class="hint">${t.savedBuildsHint}</p>
    <ul class="saved-builds" data-builds></ul>
    <h3>${t.statsTitle}</h3>
    <dl data-stats></dl>
    <h3>${t.skillsTitle}</h3>
    <dl data-skills></dl>
  </aside>
  <section class="priorities" data-priorities></section>
`;

const boardEl = app.querySelector<HTMLElement>('.board')!;
const tabsEl = app.querySelector<HTMLElement>('[data-tabs]')!;
const poolsEl = app.querySelector<HTMLElement>('[data-pools]')!;
const resultEl = app.querySelector<HTMLElement>('[data-optimize-result]')!;
const panel = new PrioritiesPanel(app.querySelector('[data-priorities]')!, priorities);
new CharacterLoader(app.querySelector('[data-loader]')!, loadCharacter);

/**
 * Shows a character from the official site: their opened nodes and current skill levels. It goes
 * through the character's build link, so the address bar ends up with a link to their build.
 */
function loadCharacter(c: OfficialCharacter): string | undefined {
  const cls = DATA.classes.find((k) => k.name.toLowerCase() === c.className.toLowerCase());
  if (!cls) return t.notInData(className(c.className));
  const boards: Record<string, string> = {};
  const spent = new Map<string, number>();
  for (const board of cls.boards) {
    const nodes = c.boards[board.name];
    if (!nodes) continue; // not unlocked yet
    const graph = new BoardGraph(board);
    const selected = selectionFromOfficial(graph, nodes);
    if (!selected) return t.boardMismatch(c.name, board.name);
    if (selected.size > 1) boards[board.id] = encodeSelection(board, selected);
    spent.set(board.pool, (spent.get(board.pool) ?? 0) + graph.cost(selected));
  }
  // The site doesn't publish unspent points: points owned start at what's spent on the boards,
  // or at what the player entered for this character before, if that's more.
  const remembered = characterBudgets[characterKey(cls.id, c.name)] ?? {};
  for (const pool of new Set(cls.boards.map((b) => b.pool))) {
    budgets.set(pool, Math.max(spent.get(pool) ?? 0, remembered[pool] ?? 0));
  }
  saveBudgets(budgets);
  const skills = new Set(cls.boards.flatMap((b) => b.nodes.flatMap((n) => (n.kind === 'skill' ? [n.skill] : []))));
  // The site gives each skill's total level and the shares of gear and Arcana; the rest that
  // isn't from the boards is the character's own (base) level.
  const fromBoards = skillCounts(
    cls.boards.map((b) => {
      const graph = new BoardGraph(b);
      return [graph, boards[b.id] ? decodeSelection(graph, boards[b.id]) : new Set([graph.startId])];
    }),
  );
  const levels = Object.fromEntries(
    Object.entries(c.skillLevels)
      .filter(([skill]) => skills.has(skill))
      .map(([skill, total]) => {
        const gear = c.skillGear[skill] ?? 0;
        const arcana = c.skillArcana[skill] ?? 0;
        return [skill, { base: Math.max(0, total - gear - arcana - (fromBoards.get(skill) ?? 0)), gear, arcana }];
      }),
  );
  const hash = buildHash({ classId: cls.id, boards, game: boards, name: c.name, levels });
  history.replaceState(null, '', hash);
  applyHash();
  return undefined;
}

const poolLabel = (pool: string): string => t.pool[pool] ?? pool.charAt(0).toUpperCase() + pool.slice(1);

/** One row per point pool, with a field for the points the player owns. Built once per class so typing keeps focus. */
function buildPools(): void {
  const pools = [...new Set(current.boards.map((b) => b.pool))];
  poolsEl.innerHTML = pools
    .map(
      (pool) => `
      <div class="pool" data-pool="${esc(pool)}">
        <label>
          <span>${esc(t.pointsOwned(poolLabel(pool)))}</span>
          <input type="number" min="0" step="1" inputmode="numeric" placeholder="${t.noLimit}" value="${budgets.get(pool) ?? ''}" />
        </label>
        <div class="bar"><div class="bar-fill"></div></div>
        <p class="pool-usage"></p>
        <p class="pool-note" hidden></p>
      </div>`,
    )
    .join('');
}

/** Shows a class, with the selections from a build link if there is one. */
function selectClass(id: string, link?: LinkState): void {
  current = DATA.classes.find((c) => c.id === id) ?? CLASSES[0];
  app.querySelector<HTMLSelectElement>('[data-class]')!.value = current.id;
  states = new Map(
    current.boards.map((b) => {
      const graph = new BoardGraph(b);
      const code = link?.boards[b.id];
      return [b.id, { graph, selected: code ? decodeSelection(graph, code) : new Set([graph.startId]) }];
    }),
  );
  inGame =
    link && Object.keys(link.game).length
      ? {
          name: link.name ?? t.yourCharacter,
          boards: new Map(
            [...states].map(([id, s]) => {
              const code = link.game[id];
              return [id, code ? decodeSelection(s.graph, code) : new Set([s.graph.startId])];
            }),
          ),
        }
      : undefined;
  buildPools();
  panel.setClass(current);
  resultEl.replaceChildren();
  tabsEl.innerHTML = current.boards
    .map(
      (b) =>
        `<button type="button" data-board="${esc(b.id)}">${esc(b.name)}<small>${t.mode[b.mode]}</small><span class="tab-diff" data-diff></span></button>`,
    )
    .join('');
  selectBoard(current.boards[0].id);
}

function selectBoard(id: string): void {
  activeBoard = id;
  const { graph } = states.get(id)!;
  const board = graph.board;
  boardEl.style.setProperty('--size', String(board.size));
  boardEl.replaceChildren();
  // One cell per grid square; empty squares keep the layout aligned.
  for (let y = 0; y < board.size; y++) {
    for (let x = 0; x < board.size; x++) {
      const n = graph.byId.get(`${x},${y}`);
      if (!n) {
        boardEl.append(Object.assign(document.createElement('div'), { className: 'cell-empty' }));
        continue;
      }
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = n.kind === 'start' ? 'node start' : `node ${n.kind} ${n.grade}`;
      cell.dataset.id = n.id;
      cell.title = describeNode(n);
      cell.setAttribute('aria-label', describeNode(n));
      if (n.kind === 'skill') {
        const img = Object.assign(document.createElement('img'), { src: skillIconUrl(current.id, n.skill), alt: '', loading: 'lazy' });
        img.addEventListener('error', () => img.remove()); // no icon: keep the plain node
        cell.append(img);
      }
      boardEl.append(cell);
    }
  }
  for (const tab of tabsEl.querySelectorAll<HTMLElement>('[data-board]')) {
    tab.classList.toggle('active', tab.dataset.board === id);
  }
  app.querySelector('[data-meta]')!.textContent = t.boardMeta(board.size, board.unlockLevel, graph.cost(graph.byId.keys()));
  render();
}

function fillList(el: Element, rows: [string, string][]): void {
  el.innerHTML = rows.length
    ? rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')
    : `<dt class="muted">${t.noneYet}</dt>`;
}

// The class and selections live in the URL, so a reload keeps them and the link can be shared.
let writtenHash = '';
/** The full link to what's on screen, even while the address bar shows a build id. */
let fullHash = '';
function writeHash(): void {
  const boards: Record<string, string> = {};
  for (const [id, s] of states) if (s.selected.size > 1) boards[id] = encodeSelection(s.graph.board, s.selected);
  const game: Record<string, string> = {};
  for (const [id, sel] of inGame?.boards ?? []) if (sel.size > 1) game[id] = encodeSelection(states.get(id)!.graph.board, sel);
  fullHash = buildHash({ classId: current.id, boards, game, name: inGame?.name, levels: {} });
  const saved = loadedBuild && loadedBuild.hash === fullHash && sameBudgets(loadedBuild);
  writtenHash = saved ? `#b=${loadedBuild!.id}` : fullHash;
  history.replaceState(null, '', writtenHash || location.pathname + location.search);
  app.querySelector('[data-build-status]')!.textContent = saved
    ? t.buildSaved(loadedBuild!.id)
    : loadedBuild
      ? t.buildChanged(loadedBuild.id)
      : '';
  for (const li of app.querySelectorAll<HTMLElement>('[data-builds] li')) {
    li.classList.toggle('current', !!saved && li.dataset.id === loadedBuild!.id);
  }
}

/** The pools of the current class with the points owned in them, as saved with a build. */
function currentBudgets(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const pool of new Set(current.boards.map((b) => b.pool))) {
    const v = budgets.get(pool);
    if (v !== undefined) out[pool] = v;
  }
  return out;
}

const sameBudgets = (b: SavedBuild): boolean => JSON.stringify(b.budgets) === JSON.stringify(currentBudgets());

/** Saves what's on screen as a build (or reuses an identical saved one) and returns it. */
function saveBuild(): SavedBuild {
  const existing = builds.find((b) => b.hash === fullHash && sameBudgets(b));
  const build = existing ?? {
    id: newBuildId(builds.map((b) => b.id)),
    label: className(current.id) + (inGame ? ` · ${inGame.name}` : ''),
    classId: current.id,
    hash: fullHash,
    budgets: currentBudgets(),
    savedAt: new Date().toISOString(),
  };
  builds = [build, ...builds.filter((b) => b !== build)].slice(0, MAX_SAVED_BUILDS);
  saveBuilds(builds);
  loadedBuild = build;
  renderBuilds();
  writeHash();
  return build;
}

function renderBuilds(): void {
  const list = app.querySelector<HTMLElement>('[data-builds]')!;
  list.innerHTML = builds.length
    ? builds
        .map((b) => {
          const when = new Date(b.savedAt).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' });
          const points = Object.values(b.budgets).join(' / ');
          return `
          <li data-id="${esc(b.id)}">
            <button type="button" class="build-open" data-open-build="${esc(b.id)}">
              <strong>${esc(b.id)}</strong>
              <span>${esc(b.label)} · ${esc(when)}${points ? ` · ${esc(points)} pts` : ''}</span>
            </button>
            <button type="button" class="build-delete" data-delete-build="${esc(b.id)}" aria-label="${esc(t.deleteBuild(b.id))}">×</button>
          </li>`;
        })
        .join('')
    : `<li class="muted">${t.noBuilds}</li>`;
}

/** Shows a saved build: its points owned, then its link. */
function openBuild(id: string): boolean {
  const build = builds.find((b) => b.id === id);
  if (!build) return false;
  for (const [pool, v] of Object.entries(build.budgets)) budgets.set(pool, v);
  saveBudgets(budgets);
  loadedBuild = build;
  const link = parseHash(build.hash);
  selectClass(build.classId, link);
  return true;
}

/** Loads the build in the URL; a character link also fills in current skill levels. */
function applyHash(): void {
  const link = parseHash(location.hash);
  if (link.buildId) {
    if (openBuild(link.buildId)) return;
    selectClass(CLASSES[0].id);
    resultEl.innerHTML = `<li>${esc(t.buildMissing(link.buildId))}</li>`;
    return;
  }
  loadedBuild = undefined;
  const cls = DATA.classes.find((c) => c.id === link.classId) ?? CLASSES[0];
  if (Object.keys(link.levels).length) {
    priorities.skillSources[cls.id] = link.levels;
    savePriorities(priorities);
  }
  selectClass(cls.id, link);
}

/** How the plan differs from the in-game boards: per tab, and in total in the comparison bar. */
function renderComparison(): void {
  let opened = 0;
  let reset = 0;
  for (const tab of tabsEl.querySelectorAll<HTMLElement>('[data-board]')) {
    const id = tab.dataset.board!;
    const plan = states.get(id)!.selected;
    const was = inGame?.boards.get(id);
    const add = was ? [...plan].filter((n) => !was.has(n)).length : 0;
    const drop = was ? [...was].filter((n) => !plan.has(n)).length : 0;
    opened += add;
    reset += drop;
    tab.querySelector('[data-diff]')!.innerHTML =
      (add ? `<b class="new">+${add}</b>` : '') + (drop ? `<b class="reset">−${drop}</b>` : '');
  }
  const bar = app.querySelector<HTMLElement>('[data-compare]')!;
  bar.hidden = !inGame;
  if (inGame) {
    bar.querySelector('[data-compare-name]')!.textContent = inGame.name;
    bar.querySelector('[data-compare-total]')!.textContent = opened || reset ? t.toOpenReset(opened, reset) : t.noChanges;
  }
  app.querySelector('[data-optimize-hint]')!.textContent = inGame ? t.optimizeHintGame(inGame.name) : t.optimizeHint;
}

function render(): void {
  writeHash();
  panel.setBoardLevels(skillCounts([...states.values()].map((s) => [s.graph, s.selected])));
  const { graph, selected } = states.get(activeBoard)!;
  for (const cell of boardEl.querySelectorAll<HTMLElement>('.node')) {
    const id = cell.dataset.id!;
    const reachable = graph.canSelect(selected, id);
    const canPay = affordable(graph.board.pool, graph.byId.get(id)!.cost);
    cell.classList.toggle('selected', selected.has(id));
    cell.classList.toggle('available', reachable && canPay);
    cell.classList.toggle('unaffordable', reachable && !canPay);
    const was = inGame?.boards.get(activeBoard);
    cell.classList.toggle('plan-new', !!was && selected.has(id) && !was.has(id));
    cell.classList.toggle('plan-reset', !!was && !selected.has(id) && was.has(id));
  }
  renderComparison();

  for (const row of poolsEl.querySelectorAll<HTMLElement>('[data-pool]')) {
    const pool = row.dataset.pool!;
    const spent = spentIn(pool);
    let full = 0;
    for (const s of states.values()) if (s.graph.board.pool === pool) full += s.graph.cost(s.graph.byId.keys());
    const budget = budgets.get(pool);
    const cap = budget ?? full;
    row.classList.toggle('over', budget !== undefined && spent > budget);
    row.querySelector<HTMLElement>('.bar-fill')!.style.width = `${cap ? Math.min(100, (spent / cap) * 100) : 0}%`;
    // The site doesn't publish unspent points, so a loaded character's points owned may be too low.
    let inGameSpent = 0;
    for (const [id, sel] of inGame?.boards ?? []) {
      const s = states.get(id)!;
      if (s.graph.board.pool === pool) inGameSpent += s.graph.cost(sel);
    }
    const note = row.querySelector<HTMLElement>('.pool-note')!;
    note.hidden = !inGame || budget !== inGameSpent;
    note.textContent = inGame ? t.onlySpent(inGame.name) : '';
    row.querySelector('.pool-usage')!.textContent =
      budget === undefined
        ? t.usageNoLimit(spent, full)
        : spent > budget
          ? t.usageOver(spent, spent - budget)
          : t.usage(spent, budget - spent, full);
  }

  const all: BoardNode[] = [];
  for (const s of states.values()) for (const id of s.selected) all.push(s.graph.byId.get(id)!);

  const sum = totals(all);
  fillList(
    app.querySelector('[data-stats]')!,
    [...sum.stats.values()]
      .map((s) => ({ ...s, name: statName(s.name) }))
      .sort((a, b) => a.name.localeCompare(b.name, LOCALE) || Number(a.percent) - Number(b.percent))
      .map((s) => [s.name, fmtStat(s)]),
  );
  fillList(
    app.querySelector('[data-skills]')!,
    [...sum.skills]
      .map(([k, v]): [string, number] => [skillName(current.id, k), v])
      .sort(([a], [b]) => a.localeCompare(b, LOCALE))
      .map(([k, v]) => [k, `+${v}`]),
  );
}

boardEl.addEventListener('click', (ev) => {
  const id = (ev.target as HTMLElement).closest<HTMLElement>('.node')?.dataset.id;
  const state = states.get(activeBoard)!;
  if (!id) return;
  if (state.selected.has(id)) state.selected = state.graph.deselect(state.selected, id);
  else if (state.graph.canSelect(state.selected, id) && affordable(state.graph.board.pool, state.graph.byId.get(id)!.cost))
    state.selected.add(id);
  else return;
  render();
});

poolsEl.addEventListener('input', (ev) => {
  const input = ev.target as HTMLInputElement;
  const pool = input.closest<HTMLElement>('[data-pool]')?.dataset.pool;
  if (!pool) return;
  const value = Number(input.value);
  if (input.value === '' || !Number.isInteger(value) || value < 0) budgets.delete(pool);
  else budgets.set(pool, value);
  saveBudgets(budgets);
  if (inGame) {
    characterBudgets[characterKey(current.id, inGame.name)] = currentBudgets();
    saveCharacterBudgets(characterBudgets);
  }
  render();
});

tabsEl.addEventListener('click', (ev) => {
  const id = (ev.target as HTMLElement).closest<HTMLElement>('[data-board]')?.dataset.board;
  if (id) selectBoard(id);
});

app.querySelector<HTMLSelectElement>('[data-class]')!.addEventListener('change', (ev) => {
  selectClass((ev.target as HTMLSelectElement).value);
});

/** Skill levels the given selections grant, per skill. */
function skillCounts(selections: Iterable<[BoardGraph, ReadonlySet<string>]>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [graph, selected] of selections) {
    for (const id of selected) {
      const n = graph.byId.get(id)!;
      if (n.kind === 'skill') counts.set(n.skill, (counts.get(n.skill) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Runs the optimizer on each point pool and reports how far it got. With a loaded character it
 * plans from scratch for the points owned, so the board shows what to reset and what to open.
 */
function runOptimizer(): void {
  const lines: string[] = [];
  const fromScratch = !!inGame;
  const startOf = (s: BoardState): Set<string> => (fromScratch ? new Set([s.graph.startId]) : s.selected);
  // A skill's goal is reached on the boards: base, gear and Arcana count as they are.
  const sources = priorities.skillSources[current.id] ?? {};
  const goals = Object.entries(priorities.skillGoal[current.id] ?? {});
  const skillGoal = new Map(goals.map(([skill, goal]) => [skill, Math.max(0, goal - levelOutsideBoards(sources[skill]))]));

  for (const pool of new Set(current.boards.map((b) => b.pool))) {
    const entries = [...states.values()].filter((s) => s.graph.board.pool === pool);
    const mode = entries[0].graph.board.mode;
    const budget = budgets.get(pool) ?? Infinity;
    const res = optimize({
      boards: entries.map((s) => ({ graph: s.graph, selected: startOf(s) })),
      budget,
      priorities: priorities[mode],
      skillGoal,
    });
    entries.forEach((s, i) => (s.selected = res.selected[i]));

    let gold = 0;
    let goldTaken = 0;
    for (const s of entries) {
      for (const n of s.graph.board.nodes) {
        if (!isGold(n)) continue;
        gold++;
        if (s.selected.has(n.id)) goldTaken++;
      }
    }
    let line = t.goldNodes(poolLabel(pool), goldTaken, gold);
    // The blocked target is a skill (with a goal) or a gold stat.
    if (res.blocked) {
      const target = skillGoal.has(res.blocked.target) ? skillName(current.id, res.blocked.target) : statName(res.blocked.target);
      line += t.next(target, res.blocked.missing);
    } else if (budget !== Infinity && budget > res.spent) line += t.unused(budget - res.spent);
    lines.push(line);
  }

  if (goals.length) {
    const planned = skillCounts([...states.values()].map((s) => [s.graph, s.selected]));
    const onBoards = skillCounts([...states.values()].map((s) => [s.graph, new Set(s.graph.byId.keys())]));
    const short: string[] = [];
    const unreachable: string[] = [];
    for (const [skill, goal] of goals) {
      const outside = levelOutsideBoards(sources[skill]);
      const name = skillName(current.id, skill);
      if (outside + (onBoards.get(skill) ?? 0) < goal) unreachable.push(t.unreachableItem(name, outside + (onBoards.get(skill) ?? 0)));
      else if (outside + (planned.get(skill) ?? 0) < goal) short.push(t.shortItem(name, outside + (planned.get(skill) ?? 0), goal));
    }
    if (short.length) lines.push(t.short(short.join(', ')));
    if (unreachable.length) lines.push(t.unreachable(unreachable.join(', ')));
    if (!short.length && !unreachable.length) lines.push(t.allGoals);
  }
  render();
  const build = saveBuild();
  lines.push(t.savedAs(build.id));
  resultEl.innerHTML = lines.map((l) => `<li>${esc(l)}.</li>`).join('');
}

app.querySelector('[data-action="optimize"]')!.addEventListener('click', runOptimizer);

app.querySelector('[data-action="reset-all"]')!.addEventListener('click', () => {
  for (const s of states.values()) s.selected = new Set([s.graph.startId]);
  resultEl.replaceChildren();
  render();
});

app.querySelector('[data-action="reset"]')!.addEventListener('click', () => {
  const state = states.get(activeBoard)!;
  state.selected = new Set([state.graph.startId]);
  render();
});

app.querySelector('[data-action="back-to-game"]')!.addEventListener('click', () => {
  for (const [id, sel] of inGame?.boards ?? []) states.get(id)!.selected = new Set(sel);
  resultEl.replaceChildren();
  render();
});

app.querySelector('[data-action="stop-compare"]')!.addEventListener('click', () => {
  inGame = undefined;
  render();
});

app.querySelector('[data-action="save-build"]')!.addEventListener('click', () => {
  const build = saveBuild();
  resultEl.innerHTML = `<li>${esc(t.savedAs(build.id))}.</li>`;
});

app.querySelector('[data-builds]')!.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const open = t.closest<HTMLElement>('[data-open-build]')?.dataset.openBuild;
  const del = t.closest<HTMLElement>('[data-delete-build]')?.dataset.deleteBuild;
  if (open) {
    resultEl.replaceChildren();
    openBuild(open);
  } else if (del) {
    builds = builds.filter((b) => b.id !== del);
    saveBuilds(builds);
    if (loadedBuild?.id === del) loadedBuild = undefined;
    renderBuilds();
    writeHash();
  }
});

app.querySelector('[data-action="copy-link"]')!.addEventListener('click', async (ev) => {
  const button = ev.currentTarget as HTMLButtonElement;
  try {
    // The full link: a build id only means something in this browser.
    await navigator.clipboard.writeText(location.origin + location.pathname + fullHash);
    button.textContent = t.linkCopied;
  } catch {
    button.textContent = t.copyFailed;
  }
  setTimeout(() => (button.textContent = t.copyLink), 2000);
});

// Pasting another build link into the address bar loads it.
window.addEventListener('hashchange', () => {
  if (location.hash !== writtenHash) applyHash();
});

if (DATA.classes.length) {
  renderBuilds();
  applyHash();
}
else app.innerHTML = `<p class="muted">${t.noData}</p>`;
