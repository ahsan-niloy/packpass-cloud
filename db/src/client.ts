import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.ts";

/** Opens a connection pool. Call `db.$client.end()` to close it. */
export function createDb(url: string) {
  return drizzle({ client: new pg.Pool({ connectionString: url }), schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof createDb>;
