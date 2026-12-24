import type { ClubKey, PersonKey } from "./people.ts";
import type { CATEGORIES } from "../schema.ts";

/** Hours from now, or a day from today with a clock time in Kamloops. */
type Start = { hoursFromNow: number } | { day: number; time: string };

type Tickets =
  | { seated: false; name?: string; quantity: number; cents?: number }
  | {
      seated: true;
      rows: number;
      perRow: number;
      frontRows: number;
      frontCents: number;
      cents: number;
    };

export type DemoEvent = {
  key: string; // also the cover photo name in db/demo-photos
  host: PersonKey;
  club?: ClubKey;
  venue: string;
  room?: string;
  category: (typeof CATEGORIES)[number];
  status?: "draft" | "pending";
  title: string;
  summary: string;
  description: string;
  start: Start;
  hours?: number;
  tickets: Tickets;
};

export const EVENTS: DemoEvent[] = [
  {
    key: "chatbot",
    host: "tola",
    club: "ai",
    venue: "science",
    room: "S203",
    category: "academic",
    title: "Build a chatbot in one evening",
    summary: "A hands-on workshop for beginners.",
    description:
      "Bring a laptop and leave with a working chatbot.\n\nSnacks are provided. No experience needed.",
    start: { hoursFromNow: -0.5 },
    hours: 3,
    tickets: { seated: false, quantity: 40 },
  },
  {
    key: "open-mic",
    host: "sam",
    club: "comedy",
    venue: "oldmain",
    category: "common",
    title: "Open mic night",
    summary: "Five minutes each, all styles welcome.",
    description: "Sign up at the door to perform, or just come and cheer.",
    start: { hoursFromNow: 3 },
    tickets: { seated: false, quantity: 60 },
  },
  {
    key: "lunch",
    host: "tola",
    club: "wie",
    venue: "library",
    category: "academic",
    title: "Women in engineering networking lunch",
    summary: "Meet students and working engineers over lunch.",
    description: "Lunch is included in your ticket.",
    start: { day: 1, time: "12:30" },
    tickets: { seated: false, name: "Lunch ticket", quantity: 30, cents: 300 },
  },
  {
    key: "town-hall",
    host: "jo",
    club: "debate",
    venue: "hall",
    category: "political",
    title: "Campus town hall: what should change?",
    summary: "Bring one idea and hear everyone else.",
    description: "An open floor with a moderator. All views welcome.",
    start: { day: 1, time: "16:00" },
    tickets: { seated: false, quantity: 100 },
  },
  {
    key: "cultural-night",
    host: "rafi",
    club: "bangladesh",
    venue: "arts",
    category: "ethnic",
    title: "Bangladesh Club cultural night",
    summary: "An evening of music, dance and food, open to everyone.",
    description:
      "Join the Bangladesh Club for a night of live music, a short dance performance and a shared dinner. Come with friends or come alone and meet people.\n\nThe food is cooked by club members and included in your ticket. Vegetarian options are available.\n\nDoors open at 6 pm so you can find your seat before the first act.",
    start: { day: 4, time: "18:30" },
    hours: 3,
    tickets: { seated: true, rows: 8, perRow: 10, frontRows: 3, frontCents: 1300, cents: 1000 },
  },
  {
    key: "supper",
    host: "jo",
    club: "interfaith",
    venue: "centre",
    category: "religious",
    title: "Interfaith community supper",
    summary: "A shared meal, everyone welcome.",
    description: "Bring a dish if you can, or just bring yourself.",
    start: { day: 4, time: "17:30" },
    tickets: { seated: false, quantity: 50 },
  },
  {
    key: "curling",
    host: "sam",
    club: "curling",
    venue: "gym",
    category: "athletic",
    title: "Curling taster session",
    summary: "Equipment provided.",
    description: "Wear clean indoor shoes and warm layers.",
    start: { day: 5, time: "14:00" },
    tickets: { seated: false, quantity: 4, cents: 600 },
  },
  {
    key: "language-tea",
    host: "rafi",
    club: "bangladesh",
    venue: "centre",
    category: "ethnic",
    status: "pending",
    title: "Language and tea afternoon",
    summary: "Practice Bangla over tea.",
    description: "Beginners very welcome.",
    start: { day: 12, time: "15:00" },
    tickets: { seated: false, quantity: 30 },
  },
  {
    key: "new-year",
    host: "rafi",
    club: "bangladesh",
    venue: "centre",
    category: "ethnic",
    status: "draft",
    title: "New year dinner",
    summary: "",
    description: "Details to follow.",
    start: { day: 40, time: "18:00" },
    tickets: { seated: false, quantity: 80 },
  },
  {
    key: "study-jam",
    host: "alex",
    venue: "library",
    category: "academic",
    status: "pending",
    title: "Study jam before finals",
    summary: "Quiet work with company.",
    description: "Bring your own work.",
    start: { day: 6, time: "13:00" },
    tickets: { seated: false, quantity: 20 },
  },
  {
    key: "welcome",
    host: "rafi",
    club: "bangladesh",
    venue: "oldmain",
    category: "ethnic",
    title: "Welcome social",
    summary: "Meet the club.",
    description: "Snacks and introductions.",
    start: { day: -60, time: "17:00" },
    tickets: { seated: false, quantity: 80 },
  },
];
