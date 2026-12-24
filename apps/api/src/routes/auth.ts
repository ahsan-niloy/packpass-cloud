import { randomInt } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { verifyPassword } from "@packpass/db";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  type Session,
} from "@packpass/shared";
import { Router, type Request } from "express";
import type { Services } from "../app.ts";
import {
  cleanUp,
  confirmEmail,
  createAccount,
  createLinkToken,
  findByEmail,
  resetPassword,
} from "../core/accounts.ts";
import { ApiError } from "../core/errors.ts";
import { readInput } from "../core/input.ts";
import type { Mail } from "../core/mailer.ts";
import { clearTries, takeTry, visitorAddress } from "../core/rate-limit.ts";
import { createSessions } from "../core/sessions.ts";
import { readSettings } from "../core/settings.ts";

// No password matches this. Checking it makes unknown emails take as long as known ones.
const NO_PASSWORD = `scrypt-1$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(32).toString("base64")}`;

const loginKey = (email: string) => `login:email:${email.toLowerCase()}`;
const ipOf = (req: Request) => visitorAddress(req.ip);

const badLink = () =>
  new ApiError(400, "link_expired", "This link has expired or was already used.");

export function authRoutes({ db, logger, mailer, config }: Services) {
  const router = Router();
  const sessions = createSessions(db, config.appUrl);

  /** Hides how long the work took, because that can show whether an account exists. */
  async function steady(work: () => Promise<void>) {
    const [result] = await Promise.allSettled([work(), wait(config.minAnswerMs)]);
    if (result.status === "rejected") throw result.reason;
  }

  /** An email problem is logged and not shown, because it would reveal that the account exists. */
  async function sendQuietly(requestId: string, mail: Mail) {
    await mailer.send(mail).catch((err: unknown) => logger.error({ requestId, err }, "email"));
  }

  async function verificationMail(userId: number, to: string): Promise<Mail> {
    const token = await createLinkToken(db, userId, "verify");
    return {
      to,
      subject: "Confirm your email for PackPass",
      text: [
        "Open this link to confirm your email. It works for 24 hours.",
        `${config.appUrl}/verify-email?token=${token}`,
        "If you did not sign up for PackPass, ignore this email.",
      ].join("\n\n"),
    };
  }

  router.post("/register", async (req, res) => {
    const settings = await readSettings(db);
    if (!settings.allow_signups) {
      throw new ApiError(403, "signups_closed", "New sign ups are closed right now.");
    }
    const input = readInput(registerSchema(settings.password_min), req.body);
    await takeTry(db, [
      { key: `register:ip:${ipOf(req)}`, max: 30, minutes: 60 },
      { key: `register:email:${input.email}`, max: 3, minutes: 15 },
    ]);

    // The answer is the same whether or not the email already has an account.
    await steady(async () => {
      const userId = await createAccount(db, input);
      const mail =
        userId === undefined
          ? {
              to: input.email,
              subject: "You already have a PackPass account",
              text: `Someone tried to sign up with your email. If it was you, log in or choose a new password:\n\n${config.appUrl}/forgot-password`,
            }
          : await verificationMail(userId, input.email);
      await sendQuietly(res.locals.requestId, mail);
    });
    res.status(202).json({ status: "ok" });
  });

  router.post("/verify-email", async (req, res) => {
    const { token } = readInput(verifyEmailSchema, req.body);
    await takeTry(db, [{ key: `link:ip:${ipOf(req)}`, max: 30, minutes: 15 }]);
    if (!(await confirmEmail(db, token))) throw badLink();
    res.json({ status: "ok" });
  });

  router.post("/resend-verification", async (req, res) => {
    const user = await sessions.requireUser(req, res);
    if (!user.emailVerified) {
      await takeTry(db, [{ key: `verify:user:${user.id}`, max: 3, minutes: 15 }]);
      try {
        await mailer.send(await verificationMail(user.id, user.email));
      } catch (cause) {
        const error = new ApiError(503, "email_failed", "The email could not be sent. Try later.");
        error.cause = cause;
        throw error;
      }
    }
    res.json({ status: "ok" });
  });

  router.post("/login", async (req, res) => {
    const { email, password } = readInput(loginSchema, req.body);
    const { login_attempts: max, lockout_minutes: minutes } = await readSettings(db);
    if (randomInt(50) === 0) await cleanUp(db);

    // Counted as wrong until the password turns out to be right.
    const undoTry = await takeTry(db, [
      { key: loginKey(email), max, minutes },
      { key: `login:ip:${ipOf(req)}`, max: max * 6, minutes },
    ]);
    const user = await findByEmail(db, email);
    const matches = await verifyPassword(password, user?.passwordHash ?? NO_PASSWORD);
    if (!user || !matches) {
      throw new ApiError(401, "wrong_login", "That email and password do not match.");
    }
    await undoTry();
    if (user.status !== "active") {
      throw new ApiError(403, "account_suspended", "This account is suspended.");
    }
    if (!(await sessions.start(req, res, user))) {
      throw new ApiError(401, "wrong_login", "Your account just changed. Log in again.");
    }
    await clearTries(db, loginKey(email));
    res.json({ status: "ok" });
  });

  router.post("/logout", async (req, res) => {
    await sessions.end(req, res);
    res.json({ status: "ok" });
  });

  router.get("/me", async (req, res) => {
    const body: Session = { user: await sessions.currentUser(req, res) };
    res.json(body);
  });

  router.post("/forgot-password", async (req, res) => {
    const { email } = readInput(forgotPasswordSchema, req.body);
    await takeTry(db, [
      { key: `forgot:ip:${ipOf(req)}`, max: 20, minutes: 15 },
      { key: `forgot:email:${email}`, max: 3, minutes: 15 },
    ]);

    // Never says whether the account exists.
    await steady(async () => {
      const user = await findByEmail(db, email);
      if (user?.status !== "active") return;
      const token = await createLinkToken(db, user.id, "reset");
      await sendQuietly(res.locals.requestId, {
        to: user.email,
        subject: "Reset your PackPass password",
        text: [
          "Open this link to choose a new password. It works once, for 30 minutes.",
          `${config.appUrl}/reset-password?token=${token}`,
          "If you did not ask for this, ignore this email.",
        ].join("\n\n"),
      });
    });
    res.status(202).json({ status: "ok" });
  });

  router.post("/reset-password", async (req, res) => {
    const { password_min } = await readSettings(db);
    const { token, password } = readInput(resetPasswordSchema(password_min), req.body);
    await takeTry(db, [{ key: `link:ip:${ipOf(req)}`, max: 30, minutes: 15 }]);
    const email = await resetPassword(db, token, password);
    if (email === undefined) throw badLink();
    await clearTries(db, loginKey(email));
    await sessions.end(req, res);
    res.json({ status: "ok" });
  });

  return router;
}
