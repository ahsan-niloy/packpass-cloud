import { createHash, randomBytes, randomInt } from "node:crypto";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { Db } from "../client.ts";
import { assertLocal } from "../migrate.ts";
import { hashPassword } from "../password.ts";
import * as t from "../schema.ts";
import { EVENTS, type DemoEvent } from "./events.ts";
import { clubList, people, type ClubKey, type PersonKey } from "./people.ts";
import { VENUES } from "./venues.ts";

export const DEMO_PASSWORD = "Packpass2026";
const SERVICE_FEE_CENTS = 200;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Times are worked out by PostgreSQL, so "6:30 pm" means Kamloops time on any computer.
const fromNow = (hours: number) => sql`now() + make_interval(secs => ${hours * 3600})`;
const daysAgo = (days: number) => fromNow(days * -24);
const localTime = (day: number, time: string) =>
  sql`((now() at time zone 'America/Vancouver')::date + ${day}::int + ${time}::time) at time zone 'America/Vancouver'`;

const email = (key: PersonKey) => `${key}@example.com`;

function ticketCode() {
  const letters = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const pick = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  return `PP-${pick()}-${pick()}`;
}

/** Finds an id that must exist, so a typo in the demo data fails clearly. */
function idFor<K>(ids: Map<K, number>, key: K): number {
  const id = ids.get(key);
  if (id === undefined) throw new Error(`Demo data refers to "${String(key)}", which is missing.`);
  return id;
}

/** Loads the demo data into an empty local database. */
export async function seed(db: Db, url: string) {
  assertLocal(url);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  await db.transaction(async (tx) => {
    const userIds = await addPeople(tx, passwordHash);
    const venueIds = await addVenues(tx);
    const clubIds = await addClubs(tx, userIds);
    const eventIds = new Map<string, number>();
    for (const event of EVENTS) {
      eventIds.set(event.key, await addEvent(tx, event, userIds, clubIds, venueIds));
    }
    await addSales(tx, userIds, eventIds);
    await addActivity(tx, userIds, clubIds, eventIds);
  });
}

async function addPeople(tx: Tx, passwordHash: string) {
  const rows = await tx
    .insert(t.users)
    .values(
      people.map(([key, person], i) => ({
        name: person.name,
        displayName: person.displayName,
        email: email(key),
        passwordHash,
        role: person.role ?? ("user" as const),
        status: person.status ?? ("active" as const),
        interests: key === "alex" ? (["academic", "common"] as const).slice() : [],
        emailVerifiedAt: person.unverified ? null : daysAgo(30),
        createdAt: daysAgo(90 - i * 5),
      })),
    )
    .returning({ id: t.users.id, email: t.users.email });
  const byEmail = new Map(rows.map((row) => [row.email, row.id]));
  return new Map(people.map(([key]) => [key, idFor(byEmail, email(key))]));
}

async function addVenues(tx: Tx) {
  const rows = await tx
    .insert(t.venues)
    .values(
      VENUES.map(([mapKey, name, rooms, capacity, isOpen]) => ({
        mapKey,
        name,
        rooms,
        capacity,
        isOpen,
      })),
    )
    .returning({ id: t.venues.id, mapKey: t.venues.mapKey });
  return new Map(rows.map((row) => [row.mapKey, row.id]));
}

async function addClubs(tx: Tx, userIds: Map<PersonKey, number>) {
  const clubIds = new Map<ClubKey, number>();
  for (const [key, club] of clubList) {
    const [row] = await tx
      .insert(t.clubs)
      .values({
        name: club.name,
        slug: club.slug,
        category: club.category,
        tagline: club.tagline,
        about: `${club.tagline} New members are welcome at any event.`,
        contactEmail: `${club.slug.replaceAll("-", "")}@example.com`,
        instagram: key === "bangladesh" ? "bangladeshclub" : null,
        status: club.pending ? "pending" : "verified",
        createdAt: club.pending ? fromNow(-2) : daysAgo(200),
      })
      .returning({ id: t.clubs.id });
    clubIds.set(key, row!.id);
    const members = Object.entries(club.members) as [PersonKey, "owner" | "organizer" | "door"][];
    await tx.insert(t.clubMembers).values(
      members.map(([person, role]) => ({
        clubId: row!.id,
        userId: idFor(userIds, person),
        role,
      })),
    );
  }
  const following: ClubKey[] = ["bangladesh", "ai", "comedy"];
  await tx
    .insert(t.follows)
    .values(
      following.map((key) => ({ userId: idFor(userIds, "alex"), clubId: idFor(clubIds, key) })),
    );
  return clubIds;
}

async function addEvent(
  tx: Tx,
  event: DemoEvent,
  userIds: Map<PersonKey, number>,
  clubIds: Map<ClubKey, number>,
  venueIds: Map<string, number>,
) {
  const { start, tickets } = event;
  const startsAt: SQL =
    "day" in start ? localTime(start.day, start.time) : fromNow(start.hoursFromNow);
  const [row] = await tx
    .insert(t.events)
    .values({
      hostId: idFor(userIds, event.host),
      clubId: event.club ? idFor(clubIds, event.club) : null,
      venueId: idFor(venueIds, event.venue),
      room: event.room,
      title: event.title,
      summary: event.summary,
      description: event.description,
      category: event.category,
      startsAt,
      endsAt: sql`${startsAt} + make_interval(hours => ${event.hours ?? 2})`,
      isPaid: (tickets.cents ?? 0) > 0,
      isSeated: tickets.seated,
      status: event.status ?? "published",
      photo: `demo/${event.key}.jpg`,
    })
    .returning({ id: t.events.id });
  const eventId = row!.id;

  const addType = async (name: string, priceCents: number, quantity: number) => {
    const [type] = await tx
      .insert(t.ticketTypes)
      .values({ eventId, name, priceCents, quantity })
      .returning({ id: t.ticketTypes.id });
    return type!.id;
  };

  if (!tickets.seated) {
    const { name = "General admission", cents = 0, quantity } = tickets;
    const ticketTypeId = await addType(name, cents, quantity);
    await tx
      .insert(t.seats)
      .values(Array.from({ length: quantity }, () => ({ eventId, ticketTypeId })));
    return eventId;
  }

  const { rows, perRow, frontRows, frontCents, cents } = tickets;
  const frontType = await addType("Front rows", frontCents, frontRows * perRow);
  const standardType = await addType("Standard", cents, (rows - frontRows) * perRow);
  await tx.insert(t.seats).values(
    Array.from({ length: rows * perRow }, (_, i) => {
      const seatRow = Math.floor(i / perRow);
      const seatNumber = (i % perRow) + 1;
      return {
        eventId,
        ticketTypeId: seatRow < frontRows ? frontType : standardType,
        rowLabel: String.fromCharCode(65 + seatRow),
        seatNumber,
        // The two ends of the back row have step-free access.
        isAccessible: seatRow === rows - 1 && (seatNumber === 1 || seatNumber === perRow),
      };
    }),
  );
  return eventId;
}

async function addSales(tx: Tx, userIds: Map<PersonKey, number>, eventIds: Map<string, number>) {
  const sell = async (
    event: string,
    person: PersonKey,
    count: number,
    ago: number,
    row?: { label: string; numbers: number[] },
  ) => {
    const eventId = idFor(eventIds, event);
    const userId = idFor(userIds, person);
    const seats = await tx
      .select({ id: t.seats.id, priceCents: t.ticketTypes.priceCents })
      .from(t.seats)
      .innerJoin(t.ticketTypes, eq(t.ticketTypes.id, t.seats.ticketTypeId))
      .where(
        and(
          eq(t.seats.eventId, eventId),
          eq(t.seats.status, "free"),
          row && eq(t.seats.rowLabel, row.label),
          row && inArray(t.seats.seatNumber, row.numbers),
        ),
      )
      // A fixed mix, so sold seats are spread out but the same after every reset.
      .orderBy(asc(sql`md5(${t.seats.rowLabel} || ${t.seats.seatNumber})`), asc(t.seats.id))
      .limit(count);
    if (seats.length !== count) throw new Error(`Not enough free seats for "${event}".`);

    const priced = seats.map((seat) => ({
      ...seat,
      feeCents: seat.priceCents > 0 ? SERVICE_FEE_CENTS : 0,
    }));
    const createdAt = daysAgo(ago);
    const [order] = await tx
      .insert(t.orders)
      .values({
        userId,
        eventId,
        email: email(person),
        totalCents: priced.reduce((sum, seat) => sum + seat.priceCents + seat.feeCents, 0),
        createdAt,
      })
      .returning({ id: t.orders.id });
    await tx.insert(t.tickets).values(
      priced.map((seat) => ({
        orderId: order!.id,
        eventId,
        userId,
        seatId: seat.id,
        priceCents: seat.priceCents,
        feeCents: seat.feeCents,
        token: randomBytes(16).toString("hex"),
        code: ticketCode(),
        createdAt,
      })),
    );
    await tx
      .update(t.seats)
      .set({ status: "sold" })
      .where(
        inArray(
          t.seats.id,
          seats.map((seat) => seat.id),
        ),
      );
  };

  await sell("cultural-night", "alex", 2, 3, { label: "B", numbers: [4, 5] });
  // One sale a day for two weeks, slowly growing. Nobody goes over the 6 ticket limit.
  const buyers: PersonKey[] = ["sam", "jo", "mia", "liam", "rafi", "noah", "tola", "ava"];
  for (const [i, count] of [1, 1, 2, 1, 2, 2, 3, 2, 3, 3, 3, 3, 4, 4].entries()) {
    await sell("cultural-night", buyers[i % buyers.length]!, count, 13 - i);
  }
  await sell("open-mic", "alex", 1, 1);
  await sell("open-mic", "jo", 2, 0);
  await sell("chatbot", "sam", 3, 2);
  await sell("curling", "jo", 4, 2); // sold out
  await sell("welcome", "alex", 1, 62);
  await sell("welcome", "sam", 6, 61);
  await tx
    .update(t.tickets)
    .set({
      status: "used",
      checkedInAt: localTime(-60, "17:05"),
      checkedInBy: idFor(userIds, "rafi"),
    })
    .where(eq(t.tickets.eventId, idFor(eventIds, "welcome")));
}

/** A little activity in the other tables, so every page has something to show. */
async function addActivity(
  tx: Tx,
  userIds: Map<PersonKey, number>,
  clubIds: Map<ClubKey, number>,
  eventIds: Map<string, number>,
) {
  const alex = idFor(userIds, "alex");
  const adminId = idFor(userIds, "sana");
  const culture = idFor(eventIds, "cultural-night");

  await tx.insert(t.auditLog).values([
    { adminId, action: "Verified club", subject: "AI Club" },
    { adminId, action: "Suspended user", subject: "Zed Kane", note: "Spam reports" },
    { adminId, action: "Approved event", subject: "Open mic night" },
  ]);
  await tx.insert(t.savedEvents).values([
    { userId: alex, eventId: culture },
    { userId: alex, eventId: idFor(eventIds, "open-mic") },
  ]);
  await tx.insert(t.notifications).values([
    {
      userId: alex,
      type: "ticket",
      title: "Tickets confirmed",
      body: "Bangladesh Club cultural night, 2 tickets.",
      link: "/tickets",
    },
    {
      userId: alex,
      type: "new_event",
      title: "New from Bangladesh Club",
      body: "Bangladesh Club cultural night is coming up.",
      link: `/events/${culture}`,
    },
  ]);
  await tx
    .insert(t.clubInvites)
    .values({ clubId: idFor(clubIds, "bangladesh"), email: email("mia"), role: "door" });
  await tx.insert(t.reports).values({
    reporterId: idFor(userIds, "sam"),
    targetType: "event",
    targetId: idFor(eventIds, "welcome"),
    reason: "misleading",
    details: "The description does not match what happened.",
  });

  // Nina has not confirmed their email yet.
  const token = randomBytes(32).toString("hex");
  await tx.insert(t.userTokens).values({
    userId: idFor(userIds, "nina"),
    type: "verify",
    tokenHash: createHash("sha256").update(token).digest("hex"),
    expiresAt: fromNow(24),
  });
  await tx.insert(t.mailOutbox).values([
    {
      recipient: email("alex"),
      subject: "Your tickets: Bangladesh Club cultural night",
      body: "You are going. 2 tickets (test mode, no money moved).\nShow your QR code at the door.",
    },
    {
      recipient: email("nina"),
      subject: "Confirm your email for PackPass",
      body: `Open this link to confirm your email.\n\nhttp://localhost:5173/verify-email?token=${token}`,
    },
  ]);
}
