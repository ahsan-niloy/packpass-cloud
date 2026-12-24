import { sessions, users, type Db } from "@packpass/db";
import type { Account } from "@packpass/shared";
import { and, eq, sql } from "drizzle-orm";
import type { CookieOptions, Request, Response } from "express";
import { ApiError } from "./errors.ts";
import { readSettings } from "./settings.ts";
import { hashToken, newToken } from "./tokens.ts";

/** Login cookies and the sessions behind them. */
export function createSessions(db: Db, appUrl: string) {
  const secure = appUrl.startsWith("https:");
  // Browsers only accept a "__Host-" cookie over HTTPS and from this exact address.
  const cookieName = secure ? "__Host-packpass" : "packpass";
  const cookie: CookieOptions = { httpOnly: true, sameSite: "lax", path: "/", secure };

  /** Without an end date, the browser would forget the cookie when it closes. */
  const giveCookie = (res: Response, token: string, days: number) =>
    res.cookie(cookieName, token, { ...cookie, maxAge: days * 24 * 3600_000 });

  const daysFromNow = (days: number) => sql`now() + make_interval(days => ${days})`;

  function readCookie(req: Request): string | undefined {
    const start = `${cookieName}=`;
    const found = req.headers.cookie?.split(/; */).find((part) => part.startsWith(start));
    return found?.slice(start.length) || undefined;
  }

  async function removeSession(req: Request) {
    const token = readCookie(req);
    if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }

  async function end(req: Request, res: Response) {
    await removeSession(req);
    res.clearCookie(cookieName, cookie);
  }

  /**
   * Logs someone in on this browser. Returns false when the account changed after the password
   * was checked, for example because a password reset finished in between.
   */
  async function start(
    req: Request,
    res: Response,
    account: { id: number; passwordHash: string },
  ): Promise<boolean> {
    const token = newToken();
    const { login_days } = await readSettings(db);
    const started = await db.transaction(async (tx) => {
      // The lock makes a reset wait until this session exists, so that it is removed too.
      const [current] = await tx
        .select({ passwordHash: users.passwordHash, status: users.status })
        .from(users)
        .where(eq(users.id, account.id))
        .for("share");
      if (current?.status !== "active" || current.passwordHash !== account.passwordHash) {
        return false;
      }
      await tx.insert(sessions).values({
        userId: account.id,
        tokenHash: hashToken(token),
        expiresAt: daysFromNow(login_days),
      });
      return true;
    });
    if (!started) return false;
    await removeSession(req); // the session this browser had before
    giveCookie(res, token, login_days);
    return true;
  }

  /** The logged in person, or null for a guest. */
  async function currentUser(req: Request, res: Response): Promise<Account | null> {
    const token = readCookie(req);
    if (!token) return null;
    const [row] = await db
      .select({
        sessionId: sessions.id,
        stale: sql<boolean>`${sessions.lastSeenAt} < now() - interval '1 hour'`,
        id: users.id,
        name: users.name,
        displayName: users.displayName,
        email: users.email,
        role: users.role,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          eq(users.status, "active"),
          sql`${sessions.expiresAt} > now()`,
        ),
      );
    if (!row) return null;

    const { sessionId, stale, emailVerifiedAt, ...user } = row;
    // Each visit starts the count again, with at most one write an hour for each browser.
    if (stale) {
      const { login_days } = await readSettings(db);
      await db
        .update(sessions)
        .set({ lastSeenAt: sql`now()`, expiresAt: daysFromNow(login_days) })
        .where(eq(sessions.id, sessionId));
      giveCookie(res, token, login_days);
    }
    return { ...user, emailVerified: emailVerifiedAt !== null };
  }

  /** Use at the top of a route that needs a login. */
  async function requireUser(req: Request, res: Response): Promise<Account> {
    const user = await currentUser(req, res);
    if (!user) throw new ApiError(401, "login_required", "Log in to continue.");
    return user;
  }

  return { start, end, currentUser, requireUser };
}
