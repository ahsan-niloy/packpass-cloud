# PackPass Cloud

A mobile-first web app where students find campus events on a map, hold seats, check out and get a QR ticket. Built with React, Express and PostgreSQL in TypeScript, and planned for AWS.

**Status:** early development. See [PLAN.md](PLAN.md) for the full plan and [docs/phase-1.md](docs/phase-1.md) for the current phase.

## Run it

You need Node 24 and Docker.

```
npm install
cp .env.example .env
npm run dev
```

The first run also creates the tables and loads the demo data.

| What | Address |
| --- | --- |
| Web app | http://localhost:5173 |
| API health check | http://localhost:3001/api/health and `/api/health/db` |
| Buildings | http://localhost:3001/api/venues |
| Email inbox (Mailpit) | http://localhost:8025 |
| PostgreSQL | `127.0.0.1:5434`, databases `packpass` and `packpass_test` |

`npm run services:stop` stops the database and inbox. The data is kept.

## Database

| Command | What it does |
| --- | --- |
| `npm run db:reset` | Deletes everything in the local database and loads the demo data again |
| `npm run db:migrate` | Applies new migrations and keeps the data |
| `npm run db:generate` | Writes a migration after you change `db/src/schema.ts` |

Demo accounts: `alex@example.com` (student), `rafi@example.com` (club owner) and `sana@example.com` (admin). The password is `Packpass2026`. The people are made up, and the reset command only works on a local database.

## Checks

The tests need the database: start it with `npm run services`.

```
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

## Structure

| Folder | What it holds |
| --- | --- |
| `apps/web` | React app. Colors, type and spacing are in `src/styles/theme.css` |
| `apps/api` | Express API |
| `packages/shared` | Zod rules and types used by both |
| `db` | Database tables, migrations and demo data |
| `docker/postgres` | Creates the test database on first start |
