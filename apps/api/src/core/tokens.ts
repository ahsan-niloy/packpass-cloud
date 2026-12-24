import { createHash, randomBytes } from "node:crypto";

/** A secret for a cookie or link: 256 random bits. */
export const newToken = () => randomBytes(32).toString("base64url");

/** What the database keeps instead of the secret. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
