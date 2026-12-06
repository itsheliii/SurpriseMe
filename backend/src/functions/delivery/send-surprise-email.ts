import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { z } from "zod";
import { claimEmailDelivery, releaseEmailDelivery } from "../../database/email-delivery-db";
import { getSurprise } from "../../database/surprises-db";
import { generateToken, hashToken } from "../../utils/tokens";
import { logger } from "../../utils/logger";

const ses = new SESv2Client({ maxAttempts: 1 });
const deliveryEvent = z.object({ surpriseId: z.string().uuid(), deliverAt: z.string().datetime() });

export async function handler(event: unknown): Promise<void> {
  const { surpriseId, deliverAt } = deliveryEvent.parse(event);
  const surprise = await getSurprise(surpriseId, true);
  const email = surprise?.recipientEmail;
  if (!surprise || !email || surprise.status === "cancelled" ||
      surprise.deliverAt !== deliverAt || Date.parse(deliverAt) > Date.now()) return;

  const from = process.env.DELIVERY_FROM_EMAIL;
  const siteUrl = process.env.SITE_URL;
  if (!from || !siteUrl) throw new Error("SurpriseMe email delivery is not configured.");

  const token = generateToken();
  const tokenHash = hashToken(token);
  if (!await claimEmailDelivery(surprise, email, tokenHash)) return;

  const link = new URL(`/open/e-${token}`, siteUrl).toString();
  try {
    await ses.send(new SendEmailCommand({
      FromEmailAddress: from,
      Destination: { ToAddresses: [email] },
      Content: {
        Simple: {
          Subject: { Data: "Your SurpriseMe surprise is ready", Charset: "UTF-8" },
          Body: { Text: { Data: `A surprise is ready for you!\n\nOpen your surprise: ${link}`, Charset: "UTF-8" } },
        },
      },
    }));
  } catch (error) {
    logger.error("SES SendEmail failed", {
      surpriseId,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });

    await releaseEmailDelivery(surprise, tokenHash);
    throw new Error("SES could not confirm the SurpriseMe email send.");
  }
}
