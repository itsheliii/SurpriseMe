import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSurprise, updateSurpriseFields } from "../../database/surprises-db";
import { authedRequest, bodyOf, makeSurprise } from "../../test-utils/events";
import { handler } from "./update-surprise";

vi.mock("../../database/surprises-db");
vi.mock("../../utils/logger");
beforeEach(() => vi.resetAllMocks());

describe("update surprise HTTP errors", () => {
  it.each(["cancelled", "delivered"] as const)("returns a JSON 400 for a %s surprise", async (status) => {
    const surprise = makeSurprise({ status });
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    const response = await handler(authedRequest({ userId: surprise.ownerId, pathParameters: { id: surprise.id }, body: '{"title":"Updated"}' }));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toContain("can't be edited");
    expect(updateSurpriseFields).not.toHaveBeenCalled();
  });
  it("returns a JSON 400 for an empty update", async () => {
    const surprise = makeSurprise();
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    const response = await handler(authedRequest({ userId: surprise.ownerId, pathParameters: { id: surprise.id }, body: '{}' }));
    expect(response.statusCode).toBe(400);
    expect(bodyOf(response).error).toBe("Nothing to update");
  });
});
