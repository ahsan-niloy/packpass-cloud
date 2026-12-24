import { createDb } from "./client.ts";
import { databaseUrl } from "./env.ts";
import { runMigrations } from "./migrate.ts";

const db = createDb(databaseUrl());
try {
  await runMigrations(db);
  console.log("The database is up to date.");
} finally {
  await db.$client.end();
}
