// Tests for POST /surprises/{id}/invites (create-invite.ts): a link friends use to add messages.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveInvite } from "../../database/invites-db";
import { getSurprise } from "../../database/surprises-db";
import { authedRequest, bodyOf, makeSurprise } from "../../test-utils/events";
import { logger } from "../../utils/logger";
import { hashToken } from "../../utils/tokens";
import { handler } from "./create-invite";

vi.mock("../../database/invites-db");
vi.mock("../../database/surprises-db");
vi.mock("../../utils/logger");

const surprise = makeSurprise();
const pathParameters = { id: surprise.id };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SITE_URL", "https://surpriseme.example");
});

describe("create-invite", () => {
  it("rejects a request that is not logged in (401)", async () => {
    expect((await handler(authedRequest({ pathParameters }))).statusCode).toBe(401);
    expect(saveInvite).not.toHaveBeenCalled();
  });

  it("answers 404 and makes no invite for a missing surprise or someone else's", async () => {
    vi.mocked(getSurprise).mockResolvedValue(null);
    expect((await handler(authedRequest({ userId: "user-123", pathParameters }))).statusCode).toBe(404);

    vi.mocked(getSurprise).mockResolvedValue(surprise);
    expect((await handler(authedRequest({ userId: "user-999", pathParameters }))).statusCode).toBe(404);

    expect(saveInvite).not.toHaveBeenCalled();
  });

  it("refuses invites for delivered or cancelled surprises (400)", async () => {
    for (const status of ["delivered", "cancelled"] as const) {
      vi.mocked(getSurprise).mockResolvedValue({ ...surprise, status });
      expect((await handler(authedRequest({ userId: "user-123", pathParameters }))).statusCode).toBe(400);
    }
    expect(saveInvite).not.toHaveBeenCalled();
  });

  it("returns a contribute link valid for 30 days and saves only the token's hash (201)", async () => {
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    const before = Date.now();
    const res = await handler(authedRequest({ userId: "user-123", pathParameters }));
    expect(res.statusCode).toBe(201);

    const { link, expiresAt } = bodyOf(res);
    const match = /^https:\/\/surpriseme\.example\/contribute\/([A-Za-z0-9_-]{43})$/.exec(link);
    expect(match).not.toBeNull();
    const token = match![1];

    const saved = vi.mocked(saveInvite).mock.calls[0][0];
    expect(saved.surpriseId).toBe(surprise.id);
    expect(saved.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(saved)).not.toContain(token);

    const days = (Date.parse(expiresAt) - before) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(29.99);
    expect(days).toBeLessThan(30.01);
  });

  it("never writes the token or the link to the logs", async () => {
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    const res = await handler(authedRequest({ userId: "user-123", pathParameters }));
    const token = bodyOf(res).link.split("/").pop();
    const logged = JSON.stringify([vi.mocked(logger.info).mock.calls, vi.mocked(logger.warn).mock.calls]);
    expect(logged).not.toContain(token);
  });
});
