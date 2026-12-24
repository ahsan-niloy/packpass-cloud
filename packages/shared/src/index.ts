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
    fields: z.record(z.string(), z.string()).optional(), // what to fix in a form, by field name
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

// ---------- Accounts ----------

const emailSchema = z
  .string({ error: "Enter a valid email address." })
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(190, "Use a shorter email address."));

/** The rule for new passwords. Admins choose the shortest length. */
const newPasswordSchema = (minLength: number) =>
  z
    .string({ error: "Enter a password." })
    .min(minLength, `Use at least ${minLength} characters.`)
    .max(128, "Use 128 characters or fewer.")
    .refine(
      (password) => /\d/.test(password) && /\p{Ll}/u.test(password) && /\p{Lu}/u.test(password),
      "Add a number and both upper and lower case letters.",
    );

const nameSchema = z
  .string({ error: "Enter your name." })
  .trim()
  .min(2, "Enter your name.")
  .max(100, "Use 100 characters or fewer.")
  .regex(/^\P{Cc}*$/u, "Use plain text on one line.");

const linkTokenSchema = z.string({ error: "Open the link from your email again." }).max(200);

export const registerSchema = (passwordMin: number) =>
  z.object({
    name: nameSchema,
    email: emailSchema,
    password: newPasswordSchema(passwordMin),
    agree: z.literal(true, { error: "Agree to the community rules to continue." }),
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: "Enter your password." })
    .min(1, "Enter your password.")
    .max(128, "Use 128 characters or fewer."),
});

export const verifyEmailSchema = z.object({ token: linkTokenSchema });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = (passwordMin: number) =>
  z.object({ token: linkTokenSchema, password: newPasswordSchema(passwordMin) });

/** The logged in person, as they see themselves. */
export const accountSchema = z.object({
  id: z.int(),
  name: z.string(),
  displayName: z.string().nullable(),
  email: z.string(),
  role: z.enum(["user", "admin"]),
  emailVerified: z.boolean(),
});
export type Account = z.infer<typeof accountSchema>;

/** `user` is null for guests. */
export const sessionSchema = z.object({ user: accountSchema.nullable() });
export type Session = z.infer<typeof sessionSchema>;
