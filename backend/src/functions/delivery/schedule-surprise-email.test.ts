// Extra tests for schedule-surprise-email.ts (the basics are in delivery.test.ts).
// It reacts to database changes and keeps one EventBridge schedule per surprise in sync.
import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  ResourceNotFoundException,
  SchedulerClient,
  UpdateScheduleCommand,
} from "@aws-sdk/client-scheduler";
import type { DynamoDBStreamEvent } from "aws-lambda";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handler } from "./schedule-surprise-email";

const scheduler = mockClient(SchedulerClient);
const id = "3a094310-ea41-45c9-abc3-8320589d1cec";
const email = "recipient@example.com";

type Image = { email?: string; deliverAt?: string; status?: string; title?: string };

function image({ email: e, deliverAt = "2030-01-01T12:00:00.000Z", status = "draft", title = "Hi" }: Image) {
  return {
    ...(e ? { recipientEmail: { S: e } } : {}),
    deliverAt: { S: deliverAt }, status: { S: status }, title: { S: title },
  };
}

function change(oldImage: Image | undefined, newImage: Image | undefined, sk = "META"): DynamoDBStreamEvent {
  return { Records: [{ dynamodb: {
    Keys: { PK: { S: `SURPRISE#${id}` }, SK: { S: sk } },
    ...(oldImage ? { OldImage: image(oldImage) } : {}),
    ...(newImage ? { NewImage: image(newImage) } : {}),
  } }] } as DynamoDBStreamEvent;
}

const missing = () => new ResourceNotFoundException({ $metadata: {}, message: "Missing", Message: "Missing" });

beforeEach(() => {
  scheduler.reset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-01-01T11:00:00Z"));
  vi.stubEnv("DELIVERY_GROUP_NAME", "surpriseme-delivery");
  vi.stubEnv("DELIVERY_LAMBDA_ARN", "arn:aws:lambda:us-east-1:123:function:send");
  vi.stubEnv("DELIVERY_ROLE_ARN", "arn:aws:iam::123:role/scheduler");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("schedule-surprise-email", () => {
  it("ignores items that are not a surprise's main record (messages, invites, claims)", async () => {
    await handler(change(undefined, { email }, "MSG#2030-01-01T00:00:00Z#x"));
    expect(scheduler.calls()).toHaveLength(0);
  });

  it("does nothing when neither the email nor the delivery time changed", async () => {
    await handler(change({ email, title: "Old" }, { email, title: "New title" }));
    expect(scheduler.calls()).toHaveLength(0);
  });

  it("moves the existing schedule when the delivery time changes", async () => {
    scheduler.on(UpdateScheduleCommand).resolves({});
    await handler(change({ email }, { email, deliverAt: "2030-01-02T08:30:00.000Z" }));

    expect(scheduler.commandCalls(CreateScheduleCommand)).toHaveLength(0);
    const input = scheduler.commandCalls(UpdateScheduleCommand)[0].args[0].input;
    expect(input).toMatchObject({
      Name: `surprise-${id}`,
      GroupName: "surpriseme-delivery",
      ScheduleExpression: "at(2030-01-02T08:30:00)",
      ScheduleExpressionTimezone: "UTC",
    });
    expect(input.Target?.Input).toBe(JSON.stringify({ surpriseId: id, deliverAt: "2030-01-02T08:30:00.000Z" }));
  });

  it("never puts the recipient's email address into the schedule", async () => {
    scheduler.on(UpdateScheduleCommand).resolves({});
    await handler(change(undefined, { email }));
    expect(JSON.stringify(scheduler.commandCalls(UpdateScheduleCommand)[0].args[0].input)).not.toContain(email);
  });

  it("schedules one minute from now when the reveal time has already passed", async () => {
    scheduler.on(UpdateScheduleCommand).resolves({});
    await handler(change(undefined, { email, deliverAt: "2030-01-01T10:00:00.000Z" }));
    const input = scheduler.commandCalls(UpdateScheduleCommand)[0].args[0].input;
    expect(input.ScheduleExpression).toBe("at(2030-01-01T11:01:00)");
  });

  it("is fine when the schedule to delete is already gone", async () => {
    scheduler.on(DeleteScheduleCommand).rejects(missing());
    await expect(handler(change({ email }, { email, status: "cancelled" }))).resolves.toBeUndefined();
  });

  it("passes on other scheduler errors, so AWS retries the change", async () => {
    scheduler.on(UpdateScheduleCommand).rejects(new Error("Scheduler is down"));
    await expect(handler(change(undefined, { email }))).rejects.toThrow("Scheduler is down");

    scheduler.reset();
    scheduler.on(DeleteScheduleCommand).rejects(new Error("Scheduler is down"));
    await expect(handler(change({ email }, undefined))).rejects.toThrow("Scheduler is down");
  });
});
