# Chợ Mây

An original marketplace web app: buyers, sellers and an admin. Next.js and Postgres.

Status: plan PR 1 of 22. The app installs, lints, typechecks, tests and builds, and shows one page saying the market is being set up. The shop itself arrives with the later pull requests of [the plan](docs/plan.md).

## Run it

Needs Node 26 (`.nvmrc`).

```sh
npm ci
npm run dev
```

Then open `http://localhost:3000`. `GET /healthz` answers `ok`.

| Command | What it does |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates the route types, then TypeScript with no output |
| `npm test` | Vitest, including the colour-contrast test of the design tokens |
| `npm run build` | The production build |

## Documents

Everything is in [`docs/`](docs/README.md): the design, the plan, the decisions and the credits.

## Licence

The code is under the [MIT licence](LICENSE). Photographs and fonts keep their own licences, listed in [docs/credits.md](docs/credits.md).
