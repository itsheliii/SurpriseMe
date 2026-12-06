// Tests for invites-db.ts: invites are stored and found by the HASH of their link token.
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Invite } from "@surpriseme/shared";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./client";
import { getInviteByTokenHash, saveInvite } from "./invites-db";

const dbMock = mockClient(db);

const invite: Invite = {
  surpriseId: "0b6f8f9e-2c1d-4c3b-9a8e-1f2d3c4b5a69",
  tokenHash: "hash-1",
  createdAt: "2026-11-25T10:00:00.000Z",
  expiresAt: "2026-12-25T10:00:00.000Z",
};

beforeEach(() => {
  dbMock.reset();
  vi.stubEnv("TABLE_NAME", "surpriseme-test");
});

describe("saveInvite", () => {
  it("stores the invite under its surprise with a GSI2 key for link lookups", async () => {
    dbMock.on(PutCommand).resolves({});
    await saveInvite(invite);

    const input = dbMock.commandCalls(PutCommand)[0].args[0].input;
    expect(input.Item).toMatchObject({
      PK: `SURPRISE#${invite.surpriseId}`,
      SK: "INVITE#hash-1",
      GSI2PK: "INVITE#hash-1",
      GSI2SK: `SURPRISE#${invite.surpriseId}`,
      ...invite,
    });
    expect(input.ConditionExpression).toBe("attribute_not_exists(PK)");
  });
});

describe("getInviteByTokenHash", () => {
  it("finds an invite with the same key saveInvite wrote", async () => {
    dbMock.on(PutCommand).resolves({});
    dbMock.on(QueryCommand).resolves({ Items: [] });
    await saveInvite(invite);
    await getInviteByTokenHash("hash-1");

    const saved = dbMock.commandCalls(PutCommand)[0].args[0].input.Item?.GSI2PK;
    const query = dbMock.commandCalls(QueryCommand)[0].args[0].input;
    expect(query.IndexName).toBe("GSI2");
    expect(Object.values(query.ExpressionAttributeValues ?? {})).toEqual([saved]);
  });

  it("returns a clean invite without table keys", async () => {
    dbMock.on(QueryCommand).resolves({
      Items: [{ PK: "x", SK: "y", GSI2PK: "INVITE#hash-1", GSI2SK: "z", ...invite }],
    });
    expect(await getInviteByTokenHash("hash-1")).toEqual(invite);
  });

  it("returns null when no invite matches", async () => {
    dbMock.on(QueryCommand).resolves({ Items: [] });
    expect(await getInviteByTokenHash("unknown")).toBeNull();
  });

  it("never confuses an invite with a share link (different prefixes)", async () => {
    dbMock.on(QueryCommand).resolves({ Items: [] });
    await getInviteByTokenHash("hash-1");
    const value = Object.values(dbMock.commandCalls(QueryCommand)[0].args[0].input.ExpressionAttributeValues ?? {})[0];
    expect(value).toBe("INVITE#hash-1");
    expect(value).not.toMatch(/^SHARE#/);
  });
});
