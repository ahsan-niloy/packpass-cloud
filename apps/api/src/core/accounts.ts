import { hashPassword, rateHits, sessions, users, userTokens, type Db } from "@packpass/db";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { hashToken, newToken } from "./tokens.ts";

type LinkType = "verify" | "reset";
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const LINK_MINUTES: Record<LinkType, number> = { verify: 24 * 60, reset: 30 };

export async function findByEmail(db: Db, email: string) {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      status: users.status,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.toLowerCase()));
  return user;
}

/** Returns the new account's id, or undefined when the email already has an account. */
export async function createAccount(
  db: Db,
  { name, email, password }: { name: string; email: string; password: string },
): Promise<number | undefined> {
  // Hashed for known emails too, so both cases take as long.
  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash })
    .onConflictDoNothing()
    .returning({ id: users.id });
  return user?.id;
}

/** Makes a one-time link token. Older links of the same type stop working. */
export async function createLinkToken(db: Db, userId: number, type: LinkType): Promise<string> {
  const token = newToken();
  await db.transaction(async (tx) => {
    // Two requests at once must not leave two working links.
    await lockUser(tx, userId);
    await cancelLinks(tx, userId, type);
    await tx.insert(userTokens).values({
      userId,
      type,
      tokenHash: hashToken(token),
      expiresAt: sql`now() + make_interval(mins => ${LINK_MINUTES[type]})`,
    });
  });
  return token;
}

/** Always taken before touching a person's links, so two requests cannot block each other. */
async function lockUser(tx: Tx, userId: number) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
}

async function cancelLinks(tx: Tx, userId: number, type: LinkType) {
  await tx
    .update(userTokens)
    .set({ usedAt: sql`now()` })
    .where(
      and(eq(userTokens.userId, userId), eq(userTokens.type, type), isNull(userTokens.usedAt)),
    );
}

const workingLink = (token: string, type: LinkType) =>
  and(
    eq(userTokens.tokenHash, hashToken(token)),
    eq(userTokens.type, type),
    isNull(userTokens.usedAt),
    gt(userTokens.expiresAt, sql`now()`),
  );

async function linkOwner(db: Db | Tx, token: string, type: LinkType) {
  const [link] = await db
    .select({ userId: userTokens.userId })
    .from(userTokens)
    .where(workingLink(token, type));
  return link?.userId;
}

/** Uses up a link. Returns whose it was, or undefined when it no longer works. */
async function useLink(tx: Tx, token: string, type: LinkType) {
  const owner = await linkOwner(tx, token, type);
  if (owner === undefined) return undefined;
  await lockUser(tx, owner);
  const [link] = await tx
    .update(userTokens)
    .set({ usedAt: sql`now()` })
    .where(workingLink(token, type))
    .returning({ userId: userTokens.userId });
  return link?.userId;
}

const verifiedNow = sql`coalesce(${users.emailVerifiedAt}, now())`;

/** Returns false when the link no longer works. */
export async function confirmEmail(db: Db, token: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const userId = await useLink(tx, token, "verify");
    if (userId === undefined) return false;
    await tx.update(users).set({ emailVerifiedAt: verifiedNow }).where(eq(users.id, userId));
    return true;
  });
}

/** Sets a new password and logs out every device. Returns the email, or undefined for a bad link. */
export async function resetPassword(db: Db, token: string, password: string) {
  // Hashing is slow on purpose, so check the link before and not only after.
  if ((await linkOwner(db, token, "reset")) === undefined) return undefined;
  const passwordHash = await hashPassword(password);

  return db.transaction(async (tx) => {
    const userId = await useLink(tx, token, "reset");
    if (userId === undefined) return undefined;
    const [user] = await tx
      .update(users)
      // They could open the email, so the address is theirs.
      .set({ passwordHash, passwordChangedAt: sql`now()`, emailVerifiedAt: verifiedNow })
      .where(eq(users.id, userId))
      .returning({ email: users.email });
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    return user!.email;
  });
}

/** Removes rows that no longer matter. Runs now and then, because nothing runs on a timer. */
export async function cleanUp(db: Db) {
  await db.delete(rateHits).where(sql`${rateHits.createdAt} < now() - interval '1 day'`);
  await db.delete(sessions).where(sql`${sessions.expiresAt} < now()`);
  await db.delete(userTokens).where(sql`${userTokens.expiresAt} < now() - interval '7 days'`);
}
