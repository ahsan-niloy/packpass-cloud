import { createDb } from "@packpass/db";
import { createApp } from "./app.ts";
import { readEnv } from "./core/env.ts";
import { createLogger } from "./core/logger.ts";
import { createMailer } from "./core/mailer.ts";

const env = readEnv(process.env);
const logger = createLogger(env.LOG_LEVEL);
const db = createDb(env.DATABASE_URL);

// Without this, a database restart would stop the API.
db.$client.on("error", (err) => logger.error({ err }, "lost a database connection"));

const app = createApp({
  db,
  logger,
  mailer: createMailer(env.SMTP_URL, env.MAIL_FROM),
  config: { appUrl: env.APP_URL, proxyHops: env.PROXY_HOPS, minAnswerMs: 1000 },
});
const server = app.listen(env.API_PORT, env.API_HOST, (error) => {
  if (error) throw error;
  logger.info(`API running at http://localhost:${env.API_PORT}/api/health`);
});

/** Lets running requests finish, then closes the database connections. */
function shutDown() {
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await db.$client.end();
    process.exit(0);
  });
}
process.once("SIGTERM", shutDown);
process.once("SIGINT", shutDown);
