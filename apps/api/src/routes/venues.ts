import { venues, type Db } from "@packpass/db";
import type { VenueList } from "@packpass/shared";
import { asc } from "drizzle-orm";
import { Router } from "express";

export function venueRoutes(db: Db) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const rows = await db
      .select({
        id: venues.id,
        mapKey: venues.mapKey,
        name: venues.name,
        rooms: venues.rooms,
        capacity: venues.capacity,
        isOpen: venues.isOpen,
      })
      .from(venues)
      .orderBy(asc(venues.name));
    const body: VenueList = { venues: rows };
    res.json(body);
  });

  return router;
}
