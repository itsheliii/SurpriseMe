// Tests for DELETE /surprises/{id} (delete-surprise.ts): the owner cancels a surprise.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSurprise, setSurpriseStatus } from "../../database/surprises-db";
import { authedRequest, makeSurprise } from "../../test-utils/events";
import { handler } from "./delete-surprise";

vi.mock("../../database/surprises-db");
vi.mock("../../utils/logger");

const surprise = makeSurprise();
const pathParameters = { id: surprise.id };

beforeEach(() => {
  vi.resetAllMocks();
});

describe("delete-surprise", () => {
  it("rejects a request that is not logged in (401)", async () => {
    expect((await handler(authedRequest({ pathParameters }))).statusCode).toBe(401);
    expect(setSurpriseStatus).not.toHaveBeenCalled();
  });

  it("rejects an invalid id (400)", async () => {
    const res = await handler(authedRequest({ userId: "user-123", pathParameters: { id: "abc" } }));
    expect(res.statusCode).toBe(400);
  });

  it("answers 404 and changes nothing for a missing surprise or someone else's", async () => {
    vi.mocked(getSurprise).mockResolvedValue(null);
    expect((await handler(authedRequest({ userId: "user-123", pathParameters }))).statusCode).toBe(404);

    vi.mocked(getSurprise).mockResolvedValue(surprise);
    expect((await handler(authedRequest({ userId: "user-999", pathParameters }))).statusCode).toBe(404);

    expect(setSurpriseStatus).not.toHaveBeenCalled();
  });

  it("cancels (keeps the record, status 'cancelled') and answers 204 with no body", async () => {
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    const res = await handler(authedRequest({ userId: "user-123", pathParameters }));
    expect(res.statusCode).toBe(204);
    expect(res.body).toBeUndefined();
    expect(setSurpriseStatus).toHaveBeenCalledWith(surprise.id, "cancelled");
  });

  it("answers 500 without details when the database fails", async () => {
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    vi.mocked(setSurpriseStatus).mockRejectedValue(new Error("DynamoDB is down"));
    const res = await handler(authedRequest({ userId: "user-123", pathParameters }));
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("DynamoDB");
  });
});
