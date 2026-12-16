# daevanion-optimizer

Planner and optimizer for Aion 2 Daevanion boards (global version). Pick nodes by hand, or enter the
points you own and your priorities and let Optimize place them.

A static site built with Vite and TypeScript; everything runs in the browser. Board data lives in
[data/](data/README.md) as CSV files.

## Run it locally

Needs Node.js 22.18 or later (24 recommended, see `.nvmrc`).

```
npm install
npm run dev
```

Then open http://localhost:5173. The page reloads as you edit code or data files.

The address bar always holds the current build (class and picked nodes), so a reload keeps it and
**Copy link to this build** shares it.

**Load a character** (top of the page) finds a character on the official AION 2 site by region, server
and name, and loads their opened nodes and skill levels. The official site refuses requests from other
websites, so the browser calls `/official/...` on our own host, which forwards them: `vite.config.ts`
does it locally (restart the dev server after changing it), `render.yaml` rewrite rules on Render.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with live reload |
| `npm test` | Unit tests, including a check of every CSV in `data/` |
| `npm run build` | Type check, tests, then a production build in `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run import:boards` | Re-imports the boards from the official AION 2 site, with their French names (`data/i18n/fr.json`) |
| `npm run import:icons` | Downloads any missing skill icons |

## WebStorm

Open the project folder; the run configurations in `.run/` appear in the Run widget (top right):

- **Dev server**: runs `npm run dev`. Click the `http://localhost:5173` link in its console to open the site.
- **Debug in browser**: with Dev server running, opens the site in a debuggable Chrome so breakpoints in
  `src/` work.
- **Tests**, **Build**, **Preview build**, **Import boards**, **Import skill icons**: the npm scripts above.

Run `npm install` once first (WebStorm offers it when it sees `package.json`). Single tests can also be run
from the gutter icons in any `*.test.ts` file.

## Deploy

`render.yaml` describes a Render Static Site: it runs `npm ci && npm run build` and publishes `dist/`.
