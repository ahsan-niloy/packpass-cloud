import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.ts";

/** Opens a connection pool. Call `db.$client.end()` to close it. */
export function createDb(url: string) {
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 });
  return drizzle({ client: pool, schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof createDb>;
