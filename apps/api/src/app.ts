import express from "express";
import type { Health } from "@packpass/shared";

/** Builds the API without starting it, so tests and Lambda can use it too. */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  // Does not touch the database, so monitoring will not keep it awake.
  app.get("/api/health", (_req, res) => {
    const body: Health = { status: "ok" };
    res.json(body);
  });

  return app;
}
