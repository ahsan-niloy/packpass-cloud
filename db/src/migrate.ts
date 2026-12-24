import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { Db } from "./client.ts";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

export const runMigrations = (db: Db) => migrate(db, { migrationsFolder });

/** Stops unless the address is this computer. The demo password is public. */
export function assertLocal(url: string) {
  // Ask the driver where it would really connect, because "?host=" can override the address.
  const { host } = new pg.Client({ connectionString: url });
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Refusing to load demo data: "${host}" is not a local database.`);
  }
}

/** Deletes everything in a local database and builds the empty tables again. */
export async function rebuild(db: Db, url: string) {
  assertLocal(url);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema public cascade`);
  await db.execute(sql`create schema public`);
  await runMigrations(db);
}
