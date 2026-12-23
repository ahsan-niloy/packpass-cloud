import { createDb } from "./client.ts";
import { databaseUrl } from "./env.ts";
import { rebuild } from "./migrate.ts";
import { DEMO_PASSWORD, seed } from "./seed/seed.ts";

const url = databaseUrl();
const db = createDb(url);
try {
  await rebuild(db, url);
  await seed(db, url);
  console.log(
    `Demo data loaded. Log in as alex@example.com (student) or sana@example.com (admin).`,
  );
  console.log(`Password for every demo account: ${DEMO_PASSWORD}`);
} finally {
  await db.$client.end();
}
