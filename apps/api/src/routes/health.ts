import type { Db } from "@packpass/db";
import type { Health } from "@packpass/shared";
import { sql } from "drizzle-orm";
import { Router } from "express";
import { ApiError } from "../core/errors.ts";

const ok: Health = { status: "ok" };

export function healthRoutes(db: Db) {
  const router = Router();

  // Does not touch the database, so monitoring will not keep it awake.
  router.get("/", (_req, res) => {
    res.json(ok);
  });

  // Used after deployments.
  router.get("/db", async (_req, res) => {
    try {
      await db.execute(sql`select 1`);
    } catch (cause) {
      const error = new ApiError(503, "database_unavailable", "The database is not answering.");
      error.cause = cause;
      throw error;
    }
    res.json(ok);
  });

  return router;
}
