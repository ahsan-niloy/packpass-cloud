import { z } from "zod";

// ---------- Health ----------

export const healthSchema = z.object({ status: z.literal("ok") });
export type Health = z.infer<typeof healthSchema>;

// ---------- Errors ----------

/** Every failed request answers in this shape. */
export const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(), // safe to show to people
    requestId: z.string(), // finds the matching line in the logs
  }),
});
export type ErrorBody = z.infer<typeof errorSchema>;

// ---------- Venues ----------

export const venueSchema = z.object({
  id: z.int(),
  mapKey: z.string(), // the building's id on the campus map
  name: z.string(),
  rooms: z.int(),
  capacity: z.int(),
  isOpen: z.boolean(),
});
export type Venue = z.infer<typeof venueSchema>;

export const venueListSchema = z.object({ venues: z.array(venueSchema) });
export type VenueList = z.infer<typeof venueListSchema>;
