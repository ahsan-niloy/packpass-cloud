# 3. Use Drizzle for the database code

Date: 2026-12-23
Status: accepted

## Situation

The API needs typed queries and a safe way to change tables over time. The seat rules also need exact control over the SQL.

## Decision

Describe the tables in `db/src/schema.ts` with Drizzle. Generate plain SQL migrations from it and keep them in the repo.

## Why

- Queries look like SQL, and TypeScript catches a wrong column name before the code runs.
- It supports `SELECT ... FOR UPDATE`, partial unique indexes and `CHECK` rules, which the seat rules depend on.
- It adds about 0.2 MB to the API bundle and has no separate engine to load, which helps Lambda start quickly.
- Migrations are SQL files that can be read and reviewed.

## What it costs us

- Drizzle is still below version 1.0, so an update may need code changes.
- Migrations only go forward. Undoing one means writing a new one.
- The schema and the migrations can drift apart, so GitHub checks that they match on every pull request.
