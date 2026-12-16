// A radar chart with one draggable handle per axis, for setting a 0-100 weight per stat.
// Axes are split evenly between the right half (offence) and the left half (defence).

import { t } from '../i18n.ts';

const NS = 'http://www.w3.org/2000/svg';
const STEP = 5;

// Wide layout for desktop; a square one for phones, with bigger text and wrapped labels so
// it stays readable once scaled down to the screen.
const LAYOUTS = {
  wide: { w: 640, h: 360, r: 125, font: 13, hit: 15, wrap: Infinity },
  compact: { w: 440, h: 360, r: 105, font: 14, hit: 22, wrap: 10 },
};
type Layout = (typeof LAYOUTS)[keyof typeof LAYOUTS];
const COMPACT_BELOW = 520; // container width in px

/** Splits a label into lines of at most `max` characters, breaking between words. */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    if (last >= 0 && (lines[last] + ' ' + word).length <= max) lines[last] += ' ' + word;
    else lines.push(word);
  }
  return lines;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.append(e);
  return e;
}

export class Radar {
  private readonly svg: SVGSVGElement;
  private readonly onChange: (axis: string, value: number) => void;
  /** The text shown for an axis. */
  private readonly label: (axis: string) => string;
  private axes: string[] = [];
  private values: number[] = [];
  private shape!: SVGPolygonElement;
  private handles: SVGGElement[] = [];
  private valueLabels: SVGTSpanElement[] = [];
  private layout: Layout = LAYOUTS.wide;

  constructor(container: HTMLElement, onChange: (axis: string, value: number) => void, label: (axis: string) => string = (a) => a) {
    this.onChange = onChange;
    this.label = label;
    this.svg = el('svg', { class: 'radar-svg', role: 'group', 'aria-label': t.statPriorities }, container);
    new ResizeObserver(([entry]) => {
      const layout = entry.contentRect.width < COMPACT_BELOW ? LAYOUTS.compact : LAYOUTS.wide;
      if (layout === this.layout || !entry.contentRect.width) return;
      this.layout = layout;
      if (this.axes.length) {
        this.build();
        this.draw();
      }
    }).observe(container);
  }

  /** Shows these axes and values, rebuilding the chart only when the axes change. */
  update(axes: string[], values: number[]): void {
    if (axes.join('|') !== this.axes.join('|')) {
      this.axes = axes;
      this.build();
    }
    this.values = values.slice();
    this.draw();
  }

  // Start half a step past the top so no axis sits on the centre line.
  private angle(i: number): number {
    const n = this.axes.length;
    return (-Math.PI / 2) + Math.PI / n + (i * 2 * Math.PI) / n;
  }

  private get cx(): number {
    return this.layout.w / 2;
  }

  private get cy(): number {
    return this.layout.h / 2 + 6;
  }

  private point(i: number, f: number): [number, number] {
    const { r } = this.layout;
    return [this.cx + Math.cos(this.angle(i)) * r * f, this.cy + Math.sin(this.angle(i)) * r * f];
  }

  private build(): void {
    const { w, h, r, font, hit } = this.layout;
    const { cx, cy } = this;
    this.svg.replaceChildren();
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg.style.setProperty('--radar-font', `${font}px`);
    const n = this.axes.length;
    el('text', { x: w - 8, y: 18, 'text-anchor': 'end', class: 'radar-side' }, this.svg).textContent = t.offence;
    el('text', { x: 8, y: 18, class: 'radar-side' }, this.svg).textContent = t.defence;
    el('line', { x1: cx, y1: cy - r - 10, x2: cx, y2: cy + r + 10, class: 'radar-divider' }, this.svg);
    for (const f of [0.25, 0.5, 0.75, 1]) {
      const points = this.axes.map((_, i) => this.point(i, f).join(',')).join(' ');
      el('polygon', { points, class: f === 1 ? 'radar-ring outer' : 'radar-ring' }, this.svg);
    }
    this.shape = el('polygon', { class: 'radar-shape' }, this.svg);

    this.valueLabels = [];
    this.handles = this.axes.map((name, i) => {
      const [x2, y2] = this.point(i, 1);
      el('line', { x1: cx, y1: cy, x2, y2, class: 'radar-axis' }, this.svg);
      const [lx, ly] = this.point(i, 1.1);
      const cos = Math.cos(this.angle(i));
      const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
      // Multi-line labels are centred vertically on the axis end.
      const lines = wrap(this.label(name), this.layout.wrap);
      const label = el('text', { x: lx, y: ly + font * 0.35 - (lines.length - 1) * font * 0.55, 'text-anchor': anchor, class: 'radar-label' }, this.svg);
      lines.forEach((line, k) => {
        el('tspan', k ? { x: lx, dy: font * 1.1 } : {}, label).textContent = `${line} `;
      });
      this.valueLabels.push(el('tspan', { class: 'radar-value' }, label));

      const g = el('g', { class: 'radar-handle', tabindex: 0, role: 'slider', 'aria-label': this.label(name), 'aria-valuemin': 0, 'aria-valuemax': 100 }, this.svg);
      el('circle', { r: hit, class: 'hit' }, g);
      el('circle', { r: 7, class: 'dot' }, g);
      this.bindHandle(g, i);
      return g;
    });
    this.svg.setAttribute('aria-label', t.statPrioritiesCount(n));
  }

  private bindHandle(g: SVGGElement, i: number): void {
    g.addEventListener('pointerdown', (e) => {
      g.setPointerCapture(e.pointerId);
      g.classList.add('dragging');
    });
    const stop = (): void => g.classList.remove('dragging');
    g.addEventListener('pointerup', stop);
    g.addEventListener('pointercancel', stop);
    g.addEventListener('pointermove', (e) => {
      if (!g.classList.contains('dragging')) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM()!.inverse());
      // Distance along the axis, so dragging sideways doesn't matter.
      const along = ((p.x - this.cx) * Math.cos(this.angle(i)) + (p.y - this.cy) * Math.sin(this.angle(i))) / this.layout.r;
      this.set(i, Math.round((Math.max(0, Math.min(1, along)) * 100) / STEP) * STEP);
    });
    g.addEventListener('keydown', (e) => {
      const delta: Record<string, number> = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP };
      let v: number;
      if (e.key in delta) v = this.values[i] + delta[e.key];
      else if (e.key === 'Home') v = 0;
      else if (e.key === 'End') v = 100;
      else return;
      e.preventDefault();
      this.set(i, Math.max(0, Math.min(100, v)));
    });
  }

  private set(i: number, v: number): void {
    if (this.values[i] === v) return;
    this.values[i] = v;
    this.draw();
    this.onChange(this.axes[i], v);
  }

  private draw(): void {
    this.shape.setAttribute('points', this.values.map((v, i) => this.point(i, v / 100).join(',')).join(' '));
    this.handles.forEach((g, i) => {
      const [x, y] = this.point(i, this.values[i] / 100);
      g.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
      g.setAttribute('aria-valuenow', String(this.values[i]));
      this.valueLabels[i].textContent = String(this.values[i]);
    });
  }
}
