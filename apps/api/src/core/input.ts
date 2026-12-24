import type { z } from "zod";
import { ApiError } from "./errors.ts";

/** Checks what someone sent. Every problem is reported at once, by field. */
export function readInput<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join(".") || "form"] ??= issue.message;
  }
  throw new ApiError(400, "invalid_input", "Some details need fixing.", { fields });
}
