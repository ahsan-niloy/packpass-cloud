import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

// ---------- Allowed values ----------

export const CATEGORIES = [
  "academic",
  "athletic",
  "common",
  "ethnic",
  "political",
  "religious",
] as const;

// ---------- Helpers ----------

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const time = () => timestamp({ withTimezone: true });
const createdAt = () => time().notNull().defaultNow();

/** The column may only hold one of these values. */
const oneOf = (name: string, column: AnyPgColumn, values: readonly string[]) =>
  check(name, sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`);

const maxLength = (name: string, column: AnyPgColumn, length: number) =>
  check(name, sql`char_length(${column}) <= ${sql.raw(String(length))}`);

// ---------- Accounts ----------

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text().notNull(),
    displayName: text(),
    email: text().notNull(),
    passwordHash: text().notNull(),
    role: text({ enum: ["user", "admin"] })
      .notNull()
      .default("user"),
    status: text({ enum: ["active", "suspended"] })
      .notNull()
      .default("active"),
    bio: text(),
    interests: text({ enum: CATEGORIES })
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    notifyTickets: boolean().notNull().default(true),
    notifyClubs: boolean().notNull().default(true),
    showGoing: boolean().notNull().default(true), // appear in "Who is going"
    emailVerifiedAt: time(),
    passwordChangedAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(sql`lower(${t.email})`),
    oneOf("users_role_check", t.role, ["user", "admin"]),
    oneOf("users_status_check", t.status, ["active", "suspended"]),
    check(
      "users_interests_check",
      sql`${t.interests} <@ array[${sql.raw(CATEGORIES.map((c) => `'${c}'`).join(", "))}]::text[]`,
    ),
    maxLength("users_name_length", t.name, 100),
    maxLength("users_bio_length", t.bio, 300),
  ],
);

/** Logged in browsers. Only a hash of the cookie is stored. */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text().notNull().unique(),
    lastSeenAt: time().notNull().defaultNow(),
    expiresAt: time().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** One-time links for email confirmation and password reset. Only a hash is stored. */
export const userTokens = pgTable(
  "user_tokens",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text({ enum: ["verify", "reset"] }).notNull(),
    tokenHash: text().notNull().unique(),
    expiresAt: time().notNull(),
    usedAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    index("user_tokens_user_idx").on(t.userId),
    oneOf("user_tokens_type_check", t.type, ["verify", "reset"]),
  ],
);

// ---------- Clubs ----------

export const clubs = pgTable(
  "clubs",
  {
    id: id(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    category: text({ enum: CATEGORIES }).notNull(),
    tagline: text().notNull().default(""),
    about: text(),
    contactEmail: text(),
    instagram: text(),
    status: text({ enum: ["pending", "verified", "rejected", "suspended"] })
      .notNull()
      .default("pending"),
    reviewNote: text(),
    photo: text(),
    applicantId: integer().references(() => users.id, { onDelete: "set null" }),
    applicantRole: text(),
    listingUrl: text(),
    proofFile: text(), // private, admins only
    proofName: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("clubs_applicant_idx").on(t.applicantId),
    index("clubs_status_idx").on(t.status),
    oneOf("clubs_category_check", t.category, CATEGORIES),
    oneOf("clubs_status_check", t.status, ["pending", "verified", "rejected", "suspended"]),
    maxLength("clubs_name_length", t.name, 100),
    maxLength("clubs_tagline_length", t.tagline, 200),
  ],
);

export const clubMembers = pgTable(
  "club_members",
  {
    id: id(),
    clubId: integer()
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text({ enum: ["owner", "organizer", "door"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("club_members_club_user_unique").on(t.clubId, t.userId),
    index("club_members_user_idx").on(t.userId),
    oneOf("club_members_role_check", t.role, ["owner", "organizer", "door"]),
  ],
);

/** An owner invites an email address. The person accepts after logging in with it. */
export const clubInvites = pgTable(
  "club_invites",
  {
    id: id(),
    clubId: integer()
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    email: text().notNull(),
    role: text({ enum: ["organizer", "door"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("club_invites_club_email_unique").on(t.clubId, sql`lower(${t.email})`),
    index("club_invites_email_idx").on(sql`lower(${t.email})`),
    oneOf("club_invites_role_check", t.role, ["organizer", "door"]),
  ],
);

export const follows = pgTable(
  "follows",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clubId: integer()
      .notNull()
      .references(() => clubs.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("follows_user_club_unique").on(t.userId, t.clubId),
    index("follows_club_idx").on(t.clubId),
  ],
);

// ---------- Events ----------

/** Buildings. mapKey matches the building ids in the campus map drawing. */
export const venues = pgTable(
  "venues",
  {
    id: id(),
    mapKey: text().notNull().unique(),
    name: text().notNull(),
    rooms: integer().notNull().default(1),
    capacity: integer().notNull().default(100),
    isOpen: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    check("venues_rooms_check", sql`${t.rooms} >= 0`),
    check("venues_capacity_check", sql`${t.capacity} >= 0`),
  ],
);

export const events = pgTable(
  "events",
  {
    id: id(),
    hostId: integer()
      .notNull()
      .references(() => users.id),
    clubId: integer().references(() => clubs.id), // empty when hosted by an individual
    venueId: integer()
      .notNull()
      .references(() => venues.id),
    room: text(),
    title: text().notNull(),
    summary: text().notNull().default(""),
    description: text().notNull(),
    category: text({ enum: CATEGORIES }).notNull(),
    startsAt: time().notNull(),
    endsAt: time().notNull(),
    isPaid: boolean().notNull().default(false),
    isSeated: boolean().notNull().default(false),
    status: text({ enum: ["draft", "pending", "published", "rejected", "cancelled"] })
      .notNull()
      .default("draft"),
    reviewNote: text(),
    photo: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("events_listing_idx").on(t.status, t.startsAt),
    index("events_host_idx").on(t.hostId),
    index("events_club_idx").on(t.clubId),
    index("events_venue_idx").on(t.venueId),
    oneOf("events_category_check", t.category, CATEGORIES),
    oneOf("events_status_check", t.status, [
      "draft",
      "pending",
      "published",
      "rejected",
      "cancelled",
    ]),
    check("events_time_check", sql`${t.endsAt} > ${t.startsAt}`),
    maxLength("events_title_length", t.title, 80),
    maxLength("events_summary_length", t.summary, 160),
  ],
);

export const savedEvents = pgTable(
  "saved_events",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: integer()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("saved_events_user_event_unique").on(t.userId, t.eventId),
    index("saved_events_event_idx").on(t.eventId),
  ],
);

export const ticketTypes = pgTable(
  "ticket_types",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    name: text().notNull(),
    priceCents: integer().notNull().default(0), // without the service fee
    quantity: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("ticket_types_event_idx").on(t.eventId),
    check("ticket_types_price_check", sql`${t.priceCents} >= 0`),
    check("ticket_types_quantity_check", sql`${t.quantity} > 0`),
  ],
);

// ---------- Ticketing ----------

/** One row per place that can be sold. General admission places have no row or number. */
export const seats = pgTable(
  "seats",
  {
    id: id(),
    eventId: integer()
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    ticketTypeId: integer()
      .notNull()
      .references(() => ticketTypes.id, { onDelete: "cascade" }),
    rowLabel: text(),
    seatNumber: integer(),
    isAccessible: boolean().notNull().default(false),
    status: text({ enum: ["free", "held", "sold"] })
      .notNull()
      .default("free"),
    heldBy: integer().references(() => users.id, { onDelete: "set null" }),
    holdExpiresAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("seats_place_unique").on(t.eventId, t.rowLabel, t.seatNumber),
    // Lets tickets prove that their seat belongs to the same event.
    unique("seats_id_event_unique").on(t.id, t.eventId),
    index("seats_status_idx").on(t.eventId, t.status, t.holdExpiresAt),
    index("seats_type_idx").on(t.ticketTypeId, t.status),
    index("seats_held_by_idx").on(t.heldBy),
    oneOf("seats_status_check", t.status, ["free", "held", "sold"]),
    check("seats_place_check", sql`(${t.rowLabel} is null) = (${t.seatNumber} is null)`),
    // A held seat always has an expiry time, and no other seat does.
    check("seats_hold_check", sql`(${t.status} = 'held') = (${t.holdExpiresAt} is not null)`),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    email: text().notNull(),
    totalCents: integer().notNull(),
    status: text({ enum: ["paid", "cancelled"] })
      .notNull()
      .default("paid"),
    createdAt: createdAt(),
  },
  (t) => [
    index("orders_user_idx").on(t.userId),
    index("orders_event_idx").on(t.eventId),
    oneOf("orders_status_check", t.status, ["paid", "cancelled"]),
    check("orders_total_check", sql`${t.totalCents} >= 0`),
  ],
);

export const tickets = pgTable(
  "tickets",
  {
    id: id(),
    orderId: integer()
      .notNull()
      .references(() => orders.id),
    eventId: integer()
      .notNull()
      .references(() => events.id),
    userId: integer()
      .notNull()
      .references(() => users.id),
    seatId: integer().notNull(),
    priceCents: integer().notNull(),
    feeCents: integer().notNull(),
    token: text().notNull().unique(), // random 128 bits, inside the QR code
    code: text().notNull().unique(), // PP-XXXX-XXXX, typed at the door
    status: text({ enum: ["valid", "used", "cancelled"] })
      .notNull()
      .default("valid"),
    checkedInAt: time(),
    checkedInBy: integer().references(() => users.id),
    cancelledAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "tickets_seat_event_fk",
      columns: [t.seatId, t.eventId],
      foreignColumns: [seats.id, seats.eventId],
    }),
    // The last defence against selling a seat twice: one active ticket per seat.
    uniqueIndex("tickets_one_active_per_seat")
      .on(t.seatId)
      .where(sql`${t.status} <> 'cancelled'`),
    index("tickets_order_idx").on(t.orderId),
    index("tickets_event_idx").on(t.eventId, t.status),
    index("tickets_user_idx").on(t.userId),
    oneOf("tickets_status_check", t.status, ["valid", "used", "cancelled"]),
    check("tickets_price_check", sql`${t.priceCents} >= 0 and ${t.feeCents} >= 0`),
    check("tickets_used_check", sql`${t.status} <> 'used' or ${t.checkedInAt} is not null`),
  ],
);

// ---------- Messages ----------

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    link: text().notNull().default(""), // a page of this app, for example /tickets
    readAt: time(),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt)],
);

export const mailOutbox = pgTable("mail_outbox", {
  id: id(),
  recipient: text().notNull(),
  subject: text().notNull(),
  body: text().notNull(),
  createdAt: createdAt(),
});

// ---------- Safety and admin ----------

/** Events and clubs that people reported to the admins. */
export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: integer()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: text({ enum: ["event", "club"] }).notNull(),
    targetId: integer().notNull(),
    reason: text({ enum: ["misleading", "fake", "offensive", "spam", "other"] }).notNull(),
    details: text(),
    status: text({ enum: ["open", "dismissed", "actioned"] })
      .notNull()
      .default("open"),
    outcome: text(),
    resolvedAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    index("reports_target_idx").on(t.targetType, t.targetId, t.status),
    index("reports_reporter_idx").on(t.reporterId),
    oneOf("reports_target_type_check", t.targetType, ["event", "club"]),
    oneOf("reports_reason_check", t.reason, ["misleading", "fake", "offensive", "spam", "other"]),
    oneOf("reports_status_check", t.status, ["open", "dismissed", "actioned"]),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    adminId: integer()
      .notNull()
      .references(() => users.id),
    action: text().notNull(),
    subject: text().notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_admin_idx").on(t.adminId)],
);

/** Settings an admin can change. The rows are added by a migration, so every database has them. */
export const adminSettings = pgTable(
  "admin_settings",
  {
    id: id(),
    settingKey: text().notNull().unique(),
    label: text().notNull(),
    description: text().notNull().default(""),
    valueType: text({ enum: ["number", "switch"] })
      .notNull()
      .default("number"),
    settingValue: text().notNull(),
    minValue: integer(),
    maxValue: integer(),
    sortOrder: integer().notNull().default(0),
    updatedAt: time(),
    updatedBy: integer().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [oneOf("admin_settings_type_check", t.valueType, ["number", "switch"])],
);

/** Recent attempts, counted to slow down password guessing and spam. */
export const rateHits = pgTable(
  "rate_hits",
  {
    id: id(),
    bucket: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("rate_hits_bucket_idx").on(t.bucket, t.createdAt)],
);
