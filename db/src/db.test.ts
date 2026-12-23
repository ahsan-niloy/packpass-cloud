import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createDb, type Db } from "./client.ts";
import { assertLocal, rebuild } from "./migrate.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import * as schema from "./schema.ts";
import { DEMO_PASSWORD, seed } from "./seed/seed.ts";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is missing. Copy .env.example to .env first.");

const { clubs, events, orders, seats, tickets, users, venues } = schema;
let db: Db;

beforeAll(async () => {
  db = createDb(url);
  await rebuild(db, url);
});
afterAll(() => db.$client.end());

/** The name of the database rule that stopped a change. */
async function brokenRule(change: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await change;
  } catch (error) {
    const cause = (error as Error).cause as { constraint?: string } | undefined;
    if (cause?.constraint) return cause.constraint;
    throw error;
  }
  return undefined;
}

/** What the demo data looks like, without ids, exact times or random codes. */
async function snapshot() {
  return {
    people: await db.select({ name: users.name, email: users.email }).from(users).orderBy(users.id),
    clubs: await db
      .select({ name: clubs.name, status: clubs.status })
      .from(clubs)
      .orderBy(clubs.id),
    venues: await db.select({ key: venues.mapKey }).from(venues).orderBy(venues.id),
    events: await db
      .select({ title: events.title, status: events.status, photo: events.photo })
      .from(events)
      .orderBy(events.id),
    sold: await db
      .select({ event: seats.eventId, row: seats.rowLabel, number: seats.seatNumber })
      .from(seats)
      .where(eq(seats.status, "sold"))
      .orderBy(seats.id),
  };
}

test("migrations create every table and the admin settings", async () => {
  const expected = Object.values(schema)
    .filter((value) => is(value, PgTable))
    .map((table) => getTableName(table));
  const { rows } = await db.execute<{ name: string }>(
    sql`select table_name as name from information_schema.tables where table_schema = 'public'`,
  );
  expect(rows.map((row) => row.name).sort()).toEqual(expected.sort());
  expect(expected).toHaveLength(20);
  expect(await db.$count(schema.adminSettings)).toBe(10);
});

describe("demo data", () => {
  test("is the same after a second reset", async () => {
    await seed(db, url);
    const first = await snapshot();
    await rebuild(db, url);
    await seed(db, url);
    expect(await snapshot()).toEqual(first);
    expect(first.people).toHaveLength(12);
    expect(first.clubs).toHaveLength(8);
    expect(first.venues).toHaveLength(41);
    expect(first.events).toHaveLength(11);
  });

  test("has upcoming events at the right local time", async () => {
    const upcoming = await db.$count(
      events,
      sql`${events.status} = 'published' and ${events.startsAt} > now()`,
    );
    expect(upcoming).toBeGreaterThanOrEqual(5);
    const [night] = await db
      .select({
        time: sql`to_char(${events.startsAt} at time zone 'America/Vancouver', 'HH24:MI')`,
      })
      .from(events)
      .where(eq(events.title, "Bangladesh Club cultural night"));
    expect(night?.time).toBe("18:30");
  });

  test("sold seats and active tickets match", async () => {
    const sold = await db.$count(seats, eq(seats.status, "sold"));
    expect(sold).toBe(await db.$count(tickets));
    expect(sold).toBeGreaterThan(0);
  });

  test("lets people log in with the demo password", async () => {
    const [alex] = await db.select().from(users).where(eq(users.email, "alex@example.com"));
    expect(await verifyPassword(DEMO_PASSWORD, alex!.passwordHash)).toBe(true);
    expect(await verifyPassword("wrong", alex!.passwordHash)).toBe(false);
  });
});

describe("rules the database enforces by itself", () => {
  const copyOf = async () => {
    const [ticket] = await db.select().from(tickets).where(eq(tickets.status, "valid")).limit(1);
    const { orderId, eventId, userId, seatId, priceCents, feeCents } = ticket!;
    return {
      original: ticket!,
      copy: {
        orderId,
        eventId,
        userId,
        seatId,
        priceCents,
        feeCents,
        token: "second-token",
        code: "PP-TEST-TEST",
      },
    };
  };

  test("a seat cannot have two active tickets", async () => {
    const { copy } = await copyOf();
    expect(await brokenRule(db.insert(tickets).values(copy))).toBe("tickets_one_active_per_seat");
  });

  test("a seat can be sold again after its ticket is cancelled", async () => {
    const { original, copy } = await copyOf();
    await db
      .update(tickets)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(tickets.id, original.id));
    expect(await brokenRule(db.insert(tickets).values(copy))).toBeUndefined();
    // Bringing the old ticket back would sell the seat twice.
    expect(
      await brokenRule(
        db.update(tickets).set({ status: "valid" }).where(eq(tickets.id, original.id)),
      ),
    ).toBe("tickets_one_active_per_seat");
  });

  test("a ticket cannot use a seat from another event", async () => {
    const { copy } = await copyOf();
    const [other] = await db
      .select()
      .from(seats)
      .where(sql`${seats.eventId} <> ${copy.eventId} and ${seats.status} = 'free'`)
      .limit(1);
    expect(
      await brokenRule(
        db.insert(tickets).values({ ...copy, seatId: other!.id, token: "x", code: "x" }),
      ),
    ).toBe("tickets_seat_event_fk");
  });

  test("an email can be used once, whatever its capitals", async () => {
    const change = db
      .insert(users)
      .values({ name: "Copy", email: "ALEX@example.com", passwordHash: "x" });
    expect(await brokenRule(change)).toBe("users_email_unique");
  });

  test("a held seat needs an expiry time", async () => {
    const change = db.update(seats).set({ status: "held" }).where(eq(seats.status, "free"));
    expect(await brokenRule(change)).toBe("seats_hold_check");
  });

  test("an event ends after it starts", async () => {
    const change = db.update(events).set({ endsAt: sql`${events.startsAt}` });
    expect(await brokenRule(change)).toBe("events_time_check");
  });

  test("totals cannot be negative", async () => {
    expect(await brokenRule(db.update(orders).set({ totalCents: -1 }))).toBe("orders_total_check");
  });
});

test("demo data refuses databases on other computers", () => {
  expect(() => assertLocal(url)).not.toThrow();
  expect(() => assertLocal("postgresql://u:p@db.example.com/packpass")).toThrow("not a local");
  expect(() => assertLocal("postgresql://u:p@localhost/packpass?host=db.example.com")).toThrow(
    "not a local",
  );
});

test("the same password gets a different hash each time", async () => {
  expect(await hashPassword("one")).not.toBe(await hashPassword("one"));
});
