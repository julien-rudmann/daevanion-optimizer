// The "Priorities" section: skill goals, then the PvE, PvP and PvE+PvP radars of
// stat weights side by side, each with its ranked gold nodes. Every change is saved straight away.
import {
  goldStats,
  isGold,
  LEVEL_SQUARES,
  levelOutsideBoards,
  MODES,
  orderGold,
  presetGold,
  presetWeights,
  PRESETS,
  radarAxes,
  weightOf,
  type Mode,
  type Preset,
  type Priorities,
} from '../model/priorities.ts';
import type { Board, ClassData } from '../model/types.ts';
import { LOCALE, skillName, statName, t } from '../i18n.ts';
import { savePriorities } from '../storage.ts';
import { esc, skillIconUrl } from './html.ts';
import { Radar } from './radar.ts';


interface SkillInfo {
  /** English name, as in the data. */
  name: string;
  /** Name as shown. */
  label: string;
  /** Skill nodes for it across the boards, i.e. the most levels the boards can add. */
  nodes: number;
  /** Points per level, from its nodes' grade. */
  cost: number;
  active: boolean;
}

/** Skills on these boards. Blue (legend) skill nodes are actives, green (rare) ones passives. */
function skillsOn(classId: string, boards: Board[]): SkillInfo[] {
  const byName = new Map<string, SkillInfo>();
  for (const b of boards) {
    for (const n of b.nodes) {
      if (n.kind !== 'skill') continue;
      const s = byName.get(n.skill) ?? {
        name: n.skill,
        label: skillName(classId, n.skill),
        nodes: 0,
        cost: n.cost,
        active: n.grade === 'legend',
      };
      s.nodes++;
      s.cost = Math.max(s.cost, n.cost);
      byName.set(n.skill, s);
    }
  }
  return [...byName.values()].sort((a, b) => a.label.localeCompare(b.label, LOCALE));
}

export class PrioritiesPanel {
  private readonly root: HTMLElement;
  private readonly prio: Priorities;
  private readonly radars = new Map<Mode, Radar>();
  private cls!: ClassData;
  /** Skill levels the planned boards grant, per skill. */
  private boardLevels = new Map<string, number>();

  constructor(root: HTMLElement, prio: Priorities) {
    this.root = root;
    this.prio = prio;
    root.innerHTML = `
      <div class="priorities-head">
        <h2>${t.priorities}</h2>
        <div class="presets">${PRESETS.map((p) => `<button type="button" data-preset="${p}">${t.preset[p]}</button>`).join('')}</div>
      </div>
      <div class="skills" data-skill-prefs>
        <div class="skills-head">
          <h3>${t.skills}</h3>
          <span class="skills-summary" data-skill-summary></span>
        </div>
        <p class="hint">${t.skillsHint}</p>
        <p class="lv-legend">
          <span class="sq sq-base"></span>${t.base} <span class="sq sq-gear"></span>${t.gear} <span class="sq sq-arcana"></span>${t.arcana}
          <span class="sq sq-daev"></span>${t.daevanion} <span class="sq sq-avail"></span>${t.notTaken}
          <span class="sq sq-goal"></span>${t.goal}
          <span class="muted">${t.sourcesNote}</span>
        </p>
        <div data-skill-groups></div>
      </div>
      <div class="stat-priorities">
        <h3>${t.stats}</h3>
        <p class="hint">${t.statsHint}</p>
        <div class="mode-columns">${MODES.map(
          (m) => `
          <section class="mode-column" data-column="${m}">
            <h4>${t.modeLabel[m]}</h4>
            <div class="radar" data-radar="${m}"></div>
            <div class="gold-head">
              <h5>${t.goldTitle}</h5>
              <button type="button" class="link-button" data-sort-gold="${m}" title="${esc(t.sortGoldHint)}">${t.sortGold}</button>
            </div>
            <ol class="gold-list" data-gold="${m}"></ol>
          </section>`,
        ).join('')}</div>
      </div>`;
    for (const mode of MODES) {
      this.radars.set(
        mode,
        new Radar(root.querySelector(`[data-radar="${mode}"]`)!, (axis, value) => {
          this.prio[mode].weights[axis] = value;
          this.save();
        }, statName),
      );
    }
    this.bind();
  }

  setClass(cls: ClassData): void {
    this.cls = cls;
    this.render();
  }

  /** Updates the Daevanion part of each skill's levels to match the planned boards. */
  setBoardLevels(levels: Map<string, number>): void {
    this.boardLevels = levels;
    for (const row of this.root.querySelectorAll<HTMLElement>('[data-skill]')) this.updateLevels(row);
    this.updateSkillSummary();
  }

  private boards(mode: Mode): Board[] {
    return this.cls.boards.filter((b) => b.mode === mode);
  }

  private save(): void {
    savePriorities(this.prio);
  }

  private render(): void {
    for (const mode of MODES) this.renderMode(mode);
    this.renderSkills();
  }

  private renderMode(mode: Mode): void {
    const boards = this.boards(mode);
    this.root.querySelector<HTMLElement>(`[data-column="${mode}"]`)!.hidden = boards.length === 0;
    if (!boards.length) return;
    const p = this.prio[mode];

    const axes = radarAxes(boards, mode);
    this.radars.get(mode)!.update(
      axes,
      axes.map((a) => weightOf(p, a)),
    );

    const gold = orderGold(p.goldOrder, goldStats(boards));
    const boardsWith = (stat: string): string =>
      boards
        .filter((b) => b.nodes.some((n) => isGold(n) && n.kind === 'stat' && n.stats[0].name === stat))
        .map((b) => b.name)
        .join(', ');
    this.root.querySelector(`[data-gold="${mode}"]`)!.innerHTML = gold
      .map(
        (stat, i) => `
        <li>
          <span class="gold-name">${esc(statName(stat))}</span>
          <span class="gold-board">${esc(boardsWith(stat))}</span>
          <button type="button" data-move="${i}" data-dir="-1" data-mode="${mode}" aria-label="${esc(t.moveUp(statName(stat)))}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-move="${i}" data-dir="1" data-mode="${mode}" aria-label="${esc(t.moveDown(statName(stat)))}" ${i === gold.length - 1 ? 'disabled' : ''}>↓</button>
        </li>`,
      )
      .join('');
  }

  // Skills live on the PvE boards.
  private renderSkills(): void {
    const skills = skillsOn(this.cls.id, this.cls.boards);
    this.root.querySelector<HTMLElement>('[data-skill-prefs]')!.hidden = skills.length === 0;
    const group = (active: boolean): string => {
      const list = skills.filter((sk) => sk.active === active);
      if (!list.length) return '';
      const costs = [...new Set(list.map((sk) => sk.cost))].join('–');
      const rows = list
        .map(
          (sk) => `
          <li class="skill-row" data-skill="${esc(sk.name)}" data-max="${sk.nodes}">
            <img src="${skillIconUrl(this.cls.id, sk.name)}" alt="" loading="lazy" onerror="this.remove()" />
            <span class="skill-main">
              <span class="skill-top"><span class="skill-name">${esc(sk.label)}</span><span class="skill-total" data-total></span></span>
              <span class="lv-squares" data-squares></span>
              <span class="skill-parts" data-levels></span>
            </span>
            <span class="skill-goal">
              <label>${t.goal} <input type="number" min="1" max="99" step="1" inputmode="numeric" data-goal
                value="${this.goals()[sk.name] ?? ''}" aria-label="${esc(t.goalFor(sk.label))}" /></label>
              <span class="goal-status" data-goal-status></span>
            </span>
          </li>`,
        )
        .join('');
      return `
        <h4 class="${active ? 'active' : 'passive'}">${t.skillGroup(active)} <span class="muted">${t.perLevel(costs)}</span></h4>
        <ul class="skill-grid">${rows}</ul>`;
    };
    this.root.querySelector('[data-skill-groups]')!.innerHTML = group(true) + group(false);
    for (const row of this.root.querySelectorAll<HTMLElement>('[data-skill]')) this.updateLevels(row);
    this.updateSkillSummary();
  }

  private goals(): Record<string, number> {
    return (this.prio.skillGoal[this.cls.id] ??= {});
  }

  /**
   * A square per level, coloured by where it comes from (base, gear, Arcana, Daevanion), the
   * Daevanion nodes not taken yet as hollow squares, and the goal outlined; then each part's
   * number and how far the total is from the goal. Without a loaded character only the
   * Daevanion part is known.
   */
  private updateLevels(row: HTMLElement): void {
    const name = row.dataset.skill!;
    const onBoards = Number(row.dataset.max);
    const fromBoards = this.boardLevels.get(name) ?? 0;
    const source = this.prio.skillSources[this.cls.id]?.[name];
    const outside = levelOutsideBoards(source);
    const total = outside + fromBoards;
    const best = outside + onBoards;
    const goal = this.goals()[name];

    row.querySelector('[data-total]')!.textContent = goal ? `${total} / ${goal}` : String(total);

    // Level by level: base, gear, Arcana, Daevanion taken, Daevanion still on the boards.
    const runs: [string, number][] = [
      ['sq-base', source?.base ?? 0],
      ['sq-gear', source?.gear ?? 0],
      ['sq-arcana', source?.arcana ?? 0],
      ['sq-daev', fromBoards],
      ['sq-avail', onBoards - fromBoards],
    ];
    const kinds = runs.flatMap(([cls, n]) => Array<string>(Math.max(0, n)).fill(cls));
    const count = Math.max(LEVEL_SQUARES, best, goal ?? 0);
    row.querySelector('[data-squares]')!.innerHTML = Array.from({ length: count }, (_, i) => {
      const level = i + 1;
      const kind = kinds[i] ?? '';
      const classes = ['sq', kind, level === goal ? 'sq-goal' : '', goal && level <= goal && level > total ? 'sq-wanted' : ''];
      const title = `${t.level(level)}${kind ? `${t.colon}${t.square[kind]}` : ''}${level === goal ? t.goalMark : ''}`;
      return `<span class="${classes.filter(Boolean).join(' ')}" title="${title}"></span>`;
    }).join('');

    const part = (cls: string, label: string, value: string): string =>
      `<span class="part"><span class="sq ${cls}"></span>${label} <b>${value}</b></span>`;
    row.querySelector('[data-levels]')!.innerHTML = [
      source ? part('sq-base', t.base, String(source.base)) : '',
      source ? part('sq-gear', t.gear, `+${source.gear}`) : '',
      source ? part('sq-arcana', t.arcana, `+${source.arcana}`) : '',
      part('sq-daev', t.daevanion, `+${fromBoards}<small>/${onBoards}</small>`),
    ].join('');

    const status = row.querySelector<HTMLElement>('[data-goal-status]')!;
    const input = row.querySelector<HTMLInputElement>('[data-goal]')!;
    input.placeholder = String(best);
    input.title = t.mostReachable(best);
    status.className = 'goal-status';
    status.title = '';
    if (!goal) status.textContent = '';
    else if (total >= goal) {
      status.textContent = '✓';
      status.classList.add('reached');
      status.title = t.goalReached;
    } else if (goal > best) {
      status.textContent = t.max(best);
      status.classList.add('unreachable');
      status.title = t.onlyReach(best);
    } else {
      status.textContent = `−${goal - total}`;
      status.title = t.levelsShort(goal - total);
    }
  }

  private updateSkillSummary(): void {
    const goals = Object.entries(this.goals());
    const reached = goals.filter(([skill, goal]) => {
      const total = levelOutsideBoards(this.prio.skillSources[this.cls.id]?.[skill]) + (this.boardLevels.get(skill) ?? 0);
      return total >= goal;
    }).length;
    this.root.querySelector('[data-skill-summary]')!.textContent = goals.length ? t.goalsReached(reached, goals.length) : '';
  }

  private bind(): void {
    this.root.addEventListener('input', (ev) => {
      const input = (ev.target as HTMLElement).closest<HTMLInputElement>('[data-goal]');
      if (!input) return;
      const row = input.closest<HTMLElement>('[data-skill]')!;
      const goal = Number(input.value);
      if (input.value !== '' && Number.isInteger(goal) && goal > 0) this.goals()[row.dataset.skill!] = goal;
      else delete this.goals()[row.dataset.skill!];
      this.updateLevels(row);
      this.updateSkillSummary();
      this.save();
    });
    this.root.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLElement>('button');
      if (!btn) return;
      if (btn.dataset.preset) {
        // A preset sets both radars and both gold orders.
        const preset = btn.dataset.preset as Preset;
        for (const mode of MODES) {
          const boards = this.boards(mode);
          Object.assign(this.prio[mode].weights, presetWeights(preset, radarAxes(boards, mode)));
          this.prio[mode].goldOrder = presetGold(preset, goldStats(boards));
          this.renderMode(mode);
        }
        this.save();
      } else if (btn.dataset.sortGold) {
        // Re-ranks the gold nodes alphabetically, by their names as shown.
        const mode = btn.dataset.sortGold as Mode;
        this.prio[mode].goldOrder = goldStats(this.boards(mode)).sort((a, b) =>
          statName(a).localeCompare(statName(b), LOCALE),
        );
        this.save();
        this.renderMode(mode);
      } else if (btn.dataset.move) {
        const mode = btn.dataset.mode as Mode;
        const gold = orderGold(this.prio[mode].goldOrder, goldStats(this.boards(mode)));
        const i = Number(btn.dataset.move);
        const j = i + Number(btn.dataset.dir);
        [gold[i], gold[j]] = [gold[j], gold[i]];
        this.prio[mode].goldOrder = gold;
        this.save();
        this.renderMode(mode);
        // Keep keyboard focus on the moved item's matching button.
        this.root
          .querySelector<HTMLButtonElement>(`[data-mode="${mode}"][data-move="${j}"][data-dir="${btn.dataset.dir}"]`)
          ?.focus();
      }
    });
  }
}
