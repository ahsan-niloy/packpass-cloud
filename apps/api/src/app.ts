import type { Db } from "@packpass/db";
import express from "express";
import helmet from "helmet";
import { sameSiteOnly } from "./core/csrf.ts";
import { errorHandler, notFound } from "./core/errors.ts";
import type { Logger } from "./core/logger.ts";
import type { Mailer } from "./core/mailer.ts";
import { requestLog } from "./core/request-log.ts";
import { authRoutes } from "./routes/auth.ts";
import { healthRoutes } from "./routes/health.ts";
import { venueRoutes } from "./routes/venues.ts";

export type Services = {
  db: Db;
  logger: Logger;
  mailer: Mailer;
  config: {
    appUrl: string;
    proxyHops: number;
    /** Answers that could reveal who has an account take at least this long. */
    minAnswerMs: number;
  };
};

/** Builds the API without starting it, so tests and Lambda can use it too. */
export function createApp(services: Services) {
  const { db, logger, config } = services;
  const app = express();
  app.set("trust proxy", config.proxyHops);

  app.use(requestLog(logger));
  app.use(helmet());
  app.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(sameSiteOnly(config.appUrl));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/health", healthRoutes(db));
  app.use("/api/auth", authRoutes(services));
  app.use("/api/venues", venueRoutes(db));

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
