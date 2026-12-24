import { DrizzleQueryError } from "drizzle-orm";
import { pino, type DestinationStream } from "pino";

const SECRETS = ["password", "passwordHash", "token", "tokenHash", "cookie", "authorization"];

/**
 * What an error looks like in the logs. Database errors carry the values of the query,
 * such as emails and password hashes, so only the parts without values are kept.
 */
export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { message: "Something that is not an Error was thrown" };
  const frames = error.stack?.split("\n").filter((line) => line.startsWith("    at "));
  if (error instanceof DrizzleQueryError) {
    const cause = (error.cause ?? {}) as { message?: string; code?: string; constraint?: string };
    return {
      type: "DatabaseError",
      message: cause.code ? `Database error ${cause.code}` : "Database query failed",
      code: cause.code,
      constraint: cause.constraint,
      query: error.query,
      stack: frames,
    };
  }
  return { type: error.name, message: error.message, stack: frames };
}

export function createLogger(level: string, destination?: DestinationStream) {
  return pino(
    {
      level,
      base: null,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      serializers: { err: describeError },
      // A safety net. Request bodies and headers are never logged in the first place.
      redact: { paths: SECRETS.flatMap((name) => [name, `*.${name}`]), censor: "[removed]" },
    },
    destination,
  );
}

export type Logger = ReturnType<typeof createLogger>;
