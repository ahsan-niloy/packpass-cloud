import { createDb, type Db } from "@packpass/db";
import { errorSchema, healthSchema, venueListSchema } from "@packpass/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { readEnv } from "./core/env.ts";
import { demoDatabase, startApi, type TestApi } from "./testing.ts";

const servers: TestApi[] = [];
let logs: string[];
let logger: TestApi["logger"];
let db: Db;
let brokenDb: Db;
let api: string;
let brokenApi: string;

beforeAll(async () => {
  db = await demoDatabase();
  brokenDb = createDb("postgresql://user:hidden-password@127.0.0.1:1/nothing");
  const working = await startApi(db);
  const broken = await startApi(brokenDb, working);
  servers.push(working, broken);
  ({ logs, logger, url: api } = working);
  brokenApi = broken.url;
});

afterAll(async () => {
  await Promise.all(servers.map((server) => server.close()));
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
  const settings = {
    DATABASE_URL: "postgresql://localhost/packpass",
    APP_URL: "https://packpass.example/",
    SMTP_URL: "smtp://localhost:1025",
    MAIL_FROM: "packpass@example.com",
  };
  expect(() => readEnv({})).toThrow("DATABASE_URL: is missing");
  const wrong = () => readEnv({ ...settings, DATABASE_URL: "secret-value" });
  expect(wrong).toThrow("DATABASE_URL: is not valid");
  expect(wrong).not.toThrow("secret-value");
  // Login cookies need https everywhere except on this computer.
  expect(() => readEnv({ ...settings, APP_URL: "http://packpass.example" })).toThrow("APP_URL");
  expect(readEnv({ ...settings, APP_URL: "http://localhost:5173" }).APP_URL).toBeTruthy();
  // Must stay private to this computer unless a setting says otherwise.
  expect(readEnv(settings)).toMatchObject({
    API_HOST: "127.0.0.1",
    API_PORT: 3001,
    APP_URL: "https://packpass.example",
    PROXY_HOPS: 0,
  });
});
