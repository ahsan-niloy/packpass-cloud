import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createDb, type Db } from "@packpass/db";
import { rebuild, seed } from "@packpass/db/testing";
import { errorSchema, healthSchema, venueListSchema } from "@packpass/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { readEnv } from "./core/env.ts";
import { createLogger } from "./core/logger.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is missing. Copy .env.example to .env first.");

const logs: string[] = [];
const logger = createLogger("info", { write: (line) => void logs.push(line) });
const servers: Server[] = [];
let db: Db;
let brokenDb: Db;
let api: string;
let brokenApi: string;

async function start(database: Db) {
  const server = createApp({ db: database, logger }).listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

beforeAll(async () => {
  db = createDb(url);
  await rebuild(db, url);
  await seed(db, url);
  brokenDb = createDb("postgresql://user:hidden-password@127.0.0.1:1/nothing");
  [api, brokenApi] = await Promise.all([start(db), start(brokenDb)]);
});

afterAll(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  await Promise.all([db.$client.end(), brokenDb.$client.end()]);
});

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const { error } = errorSchema.parse(await response.json());
  expect(error.code).toBe(code);
  expect(error.requestId).toBe(response.headers.get("x-request-id"));
  return error;
}

test("the health check works without a database", async () => {
  const response = await fetch(`${brokenApi}/health`);
  expect(response.status).toBe(200);
  healthSchema.parse(await response.json());
});

test("the database check reports both states", async () => {
  expect((await fetch(`${api}/health/db`)).status).toBe(200);
  await expectError(await fetch(`${brokenApi}/health/db`), 503, "database_unavailable");
});

test("venues lists every building by name", async () => {
  const response = await fetch(`${api}/venues`);
  expect(response.status).toBe(200);
  const { venues } = venueListSchema.parse(await response.json());
  expect(venues).toHaveLength(41);
  expect(venues.find((venue) => venue.mapKey === "library")).toMatchObject({
    name: "Library",
    rooms: 6,
    capacity: 200,
    isOpen: true,
  });
});

test("an unknown address is a 404", async () => {
  await expectError(await fetch(`${api}/nothing-here`), 404, "not_found");
});

test("unreadable and oversized input is refused", async () => {
  const post = (body: string) =>
    fetch(`${api}/venues`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  await expectError(await post("{not json"), 400, "invalid_request");
  await expectError(await post(JSON.stringify("x".repeat(200_000))), 413, "too_large");
});

test("an unexpected error is logged, and its details stay hidden", async () => {
  const response = await fetch(`${brokenApi}/venues`);
  const { message, requestId } = await expectError(response, 500, "internal_error");
  expect(message).toBe("Something went wrong. Please try again.");
  const line = logs.find((log) => log.includes(requestId) && log.includes("request failed"));
  expect(line).toContain("ECONNREFUSED");
});

test("responses carry security headers", async () => {
  const { headers } = await fetch(`${api}/health`);
  expect(headers.get("x-content-type-options")).toBe("nosniff");
  expect(headers.get("x-powered-by")).toBeNull();
  expect(headers.get("cache-control")).toBe("no-store");
});

test("logs never hold passwords, tokens or query values", async () => {
  logs.length = 0;
  await fetch(`${api}/health?token=secret-link`, { headers: { Cookie: "session=secret-cookie" } });
  logger.info({ user: { password: "secret-password" }, token: "secret-token" }, "careless");
  const copy = db.execute(
    // Fails because the email exists. PostgreSQL's own message would repeat the email.
    `insert into users (name, email, password_hash) values ('A', 'alex@example.com', 'secret-hash')`,
  );
  await copy.catch((err: unknown) => logger.error({ err }, "failed"));
  await expect.poll(() => logs.join("")).toContain('"path":"/api/health"');
  expect(logs.join("")).toContain("users_email_unique");
  expect(logs.join("")).not.toMatch(/secret-(link|cookie|password|token)/);
  expect(logs.join("")).not.toContain("Key (");
});

test("missing settings are named, and their values are not shown", () => {
  expect(() => readEnv({})).toThrow("DATABASE_URL: is missing");
  expect(() => readEnv({ DATABASE_URL: "secret-value" })).toThrow("DATABASE_URL: is not valid");
  expect(() => readEnv({ DATABASE_URL: "secret-value" })).not.toThrow("secret-value");
  expect(readEnv({ DATABASE_URL: "postgresql://localhost/packpass" }).API_PORT).toBe(3001);
  // Must stay private to this computer unless a setting says otherwise.
  expect(readEnv({ DATABASE_URL: "postgresql://localhost/packpass" }).API_HOST).toBe("127.0.0.1");
});
