// Tests for messages-db.ts. aws-sdk-client-mock catches every DynamoDB request,
// so we check what WOULD be sent to AWS without touching it.
import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Message } from "@surpriseme/shared";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./client";
import { countMessages, listMessages, saveMessage } from "./messages-db";

const dbMock = mockClient(db);

const message: Message = {
  id: "11111111-1111-4111-8111-111111111111",
  surpriseId: "0b6f8f9e-2c1d-4c3b-9a8e-1f2d3c4b5a69",
  authorName: "Alex",
  text: "Happy birthday!",
  hidden: false,
  createdAt: "2026-11-25T10:00:00.000Z",
};

beforeEach(() => {
  dbMock.reset();
  vi.stubEnv("TABLE_NAME", "surpriseme-test");
});

describe("saveMessage", () => {
  it("stores the message under its surprise, sorted by time, never overwriting", async () => {
    dbMock.on(PutCommand).resolves({});
    await saveMessage(message);

    const input = dbMock.commandCalls(PutCommand)[0].args[0].input;
    expect(input.TableName).toBe("surpriseme-test");
    expect(input.Item).toMatchObject({
      PK: `SURPRISE#${message.surpriseId}`,
      SK: `MSG#${message.createdAt}#${message.id}`,
      ...message,
    });
    expect(input.ConditionExpression).toBe("attribute_not_exists(PK)");
  });
});

describe("listMessages", () => {
  it("asks only for this surprise's messages and returns them without table keys", async () => {
    dbMock.on(QueryCommand).resolves({
      Items: [{ PK: `SURPRISE#${message.surpriseId}`, SK: `MSG#${message.createdAt}#${message.id}`, ...message }],
    });
    expect(await listMessages(message.surpriseId)).toEqual([message]);

    const input = dbMock.commandCalls(QueryCommand)[0].args[0].input;
    expect(input.IndexName).toBeUndefined(); // main table, not an index
    expect(input.ExpressionAttributeValues).toEqual({
      ":pk": `SURPRISE#${message.surpriseId}`,
      ":prefix": "MSG#",
    });
  });

  it("returns an empty list when there are no messages", async () => {
    dbMock.on(QueryCommand).resolves({});
    expect(await listMessages(message.surpriseId)).toEqual([]);
  });
});

describe("countMessages", () => {
  it("counts this surprise's messages without downloading them", async () => {
    dbMock.on(QueryCommand).resolves({ Count: 7 });
    expect(await countMessages(message.surpriseId)).toBe(7);
    expect(dbMock.commandCalls(QueryCommand)[0].args[0].input.Select).toBe("COUNT");
  });

  it("returns 0 when DynamoDB gives no count", async () => {
    dbMock.on(QueryCommand).resolves({});
    expect(await countMessages(message.surpriseId)).toBe(0);
  });
});
