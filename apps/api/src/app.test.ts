import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { healthSchema } from "@packpass/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "./app.ts";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

test("the health check answers ok", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  expect(response.status).toBe(200);
  expect(healthSchema.parse(await response.json())).toEqual({ status: "ok" });
});
