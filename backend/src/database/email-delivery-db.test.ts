// Tests for email-delivery-db.ts: making sure each reveal email is sent at most once,
// and that the emailed link finds its surprise.
import { DeleteCommand, GetCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeSurprise } from "../test-utils/events";
import { db } from "./client";
import { claimEmailDelivery, getSurpriseByEmailTokenHash, releaseEmailDelivery } from "./email-delivery-db";

const dbMock = mockClient(db);
const surprise = makeSurprise({ deliverAt: "2030-12-01T09:00:00Z" });

// The error DynamoDB throws when one of the transaction's conditions fails.
function cancelled(codes: string[]) {
  return Object.assign(new Error("Transaction cancelled"), {
    name: "TransactionCanceledException",
    CancellationReasons: codes.map((Code) => ({ Code })),
  });
}

beforeEach(() => {
  dbMock.reset();
  vi.stubEnv("TABLE_NAME", "surpriseme-test");
});

describe("claimEmailDelivery", () => {
  it("claims the delivery in one all-or-nothing write and returns true", async () => {
    dbMock.on(TransactWriteCommand).resolves({});
    expect(await claimEmailDelivery(surprise, "sam@example.com", "hash-1")).toBe(true);

    const items = dbMock.commandCalls(TransactWriteCommand)[0].args[0].input.TransactItems ?? [];
    expect(items).toHaveLength(3);

    // 1. Only if the surprise still has this email and delivery time, and isn't cancelled.
    const check = items[0].ConditionCheck!;
    expect(check.Key).toEqual({ PK: `SURPRISE#${surprise.id}`, SK: "META" });
    expect(check.ExpressionAttributeValues).toEqual({
      ":email": "sam@example.com", ":at": surprise.deliverAt, ":cancelled": "cancelled",
    });

    // 2. One claim per surprise and delivery time, never overwritten (this stops double emails).
    const claim = items[1].Put!;
    expect(claim.Item).toEqual({ PK: `SURPRISE#${surprise.id}`, SK: `EMAIL#${surprise.deliverAt}`, tokenHash: "hash-1" });
    expect(claim.ConditionExpression).toBe("attribute_not_exists(PK)");

    // 3. The emailed link: stored by token HASH only.
    const link = items[2].Put!;
    expect(link.Item).toEqual({ PK: "EMAIL_LINK#hash-1", SK: "LINK", surpriseId: surprise.id });
    // The email address is only used for the check, never stored with the claim or the link.
    expect(JSON.stringify([claim, link])).not.toContain("sam@example.com");
  });

  it("returns false (no email) when it was already claimed or the surprise changed", async () => {
    for (const codes of [
      ["None", "ConditionalCheckFailed", "None"],   // already claimed
      ["ConditionalCheckFailed", "None", "None"],   // email, time or status changed
    ]) {
      dbMock.reset();
      dbMock.on(TransactWriteCommand).rejects(cancelled(codes));
      expect(await claimEmailDelivery(surprise, "sam@example.com", "hash-1")).toBe(false);
    }
  });

  it("passes on any other error, so the delivery is retried", async () => {
    dbMock.on(TransactWriteCommand).rejects(cancelled(["None", "TransactionConflict", "None"]));
    await expect(claimEmailDelivery(surprise, "sam@example.com", "hash-1")).rejects.toThrow();

    dbMock.reset();
    dbMock.on(TransactWriteCommand).rejects(new Error("DynamoDB is down"));
    await expect(claimEmailDelivery(surprise, "sam@example.com", "hash-1")).rejects.toThrow("DynamoDB is down");
  });
});

describe("releaseEmailDelivery", () => {
  it("removes only this attempt's claim, so a retry can send the email", async () => {
    dbMock.on(DeleteCommand).resolves({});
    await releaseEmailDelivery(surprise, "hash-1");

    const input = dbMock.commandCalls(DeleteCommand)[0].args[0].input;
    expect(input.Key).toEqual({ PK: `SURPRISE#${surprise.id}`, SK: `EMAIL#${surprise.deliverAt}` });
    expect(input.ConditionExpression).toBe("tokenHash = :hash");
    expect(input.ExpressionAttributeValues).toEqual({ ":hash": "hash-1" });
  });
});

describe("getSurpriseByEmailTokenHash", () => {
  it("finds the surprise behind an emailed link, reading the latest data", async () => {
    dbMock.on(GetCommand, { Key: { PK: "EMAIL_LINK#hash-1", SK: "LINK" } }).resolves({ Item: { surpriseId: surprise.id } });
    dbMock.on(GetCommand, { Key: { PK: `SURPRISE#${surprise.id}`, SK: "META" } })
      .resolves({ Item: { PK: `SURPRISE#${surprise.id}`, SK: "META", ...surprise } });

    expect(await getSurpriseByEmailTokenHash("hash-1")).toEqual(surprise);
    for (const call of dbMock.commandCalls(GetCommand)) {
      expect(call.args[0].input.ConsistentRead).toBe(true);
    }
  });

  it("returns null for an unknown link", async () => {
    dbMock.on(GetCommand).resolves({});
    expect(await getSurpriseByEmailTokenHash("unknown")).toBeNull();
  });
});
