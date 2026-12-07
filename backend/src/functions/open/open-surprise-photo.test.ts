// Tests for the photo on GET /open/{token}: shown only after the reveal, as a temporary link.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listMessages } from "../../database/messages-db";
import { getSurpriseByTokenHash } from "../../database/surprises-db";
import { photoDownloadUrl } from "../../services/photos";
import { bodyOf, makeSurprise, publicRequest } from "../../test-utils/events";
import { logger } from "../../utils/logger";
import { generateToken } from "../../utils/tokens";
import { handler } from "./open-surprise";

vi.mock("../../database/surprises-db");
vi.mock("../../database/email-delivery-db");
vi.mock("../../database/messages-db");
vi.mock("../../services/photos");
vi.mock("../../utils/logger");

const token = generateToken();
const photo = { id: "22222222-2222-4222-8222-222222222222", contentType: "image/jpeg", sizeBytes: 279000 };
const withPhoto = makeSurprise({ deliverAt: "2030-12-01T09:00:00Z", photo });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.mocked(listMessages).mockResolvedValue([]);
  vi.mocked(photoDownloadUrl).mockResolvedValue("https://s3.example/signed-view");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("open-surprise: photo", () => {
  it("after the reveal, returns a temporary link to the surprise's photo", async () => {
    vi.setSystemTime(new Date("2030-12-01T09:00:00Z"));
    vi.mocked(getSurpriseByTokenHash).mockResolvedValue(withPhoto);
    const res = await handler(publicRequest({ token }));

    expect(bodyOf(res).photoUrls).toEqual(["https://s3.example/signed-view"]);
    expect(photoDownloadUrl).toHaveBeenCalledWith(withPhoto.id, photo.id);
  });

  it("before the reveal, never makes a photo link", async () => {
    vi.setSystemTime(new Date("2030-12-01T08:59:59Z"));
    vi.mocked(getSurpriseByTokenHash).mockResolvedValue(withPhoto);
    const res = await handler(publicRequest({ token }));

    expect(bodyOf(res).state).toBe("countdown");
    expect(res.body).not.toContain("s3.example");
    expect(photoDownloadUrl).not.toHaveBeenCalled();
  });

  it("returns no photo links when the surprise has no photo", async () => {
    vi.setSystemTime(new Date("2030-12-02T00:00:00Z"));
    vi.mocked(getSurpriseByTokenHash).mockResolvedValue(makeSurprise({ deliverAt: "2030-12-01T09:00:00Z" }));
    const res = await handler(publicRequest({ token }));

    expect(bodyOf(res).photoUrls).toEqual([]);
    expect(photoDownloadUrl).not.toHaveBeenCalled();
  });

  it("still opens with the messages if the photo link fails, and logs it", async () => {
    vi.setSystemTime(new Date("2030-12-02T00:00:00Z"));
    vi.mocked(getSurpriseByTokenHash).mockResolvedValue(withPhoto);
    vi.mocked(listMessages).mockResolvedValue([
      { id: "m-1", surpriseId: withPhoto.id, authorName: "Alex", text: "Hi!", hidden: false, createdAt: "2030-11-01T00:00:00Z" },
    ]);
    vi.mocked(photoDownloadUrl).mockRejectedValue(new Error("PHOTO_BUCKET_NAME is not set"));
    const res = await handler(publicRequest({ token }));

    expect(res.statusCode).toBe(200);
    expect(bodyOf(res).photoUrls).toEqual([]);
    expect(bodyOf(res).messages).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledWith("photo link failed", expect.objectContaining({ surpriseId: withPhoto.id }));
  });

  it("never sends the photo's storage location, only the link", async () => {
    vi.setSystemTime(new Date("2030-12-02T00:00:00Z"));
    vi.mocked(getSurpriseByTokenHash).mockResolvedValue(withPhoto);
    const res = await handler(publicRequest({ token }));
    expect(res.body).not.toContain(`surprises/${withPhoto.id}`);
    expect(bodyOf(res)).not.toHaveProperty("photo");
  });
});
