# Phase 1: Foundation

Written: 2026-12-23
Status: done, 2026-12-24
Parent plan: [PLAN.md](../PLAN.md)

**Goal:** one command starts the web app, API, database and email inbox on the Mac, with the full database and demo data loaded, and GitHub checks every change.

**Not in this phase:** login, real pages, seat holding, anything on AWS or Neon.

## Versions

Checked on 2026-12-23.

| Tool | Version | Note |
| --- | --- | --- |
| Node | 24 | Installed, and supported by Lambda until April 2028 |
| Package manager | npm workspaces | Installed, nothing extra to learn |
| TypeScript | **6.0, not 7** | typescript-eslint 8.77 only supports versions below 6.1 |
| PostgreSQL | 18 | Neon's default, so local and production match |
| Drizzle | 0.45 | 1.0 is still in beta |
| React, Vite, React Router | 19, 8, 8 | |
| Tailwind CSS | 4 | Theme in `apps/web/src/styles/theme.css` |
| Express, Zod | 5, 4 | |
| Vitest, ESLint | 5, 10 | |

Exact versions are locked in `package-lock.json`.

## Steps

### 1. Project setup

- npm workspaces: `apps/web`, `apps/api`, `packages/shared`, `db`
- Strict TypeScript, ESLint, Prettier, `.nvmrc`, `.gitignore`, `.env.example`
- Its own git repo, separate from the course app

**Check:** `npm run typecheck` and `npm run lint` pass.

### 2. Local services

- `docker-compose.yml` with PostgreSQL 18 and Mailpit (catches all email, sends none)
- Two databases: `packpass` for development, `packpass_test` for tests
- `npm run dev` starts the services, waits for the database, then runs the API and web app

**Check:** after `npm install` and copying `.env.example`, `npm run dev` works from a fresh clone.

### 3. Database schema

The 19 course tables plus `sessions`, as Drizzle schema files and SQL migrations. The two-step login tables wait until Phase 5, when they are used.

| MySQL version | PostgreSQL version | Why |
| --- | --- | --- |
| `DATETIME` in local time | `timestamptz` | Correct through clock changes |
| `ENUM` columns | Text with a `CHECK` rule | Easier to change later |
| `TINYINT(1)` | `boolean` | Real true and false |
| Email unique, ignoring capitals by default | Unique index on `lower(email)` | PostgreSQL treats capitals as different |
| No database rule for one ticket per seat | Unique index on `tickets(seat_id)` where status is not `cancelled` | Last defence against double selling |
| `created_by` on every table | Only where the app uses it | Other columns and the audit log already cover most cases |

Also: `CHECK` rules for prices of 0 or more, end time after start time, and an expiry time on every held seat. Foreign keys that are used in lookups get indexes, because PostgreSQL does not add them by itself.

**Check:** migrations build an empty database, and tests prove that a second active ticket for a seat and a duplicate email are both rejected.

### 4. Demo data

- Port the demo people, clubs, 41 buildings, events, seats and cover photos from the course app
- Dates are relative to today, so there are always upcoming events
- `npm run db:reset` rebuilds everything
- The seed and reset scripts refuse to run on any database that is not local, because the demo password is public

**Check:** resetting twice gives the same people, clubs and events.

### 5. API base

- Express app kept separate from the server start file, so tests and Lambda can use it
- Settings checked by Zod at startup, with a clear message if one is missing
- One error format: `{ error: { code, message, requestId } }`, with no internal details shown
- JSON logs with a request ID, and passwords, cookies and tokens removed
- Security headers, a request size limit and a clean shutdown
- `GET /api/health`: the API is running. It does not touch the database, so monitoring will not keep Neon awake
- `GET /api/health/db`: the database answers. Used after deployments
- One sample endpoint, `GET /api/venues`, to prove the path from database to screen

**Check:** tests cover both health checks, a 404, bad input, an unexpected error and the venues list.

### 6. Web base

- React app with routing, a "not found" page and an error screen
- Tailwind CSS, with the design tokens as its theme, and the Outfit font
- A small API client that uses the shared Zod types
- A temporary status page showing API health and the building list
- Vite forwards `/api` to the API, so the browser sees one address, as it will in production

**Check:** the page works at 390px and on desktop, including when the API is stopped.

### 7. Docker image for the API

- Multi-stage build on Node 24, ARM, running as a non-root user
- Includes AWS Lambda Web Adapter, so the same image runs on the Mac, Lambda or Fargate

**Check:** `npm run docker:check` builds the image, and the container answers `/api/health` and `/api/health/db`, does not run as root and stops cleanly.

### 8. GitHub checks

On every pull request:

1. Type check, lint and formatting
2. Tests against a real PostgreSQL 18
3. Check that migrations match the schema
4. Web build and Docker build, then call the container's health check
5. Secret scan and dependency audit

The main branch is protected: changes need a pull request and passing checks. Dependabot suggests updates once a week.

**Check:** a pull request with a deliberately broken test is blocked.

### 9. Notes

- `README.md`: setup, commands and structure
- `docs/decisions/`: short notes on Lambda, Neon, Drizzle and the seat rules

## Order and pull requests

| Pull request | Steps |
| --- | --- |
| 1. Project setup and checks | 1, 2 and the basic checks from 8 |
| 2. Database | 3, 4 |
| 3. API and web base | 5, 6 |
| 4. Docker and notes | 7, rest of 8, 9 |

Checks come first so that everything after them is tested. This splits the "one pull request per phase" rule in PLAN.md into four smaller ones that are easier to review.

## Done when

- [ ] A fresh clone runs with `npm install`, copying `.env.example`, and `npm run dev`
- [x] The status page shows data from PostgreSQL
- [x] The database itself rejects two active tickets for one seat
- [x] All GitHub checks pass on the main branch
- [x] No secrets are in the repo
- [x] Ahsan has tried it and approved Phase 2

## Needed from Ahsan

1. Approval to create a public GitHub repo named `packpass-cloud`
2. GitHub permission to push workflow files. The current login does not have it: `gh auth refresh -h github.com -s workflow`
