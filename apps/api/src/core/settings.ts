import { adminSettings, type Db } from "@packpass/db";
import { z } from "zod";

const number = z.coerce.number().int();
const onOff = z.enum(["0", "1"]).transform((value) => value === "1");

const settingsSchema = z.object({
  allow_signups: onOff,
  require_email_confirmation: onOff,
  login_days: number,
  login_attempts: number,
  lockout_minutes: number,
  password_min: number,
});

/** The settings admins can change. Read each time, so a change works at once on every copy. */
export async function readSettings(db: Db) {
  const rows = await db
    .select({ key: adminSettings.settingKey, value: adminSettings.settingValue })
    .from(adminSettings);
  return settingsSchema.parse(Object.fromEntries(rows.map((row) => [row.key, row.value])));
}
