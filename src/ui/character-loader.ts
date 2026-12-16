// "Load a character": find a character on the official site by region, server and name, and
// hand it to the planner. The last region and server are remembered.
import { fetchCharacter, fetchServers, REGIONS, searchCharacters, type CharacterHit, type OfficialCharacter } from '../official.ts';
import { loadLookup, saveLookup } from '../storage.ts';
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
      <h2>Load a character</h2>
      <form class="loader-form" data-form>
        <label>Region
          <select data-region>${REGIONS.map(
            (r) => `<option value="${r.id}" ${r.id === saved.region ? 'selected' : ''}>${r.name}</option>`,
          ).join('')}</select>
        </label>
        <label>Server <select data-server><option value="">All servers</option></select></label>
        <label class="grow">Character <input type="search" data-name placeholder="Name" autocomplete="off" required /></label>
        <button type="submit" class="primary">Find</button>
      </form>
      <p class="hint" data-status role="status">Loads the boards and skill levels from the character's page on the official AION 2 site.</p>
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
    select.innerHTML = '<option value="">All servers</option>';
    try {
      const servers = await fetchServers(this.region);
      select.innerHTML += servers
        .map((s) => `<option value="${s.serverId}" ${s.serverId === selected ? 'selected' : ''}>${esc(s.serverName)}</option>`)
        .join('');
    } catch (e) {
      this.status(`${(e as Error).message} Character loading isn't available right now.`, true);
    }
  }

  private async find(): Promise<void> {
    const name = this.root.querySelector<HTMLInputElement>('[data-name]')!.value.trim();
    const results = this.root.querySelector<HTMLElement>('[data-results]')!;
    results.replaceChildren();
    if (!name) return;
    this.status('Searching…');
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
    if (!this.hits.length) return this.status(`No character called "${name}" in this region${this.serverId ? ' and server' : ''}.`, true);
    this.status(`${this.hits.length} characters found, pick one:`);
    results.innerHTML = this.hits
      .map(
        (h, i) => `
        <li><button type="button" data-hit="${i}">
          <strong>${esc(h.name)}</strong>
          <span>${esc(h.className)} · level ${h.level} · ${esc(h.serverName)}</span>
        </button></li>`,
      )
      .join('');
  }

  private async load(hit: CharacterHit): Promise<void> {
    this.root.querySelector('[data-results]')!.replaceChildren();
    this.status(`Loading ${hit.name}…`);
    try {
      const character = await fetchCharacter(this.region, hit);
      const error = this.onLoad(character);
      if (error) return this.status(error, true);
      this.status(
        `Loaded ${hit.name}: ${hit.className}, level ${hit.level}, ${hit.serverName}. Points owned are set to the points spent on the boards; raise them if you have unspent points.`,
      );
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
