import "server-only";

/**
 * Email delivery. NOT CONFIGURED YET: no email provider is wired in the MVP.
 * In development the message is printed to the server console so the reset
 * flow can be tested end to end. In production, connect a provider (Resend,
 * Postmark, SES) here before enabling password reset for real users.
 */
export async function sendEmail(to: string, subject: string, text: string) {
  if (process.env.NODE_ENV === "production") {
    console.error(`[mail] No email provider configured. Dropped email "${subject}".`);
    return { delivered: false as const };
  }
  console.info(`\n[mail:dev] To: ${to}\n[mail:dev] Subject: ${subject}\n${text}\n`);
  return { delivered: true as const };
}
