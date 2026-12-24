// Runs before `npm run dev`: applies new migrations, and loads the demo data the first time.
import { createDb } from "./client.ts";
import { databaseUrl } from "./env.ts";
import { assertLocal, runMigrations } from "./migrate.ts";
import { users } from "./schema.ts";
import { seed } from "./seed/seed.ts";

const url = databaseUrl();
assertLocal(url);
const db = createDb(url);
try {
  await runMigrations(db);
  if ((await db.$count(users)) === 0) {
    await seed(db, url);
    console.log("Demo data loaded.");
  }
} finally {
  await db.$client.end();
}
