import { adminSettings, rateHits, sessions, users, userTokens, type Db } from "@packpass/db";
import { DEMO_PASSWORD } from "@packpass/db/testing";
import { errorSchema, sessionSchema } from "@packpass/shared";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanUp, createLinkToken, resetPassword } from "./core/accounts.ts";
import { visitorAddress } from "./core/rate-limit.ts";
import { browser, demoDatabase, startApi, type TestApi } from "./testing.ts";

const ALEX = { email: "alex@example.com", password: DEMO_PASSWORD };
const NEW_PASSWORD = "Different2027";

let db: Db;
let api: TestApi;

beforeAll(async () => {
  db = await demoDatabase();
  api = await startApi(db, undefined, { proxyHops: 1 });
});
afterAll(async () => {
  await api.close();
  await db.$client.end();
});
beforeEach(async () => {
  await db.delete(rateHits);
  api.mails.length = 0;
  api.logs.length = 0;
});

const open = () => browser(api.url);

async function problem(response: Response) {
  const { error } = errorSchema.parse(await response.json());
  return { status: response.status, code: error.code, fields: error.fields };
}
async function whoIs(client: ReturnType<typeof open>) {
  return sessionSchema.parse(await (await client.get("/auth/me")).json()).user;
}
async function logIn(details = ALEX) {
  const client = open();
  expect((await client.post("/auth/login", details)).status).toBe(200);
  return client;
}
const tokenIn = (text: string) => /token=([\w-]+)/.exec(text)![1]!;

const signUp = (email: string) => ({
  name: "New Person",
  email,
  password: "Welcome2026",
  agree: true,
});

const setSetting = (key: string, value: string) =>
  db.update(adminSettings).set({ settingValue: value }).where(eq(adminSettings.settingKey, key));

describe("sign up", () => {
  test("creates an account that the emailed link confirms, once", async () => {
    const client = open();
    const response = await client.post("/auth/register", signUp("  New.Person@Example.com "));
    expect(response.status).toBe(202);
    expect(api.mails).toHaveLength(1);
    expect(api.mails[0]!.to).toBe("new.person@example.com");
    expect(api.mails[0]!.text).toContain("http://localhost:5173/verify-email?token=");

    await client.post("/auth/login", { email: "NEW.person@example.com", password: "Welcome2026" });
    expect(await whoIs(client)).toMatchObject({
      name: "New Person",
      role: "user",
      emailVerified: false,
    });

    const token = tokenIn(api.mails[0]!.text);
    expect((await open().post("/auth/verify-email", { token })).status).toBe(200);
    expect(await whoIs(client)).toMatchObject({ emailVerified: true });
    expect(await problem(await open().post("/auth/verify-email", { token }))).toMatchObject({
      status: 400,
      code: "link_expired",
    });
  });

  test("answers the same for an email that has an account, and changes nothing", async () => {
    const [before] = await db.select().from(users).where(eq(users.email, ALEX.email));
    const known = await open().post("/auth/register", signUp("ALEX@example.com"));
    const unknown = await open().post("/auth/register", signUp("someone@example.com"));
    expect(known.status).toBe(unknown.status);
    expect(await known.json()).toEqual(await unknown.json());
    expect(api.mails[0]!.subject).toBe("You already have a PackPass account");
    expect(api.mails[0]!.text).not.toContain("token=");
    expect((await db.select().from(users).where(eq(users.email, ALEX.email)))[0]).toEqual(before);
  });

  test("two sign ups at the same moment make one account", async () => {
    const answers = await Promise.all(
      [1, 2].map(() => open().post("/auth/register", signUp("twins@example.com"))),
    );
    expect(answers.map((answer) => answer.status)).toEqual([202, 202]);
    expect(await db.$count(users, eq(users.email, "twins@example.com"))).toBe(1);
  });

  test("names every field that needs fixing", async () => {
    const { status, code, fields } = await problem(
      await open().post("/auth/register", { name: "A", email: "nope", password: "short" }),
    );
    expect({ status, code }).toEqual({ status: 400, code: "invalid_input" });
    expect(Object.keys(fields!).sort()).toEqual(["agree", "email", "name", "password"]);
    expect((await problem(await open().post("/auth/register", null))).status).toBe(400);
    const nul = { ...signUp("nul@example.com"), name: "Bad\0name" };
    expect((await problem(await open().post("/auth/register", nul))).fields).toHaveProperty("name");
  });

  test("cannot be used to become an admin", async () => {
    await open().post("/auth/register", { ...signUp("sneaky@example.com"), role: "admin" });
    const [user] = await db.select().from(users).where(eq(users.email, "sneaky@example.com"));
    expect(user!.role).toBe("user");
  });

  test("follows the admin settings", async () => {
    await setSetting("password_min", "20");
    const short = await open().post("/auth/register", signUp("length@example.com"));
    expect((await problem(short)).fields).toEqual({ password: "Use at least 20 characters." });
    await setSetting("password_min", "10");

    await setSetting("allow_signups", "0");
    const closed = await open().post("/auth/register", signUp("closed@example.com"));
    expect((await problem(closed)).code).toBe("signups_closed");
    await setSetting("allow_signups", "1");
  });
});

describe("login", () => {
  test("sets a cookie that scripts and other websites cannot use", async () => {
    const response = await open().post("/auth/login", ALEX);
    expect(response.headers.getSetCookie()).toHaveLength(1);
    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toMatch(/^packpass=[\w-]{43};/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    const secure = await startApi(db, undefined, { appUrl: "https://packpass.example" });
    const [secureCookie] = (
      await browser(secure.url).post("/auth/login", ALEX)
    ).headers.getSetCookie();
    expect(secureCookie).toMatch(/^__Host-packpass=/);
    expect(secureCookie).toContain("Secure");
    expect(secureCookie).toContain("Path=/");
    expect(secureCookie).not.toContain("Domain");
    await secure.close();
  });

  test("the database holds only a hash of the cookie", async () => {
    const client = await logIn();
    const value = client.cookie().split("=")[1]!;
    const rows = await db.select().from(sessions);
    expect(JSON.stringify(rows)).not.toContain(value);
  });

  test("answers the same for a wrong password and an unknown email", async () => {
    const wrong = await problem(await open().post("/auth/login", { ...ALEX, password: "Wrong" }));
    const unknown = await problem(
      await open().post("/auth/login", { email: "nobody@example.com", password: "Wrong" }),
    );
    expect(wrong).toEqual({ status: 401, code: "wrong_login", fields: undefined });
    expect(unknown).toEqual(wrong);
  });

  test("tells suspended people only after the right password", async () => {
    const zed = { email: "zed@example.com", password: DEMO_PASSWORD };
    expect((await problem(await open().post("/auth/login", zed))).code).toBe("account_suspended");
    const guess = await open().post("/auth/login", { ...zed, password: "Wrong" });
    expect((await problem(guess)).code).toBe("wrong_login");
  });

  test("logging in again on the same browser replaces the old session", async () => {
    const client = await logIn();
    const old = client.cookie();
    await client.post("/auth/login", ALEX);
    expect(client.cookie()).not.toBe(old);
    client.setCookie(old);
    expect(await whoIs(client)).toBeNull();
  });
});

describe("lockout and rate limits", () => {
  const wrong = { ...ALEX, password: "Wrong" };

  test("five wrong passwords pause the account, even for the right one", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await open().post("/auth/login", wrong)).status).toBe(401);
    }
    const locked = await open().post("/auth/login", ALEX);
    expect(locked.status).toBe(429);
    const seconds = Number(locked.headers.get("retry-after"));
    expect(seconds).toBeGreaterThan(14 * 60);
    expect(seconds).toBeLessThanOrEqual(15 * 60);

    await db.update(rateHits).set({ createdAt: sql`now() - interval '16 minutes'` });
    await logIn();
  });

  test("guesses sent at the same moment cannot pass the limit", async () => {
    const answers = await Promise.all(
      Array.from({ length: 15 }, () => open().post("/auth/login", wrong)),
    );
    const checked = answers.filter((answer) => answer.status === 401);
    expect(checked.length).toBeLessThanOrEqual(5);
    expect(answers.every((answer) => [401, 429].includes(answer.status))).toBe(true);
  });

  test("a right password clears the count", async () => {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++) await open().post("/auth/login", wrong);
      await logIn();
    }
    expect(await db.$count(rateHits)).toBe(8); // only the wrong ones, for the IP address
  });

  test("one address cannot try many accounts, and others are not affected", async () => {
    const guess = (i: number, ip: string) =>
      open().post(
        "/auth/login",
        { email: `person${i}@example.com`, password: "Wrong" },
        { "X-Forwarded-For": ip },
      );
    // The first address in the header is made up by the visitor, so it must be ignored.
    const answers = await Promise.all(
      Array.from({ length: 31 }, (_, i) => guess(i, `198.51.100.${i}, 203.0.113.9`)),
    );
    expect(answers.some((answer) => answer.status === 429)).toBe(true);
    expect((await guess(99, "203.0.113.10")).status).toBe(401);
  });

  test("nobody can fill an inbox with reset links", async () => {
    for (const status of [202, 202, 202, 429]) {
      const response = await open().post("/auth/forgot-password", { email: ALEX.email });
      expect(response.status).toBe(status);
    }
    expect(api.mails).toHaveLength(3);
  });

  test("an IPv6 visitor is one visitor, whatever the last half says", () => {
    expect(visitorAddress("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2");
    expect(visitorAddress("2001:0DB8:0001:0002:ffff:1:2:3")).toBe("2001:db8:1:2");
    expect(visitorAddress("2001:db8::1")).toBe("2001:db8:0:0");
    expect(visitorAddress("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(visitorAddress("203.0.113.9")).toBe("203.0.113.9");
  });
});

describe("sessions", () => {
  test("logout ends the session on the server too", async () => {
    const client = await logIn();
    const cookie = client.cookie();
    expect((await client.post("/auth/logout")).status).toBe(200);
    expect(client.cookie()).toBe("");
    client.setCookie(cookie);
    expect(await whoIs(client)).toBeNull();
  });

  test("a made-up cookie is a guest", async () => {
    const client = open();
    client.setCookie("packpass=made-up");
    expect(await whoIs(client)).toBeNull();
    expect((await client.post("/auth/resend-verification")).status).toBe(401);
  });

  test("lasts 30 days after the last visit, and each visit starts the count again", async () => {
    const client = await logIn();
    const daysPass = (days: number) =>
      db.update(sessions).set({
        lastSeenAt: sql`${sessions.lastSeenAt} - make_interval(days => ${days})`,
        expiresAt: sql`${sessions.expiresAt} - make_interval(days => ${days})`,
      });
    for (let visit = 0; visit < 3; visit++) {
      await daysPass(29);
      const response = await client.get("/auth/me");
      expect(sessionSchema.parse(await response.json()).user).not.toBeNull();
      expect(response.headers.getSetCookie()[0]).toContain("Max-Age=2592000");
    }
    await daysPass(31);
    expect(await whoIs(client)).toBeNull();
  });

  test("survives closing the browser", async () => {
    const response = await open().post("/auth/login", ALEX);
    expect(response.headers.getSetCookie()[0]).toContain("Max-Age=2592000");
  });

  test("ends at once when the account is suspended", async () => {
    const client = await logIn();
    const status = (value: "active" | "suspended") =>
      db.update(users).set({ status: value }).where(eq(users.email, ALEX.email));
    await status("suspended");
    expect(await whoIs(client)).toBeNull();
    await status("active");
  });
});

describe("password reset", () => {
  test("sets a new password, once, and logs out every device", async () => {
    const mia = { email: "mia@example.com", password: DEMO_PASSWORD };
    const phone = await logIn(mia);
    for (let i = 0; i < 5; i++) await open().post("/auth/login", { ...mia, password: "Wrong" });

    await open().post("/auth/forgot-password", { email: "MIA@example.com" });
    const token = tokenIn(api.mails[0]!.text);
    const reset = { token, password: NEW_PASSWORD };
    const weak = await open().post("/auth/reset-password", { token, password: "weak" });
    expect((await problem(weak)).fields).toHaveProperty("password"); // the link still works
    expect((await open().post("/auth/reset-password", reset)).status).toBe(200);

    expect(await whoIs(phone)).toBeNull();
    await logIn({ ...mia, password: NEW_PASSWORD }); // also proves that the pause is lifted
    expect((await open().post("/auth/login", mia)).status).toBe(401);
    expect((await problem(await open().post("/auth/reset-password", reset))).code).toBe(
      "link_expired",
    );
  });

  test("answers the same for unknown and suspended accounts, without an email", async () => {
    for (const email of ["nobody@example.com", "zed@example.com"]) {
      const response = await open().post("/auth/forgot-password", { email });
      expect(response.status).toBe(202);
      expect(await response.json()).toEqual({ status: "ok" });
    }
    expect(api.mails).toHaveLength(0);
  });

  test("only the newest link works, and not after it expires", async () => {
    const [ava] = await db.select().from(users).where(eq(users.email, "ava@example.com"));
    const first = await createLinkToken(db, ava!.id, "reset");
    const second = await createLinkToken(db, ava!.id, "reset");
    const attempt = async (token: string) =>
      (await open().post("/auth/reset-password", { token, password: NEW_PASSWORD })).status;
    expect(await attempt(first)).toBe(400);
    await db.update(userTokens).set({ expiresAt: sql`now()` });
    expect(await attempt(second)).toBe(400);
  });

  test("a confirmation link cannot reset a password", async () => {
    const [ava] = await db.select().from(users).where(eq(users.email, "ava@example.com"));
    const token = await createLinkToken(db, ava!.id, "verify");
    const response = await open().post("/auth/reset-password", { token, password: NEW_PASSWORD });
    expect(response.status).toBe(400);
  });

  test("one link used twice at the same moment works once", async () => {
    const [liam] = await db.select().from(users).where(eq(users.email, "liam@example.com"));
    const token = await createLinkToken(db, liam!.id, "reset");
    const results = await Promise.all([1, 2].map(() => resetPassword(db, token, NEW_PASSWORD)));
    expect(results.filter(Boolean)).toEqual(["liam@example.com"]);
  });
});

describe("email problems", () => {
  test("are logged without the address, and only shown to the owner", async () => {
    const send = vi.spyOn(api.mailer, "send").mockRejectedValue(new Error("Email was not sent"));
    const forgot = await open().post("/auth/forgot-password", { email: ALEX.email });
    expect(forgot.status).toBe(202);
    const nina = await logIn({ email: "nina@example.com", password: DEMO_PASSWORD });
    const resend = await nina.post("/auth/resend-verification");
    expect(await problem(resend)).toMatchObject({ status: 503, code: "email_failed" });
    expect(api.logs.join("")).toContain("Email was not sent");
    expect(api.logs.join("")).not.toContain("@example.com");
    send.mockRestore();

    expect((await nina.post("/auth/resend-verification")).status).toBe(200);
    expect(api.mails[0]!.to).toBe("nina@example.com");
  });
});

describe("other websites", () => {
  test("cannot send changes", async () => {
    const client = await logIn();
    const refused: Record<string, string>[] = [
      { "Sec-Fetch-Site": "cross-site" },
      { "Sec-Fetch-Site": "same-site" },
      { Origin: "https://evil.example" },
      { Origin: "null" },
    ];
    for (const headers of refused) {
      const response = await client.post("/auth/logout", {}, headers);
      expect(await problem(response)).toMatchObject({ status: 403, code: "wrong_origin" });
    }
    expect(await whoIs(client)).not.toBeNull();
  });

  test("our own pages can", async () => {
    const allowed: Record<string, string>[] = [
      { "Sec-Fetch-Site": "same-origin", Origin: "http://localhost:5173" },
      { Origin: "http://localhost:5173" },
    ];
    for (const headers of allowed) {
      expect((await open().post("/auth/login", ALEX, headers)).status).toBe(200);
    }
  });
});

test("answers that could reveal an account take a fixed time", async () => {
  const slow = await startApi(db, undefined, { minAnswerMs: 400 });
  const start = performance.now();
  await browser(slow.url).post("/auth/forgot-password", { email: "nobody@example.com" });
  expect(performance.now() - start).toBeGreaterThanOrEqual(390);
  await slow.close();
});

test("cleaning up removes only old rows", async () => {
  const client = await logIn();
  await db
    .insert(rateHits)
    .values([
      { bucket: "new" },
      { bucket: "old", createdAt: new Date(Date.now() - 25 * 3600_000) },
    ]);
  await cleanUp(db);
  expect(await db.select({ bucket: rateHits.bucket }).from(rateHits)).toEqual([{ bucket: "new" }]);
  expect(await whoIs(client)).not.toBeNull();
});
