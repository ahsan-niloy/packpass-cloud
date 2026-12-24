import type { ErrorBody } from "@packpass/shared";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";
import type { Logger } from "./logger.ts";

/** An error that is safe to show. Throw it from any route. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly retryAfter?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    // fields: what to fix in a form. retryAfter: seconds to wait.
    extra: { fields?: Record<string, string>; retryAfter?: number } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = extra.fields;
    this.retryAfter = extra.retryAfter;
  }
}

/** Express rejects unreadable request bodies with its own errors. */
function fromExpress(error: unknown): ApiError | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413) return new ApiError(413, "too_large", "That is too large to send.");
  if (typeof status === "number" && status >= 400 && status < 500) {
    return new ApiError(status, "invalid_request", "The request could not be read.");
  }
  return undefined;
}

function send(res: Response, { status, code, message, fields, retryAfter }: ApiError) {
  const body: ErrorBody = { error: { code, message, requestId: res.locals.requestId, fields } };
  if (retryAfter !== undefined) res.setHeader("Retry-After", retryAfter);
  res.status(status).json(body);
}

export const notFound: RequestHandler = () => {
  throw new ApiError(404, "not_found", "That does not exist.");
};

/** Turns every error into the same shape. Unexpected ones are logged, and hidden from the reader. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, _req, res, next) => {
    const known = error instanceof ApiError ? error : fromExpress(error);
    if (!known || known.status >= 500) {
      logger.error(
        { requestId: res.locals.requestId, err: known?.cause ?? error },
        "request failed",
      );
    }
    if (res.headersSent) return next(error);
    send(
      res,
      known ?? new ApiError(500, "internal_error", "Something went wrong. Please try again."),
    );
  };
}
