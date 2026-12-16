import { loadData } from './load.ts';

// Every CSV under data/, bundled as text at build time.
const files = import.meta.glob<string>('/data/**/*.csv', { query: '?raw', import: 'default', eager: true });

export const DATA = loadData(files);
