import { z } from "zod";

const envSchema = z.object({
  // Only this computer can connect by default. The Docker image sets 0.0.0.0.
  API_HOST: z.union([z.ipv4(), z.ipv6()]).default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).default("info"),
});

export type Env = z.infer<typeof envSchema>;

/** Checks the settings before anything starts. Never prints their values. */
export function readEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => {
    const name = String(issue.path[0]);
    return `  ${name}: ${source[name] === undefined ? "is missing" : "is not valid"}`;
  });
  throw new Error(`Check these settings (see .env.example):\n${problems.join("\n")}`);
}
