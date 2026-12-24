import type { RequestHandler } from "express";
import { ApiError } from "./errors.ts";

const READ_ONLY = ["GET", "HEAD", "OPTIONS"];

/**
 * Stops other websites from sending changes with a visitor's cookie. Browsers add these headers
 * by themselves, and a website cannot fake them. Requests without both do not come from a browser.
 */
export function sameSiteOnly(appUrl: string): RequestHandler {
  return (req, _res, next) => {
    if (READ_ONLY.includes(req.method)) return next();
    const site = req.get("sec-fetch-site");
    const origin = req.get("origin");
    const allowed = site
      ? site === "same-origin" || site === "none"
      : origin === undefined || origin === appUrl;
    if (!allowed) {
      throw new ApiError(403, "wrong_origin", "Open PackPass itself and try again.");
    }
    next();
  };
}
