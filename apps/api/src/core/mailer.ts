import { createTransport } from "nodemailer";

export type Mail = { to: string; subject: string; text: string };
export type Mailer = { send: (mail: Mail) => Promise<void> };

/** Sends email over SMTP: Mailpit on this computer, Amazon SES in production. */
export function createMailer(url: string, from: string): Mailer {
  const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  const transport = createTransport({
    url,
    requireTLS: !local,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000,
  });
  return {
    async send(mail) {
      try {
        await transport.sendMail({ from, ...mail });
      } catch (error) {
        // The original message can repeat the person's email address, so it must not reach the logs.
        const code = (error as { code?: string }).code ?? "unknown";
        throw new Error(`Email was not sent (${code})`, { cause: error });
      }
    },
  };
}
