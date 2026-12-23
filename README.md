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

| What | Address |
| --- | --- |
| Web app | http://localhost:5173 |
| API health check | http://localhost:3001/api/health |
| Email inbox (Mailpit) | http://localhost:8025 |
| PostgreSQL | `127.0.0.1:5434`, databases `packpass` and `packpass_test` |

`npm run services:stop` stops the database and inbox. The data is kept.

## Checks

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
| `apps/web` | React app |
| `apps/api` | Express API |
| `packages/shared` | Zod rules and types used by both |
| `docker/postgres` | Creates the test database on first start |
