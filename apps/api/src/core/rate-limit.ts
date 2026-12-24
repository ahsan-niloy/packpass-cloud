import { isIPv6 } from "node:net";
import { rateHits, type Db } from "@packpass/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { ApiError } from "./errors.ts";
import { hashToken } from "./tokens.ts";

export type Limit = { key: string; max: number; minutes: number };

/** Keys hold emails and IP addresses, so only a hash is stored. */
const bucketOf = (key: string) => hashToken(key);

/**
 * Counts one try against each limit, or refuses it. Returns a function that takes the try back.
 *
 * The try is saved before counting. Counting first would let many requests sent at the same
 * moment all see "none yet" and pass.
 */
export async function takeTry(db: Db, limits: Limit[]): Promise<() => Promise<void>> {
  const ids: number[] = [];
  const undo = async () => {
    if (ids.length > 0) await db.delete(rateHits).where(inArray(rateHits.id, ids));
  };
  for (const { key, max, minutes } of limits) {
    const bucket = bucketOf(key);
    const [hit] = await db.insert(rateHits).values({ bucket }).returning({ id: rateHits.id });
    ids.push(hit!.id);

    const recent = sql`${rateHits.createdAt} > now() - make_interval(mins => ${minutes})`;
    const [row] = await db
      .select({
        count: sql<number>`count(*)::int`,
        wait: sql<number>`ceil(extract(epoch from min(${rateHits.createdAt}) + make_interval(mins => ${minutes}) - now()))::int`,
      })
      .from(rateHits)
      .where(and(eq(rateHits.bucket, bucket), recent));
    if (row!.count > max) {
      // Refused tries do not count, so trying again does not make the wait longer.
      await undo();
      throw new ApiError(429, "too_many_tries", "Too many tries. Wait a few minutes.", {
        retryAfter: Math.max(1, row!.wait),
      });
    }
  }
  return undo;
}

export async function clearTries(db: Db, key: string) {
  await db.delete(rateHits).where(eq(rateHits.bucket, bucketOf(key)));
}

/** The part of an IP address that belongs to one visitor. With IPv6 that is the first half. */
export function visitorAddress(ip = "unknown"): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (!isIPv6(ip)) return ip;
  const [start = "", end] = ip.toLowerCase().split("::");
  const first = start ? start.split(":") : [];
  const last = end ? end.split(":") : [];
  const zeros = end === undefined ? 0 : Math.max(0, 8 - first.length - last.length);
  const groups = [...first, ...Array<string>(zeros).fill("0"), ...last];
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}
