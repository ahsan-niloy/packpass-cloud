import type { CATEGORIES } from "../schema.ts";

type Person = {
  name: string;
  displayName?: string;
  role?: "admin";
  status?: "suspended";
  unverified?: true;
};

// Made-up people. The email is the key, for example alex@example.com.
export const PEOPLE = {
  alex: { name: "Alex Morgan", displayName: "Alex M." },
  rafi: { name: "Rafi Ahmed", displayName: "Rafi" }, // owns the Bangladesh Club
  tola: { name: "Tola Adeyemi", displayName: "Tola" }, // owns the AI Club
  sana: { name: "Sana Ali", role: "admin" },
  sam: { name: "Sam Rivera", displayName: "Sam R." },
  jo: { name: "Jordan Mills", displayName: "Jo" },
  nina: { name: "Nina Park", unverified: true },
  zed: { name: "Zed Kane", status: "suspended" },
  mia: { name: "Mia Chen", displayName: "Mia" },
  liam: { name: "Liam Singh" },
  noah: { name: "Noah Brown" },
  ava: { name: "Ava Garcia", displayName: "Ava" },
} satisfies Record<string, Person>;

export type PersonKey = keyof typeof PEOPLE;
export const people = Object.entries(PEOPLE) as [PersonKey, Person][];

type Club = {
  name: string;
  slug: string;
  category: (typeof CATEGORIES)[number];
  tagline: string;
  pending?: true;
  members: Partial<Record<PersonKey, "owner" | "organizer" | "door">>;
};

export const CLUBS = {
  bangladesh: {
    name: "Bangladesh Club",
    slug: "bangladesh-club",
    category: "ethnic",
    tagline: "Culture, food and music from Bangladesh, open to everyone on campus.",
    members: { rafi: "owner", sam: "organizer", jo: "door" },
  },
  ai: {
    name: "AI Club",
    slug: "ai-club",
    category: "academic",
    tagline: "Build things with machine learning, no experience needed.",
    members: { tola: "owner", rafi: "organizer" },
  },
  comedy: {
    name: "Comedy Club",
    slug: "comedy-club",
    category: "common",
    tagline: "Open mics and improv nights.",
    members: { sam: "owner", alex: "door" },
  },
  wie: {
    name: "Women in Engineering Club",
    slug: "women-in-engineering",
    category: "academic",
    tagline: "Mentoring and networking for women in engineering.",
    members: { tola: "owner" },
  },
  debate: {
    name: "Debate Society",
    slug: "debate-society",
    category: "political",
    tagline: "Argue well, listen better.",
    members: { jo: "owner" },
  },
  interfaith: {
    name: "Interfaith Council",
    slug: "interfaith-council",
    category: "religious",
    tagline: "Shared meals and conversations across faiths.",
    members: { jo: "owner" },
  },
  curling: {
    name: "Curling Club",
    slug: "curling-club",
    category: "athletic",
    tagline: "Try curling, all levels welcome.",
    members: { sam: "owner" },
  },
  chess: {
    name: "Kamloops Chess Club",
    slug: "kamloops-chess-club",
    category: "common",
    tagline: "Casual games every week.",
    pending: true,
    members: { alex: "owner" },
  },
} satisfies Record<string, Club>;

export type ClubKey = keyof typeof CLUBS;
export const clubList = Object.entries(CLUBS) as [ClubKey, Club][];
