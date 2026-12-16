// "Load a character": find a character on the official site by region, server and name, and
// hand it to the planner. The last region and server are remembered.
import { fetchCharacter, fetchServers, REGIONS, searchCharacters, type CharacterHit, type OfficialCharacter } from '../official.ts';
import { loadLookup, saveLookup } from '../storage.ts';
import { className, t } from '../i18n.ts';
import { esc } from './html.ts';

export class CharacterLoader {
  private readonly root: HTMLElement;
  /** Applies a loaded character; returns an error message if it can't. */
  private readonly onLoad: (c: OfficialCharacter) => string | undefined;
  private hits: CharacterHit[] = [];

  constructor(root: HTMLElement, onLoad: (c: OfficialCharacter) => string | undefined) {
    this.root = root;
    this.onLoad = onLoad;
    const saved = loadLookup();
    root.innerHTML = `
      <h2>${t.loadTitle}</h2>
      <form class="loader-form" data-form>
        <label>${t.region}
          <select data-region>${REGIONS.map(
            (r) => `<option value="${r.id}" ${r.id === saved.region ? 'selected' : ''}>${t.regions[r.id] ?? r.name}</option>`,
          ).join('')}</select>
        </label>
        <label>${t.server} <select data-server><option value="">${t.allServers}</option></select></label>
        <label class="grow">${t.character} <input type="search" data-name placeholder="${t.namePlaceholder}" autocomplete="off" required /></label>
        <button type="submit" class="primary">${t.find}</button>
      </form>
      <p class="hint" data-status role="status">${t.loaderHint}</p>
      <ul class="loader-results" data-results></ul>`;
    this.bind();
    void this.loadServers(saved.serverId);
  }

  private get region(): string {
    return this.root.querySelector<HTMLSelectElement>('[data-region]')!.value;
  }

  private get serverId(): number | undefined {
    const v = this.root.querySelector<HTMLSelectElement>('[data-server]')!.value;
    return v ? Number(v) : undefined;
  }

  private status(text: string, error = false): void {
    const el = this.root.querySelector<HTMLElement>('[data-status]')!;
    el.textContent = text;
    el.classList.toggle('error', error);
  }

  private async loadServers(selected?: number): Promise<void> {
    const select = this.root.querySelector<HTMLSelectElement>('[data-server]')!;
    select.innerHTML = `<option value="">${t.allServers}</option>`;
    try {
      const servers = await fetchServers(this.region);
      select.innerHTML += servers
        .map((s) => `<option value="${s.serverId}" ${s.serverId === selected ? 'selected' : ''}>${esc(s.serverName)}</option>`)
        .join('');
    } catch (e) {
      this.status(t.loadingUnavailable((e as Error).message), true);
    }
  }

  private async find(): Promise<void> {
    const name = this.root.querySelector<HTMLInputElement>('[data-name]')!.value.trim();
    const results = this.root.querySelector<HTMLElement>('[data-results]')!;
    results.replaceChildren();
    if (!name) return;
    this.status(t.searching);
    try {
      this.hits = await searchCharacters(this.region, name, this.serverId);
    } catch (e) {
      this.status((e as Error).message, true);
      return;
    }
    // An exact name match on its own (or the only result) loads straight away.
    const exact = this.hits.filter((h) => h.name.toLowerCase() === name.toLowerCase());
    if (exact.length === 1 && (this.hits.length === 1 || this.serverId)) return this.load(exact[0]);
    if (this.hits.length === 1) return this.load(this.hits[0]);
    if (!this.hits.length) return this.status(t.noCharacter(name, !!this.serverId), true);
    this.status(t.found(this.hits.length));
    results.innerHTML = this.hits
      .map(
        (h, i) => `
        <li><button type="button" data-hit="${i}">
          <strong>${esc(h.name)}</strong>
          <span>${esc(t.hitLine(className(h.className), h.level, h.serverName))}</span>
        </button></li>`,
      )
      .join('');
  }

  private async load(hit: CharacterHit): Promise<void> {
    this.root.querySelector('[data-results]')!.replaceChildren();
    this.status(t.loading(hit.name));
    try {
      const character = await fetchCharacter(this.region, hit);
      const error = this.onLoad(character);
      if (error) return this.status(error, true);
      this.status(t.loaded(hit.name, className(hit.className), hit.level, hit.serverName));
    } catch (e) {
      this.status((e as Error).message, true);
    }
  }

  private bind(): void {
    this.root.querySelector('[data-form]')!.addEventListener('submit', (ev) => {
      ev.preventDefault();
      void this.find();
    });
    this.root.querySelector('[data-region]')!.addEventListener('change', () => {
      saveLookup({ region: this.region });
      void this.loadServers();
    });
    this.root.querySelector('[data-server]')!.addEventListener('change', () => {
      saveLookup({ region: this.region, serverId: this.serverId });
    });
    this.root.querySelector('[data-results]')!.addEventListener('click', (ev) => {
      const i = (ev.target as HTMLElement).closest<HTMLElement>('[data-hit]')?.dataset.hit;
      if (i !== undefined) void this.load(this.hits[Number(i)]);
    });
  }
}
