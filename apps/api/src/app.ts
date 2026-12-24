import type { Db } from "@packpass/db";
import express from "express";
import helmet from "helmet";
import { errorHandler, notFound } from "./core/errors.ts";
import type { Logger } from "./core/logger.ts";
import { requestLog } from "./core/request-log.ts";
import { healthRoutes } from "./routes/health.ts";
import { venueRoutes } from "./routes/venues.ts";

/** Builds the API without starting it, so tests and Lambda can use it too. */
export function createApp({ db, logger }: { db: Db; logger: Logger }) {
  const app = express();

  app.use(requestLog(logger));
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/health", healthRoutes(db));
  app.use("/api/venues", venueRoutes(db));

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
