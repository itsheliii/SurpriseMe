import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  ResourceNotFoundException,
  SchedulerClient,
  UpdateScheduleCommand,
} from "@aws-sdk/client-scheduler";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { DynamoDBStreamEvent } from "aws-lambda";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimEmailDelivery, releaseEmailDelivery } from "../../database/email-delivery-db";
import { getSurprise } from "../../database/surprises-db";
import { makeSurprise } from "../../test-utils/events";
import { handler as schedule } from "./schedule-surprise-email";
import { handler as sendEmail } from "./send-surprise-email";

vi.mock("../../database/surprises-db");
vi.mock("../../database/email-delivery-db");

const scheduler = mockClient(SchedulerClient);
const ses = mockClient(SESv2Client);
const id = "3a094310-ea41-45c9-abc3-8320589d1cec";
const deliverAt = "2030-01-01T12:00:00.000Z";
const recipientEmail = "recipient@example.com";

function stream(oldEmail?: string, newEmail?: string, cancelled = false): DynamoDBStreamEvent {
  function image(email?: string, status = "draft") {
    return { ...(email ? { recipientEmail: { S: email } } : {}), deliverAt: { S: deliverAt }, status: { S: status } };
  }
  return { Records: [{ dynamodb: {
    Keys: { PK: { S: `SURPRISE#${id}` }, SK: { S: "META" } },
    OldImage: image(oldEmail),
    NewImage: image(newEmail, cancelled ? "cancelled" : "draft"),
  } }] };
}

beforeEach(() => {
  vi.setSystemTime(new Date("2030-01-01T11:00:00Z"));
  vi.stubEnv("DELIVERY_FROM_EMAIL", "sender@example.com");
  vi.stubEnv("SITE_URL", "https://example.com");
  scheduler.reset();
  ses.reset();
  vi.resetAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("scheduled email", () => {
  it("does nothing when no recipient email was entered", async () => {
    await schedule(stream());
    expect(scheduler.calls()).toHaveLength(0);
  });

  it("creates an expiring schedule for a saved email without putting the address in the payload", async () => {
    scheduler.on(UpdateScheduleCommand).rejects(new ResourceNotFoundException({ $metadata: {}, message: "Missing schedule", Message: "Missing schedule" }));
    scheduler.on(CreateScheduleCommand).resolves({});
    await schedule(stream(undefined, recipientEmail));
    const [call] = scheduler.commandCalls(CreateScheduleCommand);
    expect(call.args[0].input).toMatchObject({
      Name: `surprise-${id}`,
      ScheduleExpression: "at(2030-01-01T12:00:00)",
      ActionAfterCompletion: "DELETE",
      Target: { Input: JSON.stringify({ surpriseId: id, deliverAt }) },
    });
  });

  it.each([false, true])("deletes a schedule when email is cleared or the surprise is cancelled (%s)", async cancelled => {
    scheduler.on(DeleteScheduleCommand).resolves({});
    await schedule(stream(recipientEmail, cancelled ? recipientEmail : undefined, cancelled));
    expect(scheduler.commandCalls(DeleteScheduleCommand)).toHaveLength(1);
  });

  it("sends only once per claim and uses the current saved recipient address", async () => {
    vi.setSystemTime(new Date(deliverAt));
    vi.mocked(getSurprise).mockResolvedValue(makeSurprise({ id, deliverAt, recipientEmail }));
    vi.mocked(claimEmailDelivery).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    ses.on(SendEmailCommand).resolves({});
    await sendEmail({ surpriseId: id, deliverAt });
    await sendEmail({ surpriseId: id, deliverAt });
    const calls = ses.commandCalls(SendEmailCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0].args[0].input.Destination).toEqual({ ToAddresses: [recipientEmail] });
    expect(calls[0].args[0].input.Content?.Simple?.Body?.Text?.Data)
      .toMatch(/https:\/\/example.com\/open\/e-[A-Za-z0-9_-]{43}/);
  });

  it("skips a stale schedule and an address cleared before delivery", async () => {
    vi.setSystemTime(new Date(deliverAt));
    vi.mocked(getSurprise).mockResolvedValueOnce(makeSurprise({ id, recipientEmail, deliverAt: "2030-01-02T12:00:00.000Z" }))
      .mockResolvedValueOnce(makeSurprise({ id, deliverAt, recipientEmail: undefined }));
    await sendEmail({ surpriseId: id, deliverAt });
    await sendEmail({ surpriseId: id, deliverAt });
    expect(ses.calls()).toHaveLength(0);
  });

  it("releases the delivery claim after an SES error so Lambda can retry", async () => {
    vi.setSystemTime(new Date(deliverAt));
    vi.mocked(getSurprise).mockResolvedValue(makeSurprise({ id, deliverAt, recipientEmail }));
    vi.mocked(claimEmailDelivery).mockResolvedValue(true);
    ses.on(SendEmailCommand).rejects(new Error("AWS error"));
    await expect(sendEmail({ surpriseId: id, deliverAt })).rejects.toThrow("SES could not confirm");
    expect(releaseEmailDelivery).toHaveBeenCalledOnce();
  });
});
