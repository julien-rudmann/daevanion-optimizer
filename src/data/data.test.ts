// Checks the real CSVs in data/. Runs as part of `npm run build`, so a bad file fails the deploy.
import { expect, it } from 'vitest';
import { DATA } from './index.ts';

it('all board files in data/ are valid', () => {
  expect(DATA.errors).toEqual([]);
  expect(DATA.classes.length).toBeGreaterThan(0);
});
