import type { AddressInfo } from "node:net";
import { createDb, type Db } from "@packpass/db";
import { rebuild, seed } from "@packpass/db/testing";
import { createApp, type Services } from "./app.ts";
import { createLogger } from "./core/logger.ts";
import type { Mail } from "./core/mailer.ts";

/** Helpers for the API tests. Not part of the running app. */

export async function demoDatabase(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is missing. Copy .env.example to .env first.");
  const db = createDb(url);
  await rebuild(db, url);
  await seed(db, url);
  return db;
}

type Shared = { logs: string[]; logger: Services["logger"] };

/** Runs the API on a free port. Emails are collected in `mails` and never sent. */
export async function startApi(db: Db, shared?: Shared, config: Partial<Services["config"]> = {}) {
  const logs = shared?.logs ?? [];
  const logger = shared?.logger ?? createLogger("info", { write: (line) => void logs.push(line) });
  const mails: Mail[] = [];
  const mailer = { send: async (mail: Mail) => void mails.push(mail) };
  const app = createApp({
    db,
    logger,
    mailer,
    config: { appUrl: "http://localhost:5173", proxyHops: 0, minAnswerMs: 0, ...config },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`,
    logs,
    logger,
    mails,
    mailer,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
export type TestApi = Awaited<ReturnType<typeof startApi>>;

/** A browser: it keeps its cookie between requests. */
export function browser(url: string) {
  let cookie = "";
  const send = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${url}${path}`, {
      ...init,
      headers: { ...(cookie && { Cookie: cookie }), ...init.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(";")[0]!;
      cookie = pair.endsWith("=") ? "" : pair;
    }
    return response;
  };
  return {
    get: (path: string) => send(path),
    post: (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
      send(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    cookie: () => cookie,
    setCookie: (value: string) => void (cookie = value),
  };
}
