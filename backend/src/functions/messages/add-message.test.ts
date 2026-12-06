// Tests for POST /surprises/{id}/messages (add-message.ts): the owner adds a message.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "@surpriseme/shared";
import { countMessages, saveMessage } from "../../database/messages-db";
import { getSurprise } from "../../database/surprises-db";
import { authedRequest, bodyOf, makeSurprise } from "../../test-utils/events";
import { logger } from "../../utils/logger";
import { handler } from "./add-message";

vi.mock("../../database/messages-db");
vi.mock("../../database/surprises-db");
vi.mock("../../utils/logger");

const surprise = makeSurprise({ deliverAt: "2030-12-01T09:00:00Z" });
const pathParameters = { id: surprise.id };
const body = JSON.stringify({ authorName: "Alex", text: "Happy birthday!" });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-11-01T00:00:00Z")); // a month before delivery
  vi.mocked(getSurprise).mockResolvedValue(surprise);
  vi.mocked(countMessages).mockResolvedValue(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("add-message", () => {
  it("rejects a request that is not logged in (401)", async () => {
    expect((await handler(authedRequest({ pathParameters, body }))).statusCode).toBe(401);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("answers 404 for a missing surprise or someone else's", async () => {
    vi.mocked(getSurprise).mockResolvedValue(null);
    expect((await handler(authedRequest({ userId: "user-123", pathParameters, body }))).statusCode).toBe(404);

    vi.mocked(getSurprise).mockResolvedValue(surprise);
    expect((await handler(authedRequest({ userId: "user-999", pathParameters, body }))).statusCode).toBe(404);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("refuses messages for delivered or cancelled surprises (400)", async () => {
    for (const status of ["delivered", "cancelled"] as const) {
      vi.mocked(getSurprise).mockResolvedValue({ ...surprise, status });
      expect((await handler(authedRequest({ userId: "user-123", pathParameters, body }))).statusCode).toBe(400);
    }
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("refuses messages once delivery time has passed, even if the status is still draft (400)", async () => {
    vi.setSystemTime(new Date("2030-12-01T09:00:00Z"));
    expect((await handler(authedRequest({ userId: "user-123", pathParameters, body }))).statusCode).toBe(400);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON or input that breaks the shared rules (400)", async () => {
    for (const bad of ["{not json", JSON.stringify({ authorName: "Alex", text: "" }),
      JSON.stringify({ authorName: "Alex", text: "a".repeat(LIMITS.messageMaxLength + 1) })]) {
      expect((await handler(authedRequest({ userId: "user-123", pathParameters, body: bad }))).statusCode).toBe(400);
    }
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("refuses a message when the limit is reached (400)", async () => {
    vi.mocked(countMessages).mockResolvedValue(LIMITS.maxMessagesPerSurprise);
    expect((await handler(authedRequest({ userId: "user-123", pathParameters, body }))).statusCode).toBe(400);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("saves the message on this surprise and returns it (201)", async () => {
    const res = await handler(authedRequest({ userId: "user-123", pathParameters, body }));
    expect(res.statusCode).toBe(201);

    const saved = vi.mocked(saveMessage).mock.calls[0][0];
    expect(saved).toMatchObject({ surpriseId: surprise.id, authorName: "Alex", text: "Happy birthday!", hidden: false });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(bodyOf(res)).toEqual(saved);
  });

  it("ignores a surpriseId or id sent in the body", async () => {
    const sneaky = JSON.stringify({ authorName: "Alex", text: "Hi", surpriseId: "other", id: "mine" });
    await handler(authedRequest({ userId: "user-123", pathParameters, body: sneaky }));
    const saved = vi.mocked(saveMessage).mock.calls[0][0];
    expect(saved.surpriseId).toBe(surprise.id);
    expect(saved.id).not.toBe("mine");
  });

  it("never writes the message text to the logs", async () => {
    await handler(authedRequest({ userId: "user-123", pathParameters, body }));
    expect(JSON.stringify(vi.mocked(logger.info).mock.calls)).not.toContain("Happy birthday!");
  });
});
