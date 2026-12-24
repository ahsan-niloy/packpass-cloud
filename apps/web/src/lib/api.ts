import { errorSchema } from "@packpass/shared";
import type { z } from "zod";

/** A failed request. The message is written for the person using the app. */
export class ApiError extends Error {
  readonly code: string;
  readonly requestId?: string;

  constructor(code: string, message: string, requestId?: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.requestId = requestId;
  }
}

const unavailable = () =>
  new ApiError("unavailable", "PackPass is not answering. Check your connection and try again.");

/** Reads from the API and checks that the answer has the expected shape. */
export async function apiGet<Schema extends z.ZodType>(
  path: `/${string}`,
  schema: Schema,
  signal?: AbortSignal,
): Promise<z.output<Schema>> {
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`/api${path}`, { signal });
    body = await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    // No connection, or an answer that did not come from our API.
    throw unavailable();
  }

  if (!response.ok) {
    const problem = errorSchema.safeParse(body);
    if (!problem.success) throw unavailable();
    const { code, message, requestId } = problem.data.error;
    throw new ApiError(code, message, requestId);
  }

  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError("unexpected_answer", "Something went wrong. Please refresh the page.");
  }
  return result.data;
}
