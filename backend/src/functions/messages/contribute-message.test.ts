// Tests for POST /contribute/{token}/messages (contribute-message.ts), PUBLIC.
// An invited friend adds a message and must learn nothing about the surprise.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS, type Invite } from "@surpriseme/shared";
import { getInviteByTokenHash } from "../../database/invites-db";
import { countMessages, saveMessage } from "../../database/messages-db";
import { getSurprise } from "../../database/surprises-db";
import { bodyOf, makeSurprise, publicRequest } from "../../test-utils/events";
import { generateToken, hashToken } from "../../utils/tokens";
import { handler } from "./contribute-message";

vi.mock("../../database/invites-db");
vi.mock("../../database/messages-db");
vi.mock("../../database/surprises-db");
vi.mock("../../utils/logger");

const token = generateToken();
const surprise = makeSurprise({ deliverAt: "2030-12-01T09:00:00Z" });
const invite: Invite = {
  surpriseId: surprise.id,
  tokenHash: hashToken(token),
  createdAt: "2030-10-01T00:00:00Z",
  expiresAt: "2030-10-31T00:00:00Z",
};
const body = JSON.stringify({ authorName: "Alex", text: "Happy birthday!" });
const send = (b = body, t = token) => handler(publicRequest({ token: t }, b));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-10-15T00:00:00Z")); // invite valid, before delivery
  vi.mocked(getInviteByTokenHash).mockResolvedValue(invite);
  vi.mocked(getSurprise).mockResolvedValue(surprise);
  vi.mocked(countMessages).mockResolvedValue(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("contribute-message", () => {
  it("answers 404 for a badly shaped token, without asking the database", async () => {
    expect((await handler(publicRequest(undefined, body))).statusCode).toBe(404); // no token at all
    for (const bad of ["", "short", "!".repeat(43), "x".repeat(44)]) {
      expect((await send(body, bad)).statusCode).toBe(404);
    }
    expect(getInviteByTokenHash).not.toHaveBeenCalled();
  });

  it("looks the invite up by the token's hash, never the token itself", async () => {
    await send();
    expect(getInviteByTokenHash).toHaveBeenCalledWith(hashToken(token));
  });

  it("answers 404 for an unknown invite", async () => {
    vi.mocked(getInviteByTokenHash).mockResolvedValue(null);
    expect((await send()).statusCode).toBe(404);
  });

  it("answers 404 for an expired invite", async () => {
    vi.setSystemTime(new Date("2030-10-31T00:00:00Z"));
    expect((await send()).statusCode).toBe(404);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("answers 404 when the surprise is gone or cancelled, same as a bad invite", async () => {
    const unknown = await (async () => {
      vi.mocked(getInviteByTokenHash).mockResolvedValueOnce(null);
      return send();
    })();
    vi.mocked(getSurprise).mockResolvedValue(null);
    const gone = await send();
    vi.mocked(getSurprise).mockResolvedValue({ ...surprise, status: "cancelled" });
    const cancelled = await send();

    expect(gone.statusCode).toBe(404);
    expect(cancelled.statusCode).toBe(404);
    expect(gone.body).toBe(unknown.body);
    expect(cancelled.body).toBe(unknown.body);
  });

  it("refuses messages once delivery time has passed or the surprise is delivered (400)", async () => {
    vi.mocked(getSurprise).mockResolvedValue({ ...surprise, status: "delivered" });
    expect((await send()).statusCode).toBe(400);

    vi.mocked(getSurprise).mockResolvedValue(surprise);
    vi.setSystemTime(new Date("2030-12-01T09:00:00Z"));
    vi.mocked(getInviteByTokenHash).mockResolvedValue({ ...invite, expiresAt: "2031-01-01T00:00:00Z" });
    expect((await send()).statusCode).toBe(400);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("rejects invalid input (400) and refuses at the message limit (400)", async () => {
    expect((await send("{not json")).statusCode).toBe(400);
    expect((await send(JSON.stringify({ authorName: "", text: "hi" }))).statusCode).toBe(400);
    vi.mocked(countMessages).mockResolvedValue(LIMITS.maxMessagesPerSurprise);
    expect((await send()).statusCode).toBe(400);
    expect(saveMessage).not.toHaveBeenCalled();
  });

  it("saves the message and answers with ONLY its id (201)", async () => {
    const res = await send();
    expect(res.statusCode).toBe(201);
    const saved = vi.mocked(saveMessage).mock.calls[0][0];
    expect(saved).toMatchObject({ surpriseId: surprise.id, authorName: "Alex", text: "Happy birthday!" });
    expect(bodyOf(res)).toEqual({ id: saved.id });
  });

  it("never reveals anything about the surprise, in any answer", async () => {
    const answers = [await send()];
    vi.mocked(countMessages).mockResolvedValue(LIMITS.maxMessagesPerSurprise);
    answers.push(await send());
    vi.setSystemTime(new Date("2031-01-01T00:00:00Z"));
    vi.mocked(getInviteByTokenHash).mockResolvedValue({ ...invite, expiresAt: "2032-01-01T00:00:00Z" });
    answers.push(await send());

    for (const res of answers) {
      for (const secret of [surprise.title, surprise.recipientName, surprise.ownerId, surprise.id, "sam@example.com"]) {
        expect(res.body).not.toContain(secret);
      }
    }
  });
});
