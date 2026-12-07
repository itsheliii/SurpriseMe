// Tests for services/photos.ts: photo locations and temporary view links.
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PRESIGNED_URL_SECONDS } from "@surpriseme/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { photoDownloadUrl, photoKey } from "./photos";

vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("PHOTO_BUCKET_NAME", "photos-test");
});

describe("photoKey", () => {
  it("keeps every photo under its surprise", () => {
    expect(photoKey("s-1", "p-1")).toBe("surprises/s-1/p-1");
  });
});

describe("photoDownloadUrl", () => {
  it("makes a 15-minute link to view exactly this photo", async () => {
    vi.mocked(getSignedUrl).mockResolvedValue("https://s3.example/signed-view");
    expect(await photoDownloadUrl("s-1", "p-1")).toBe("https://s3.example/signed-view");

    const [, command, options] = vi.mocked(getSignedUrl).mock.calls[0];
    expect(command).toBeInstanceOf(GetObjectCommand); // view only, never upload or delete
    expect((command as GetObjectCommand).input).toEqual({ Bucket: "photos-test", Key: "surprises/s-1/p-1" });
    expect(options?.expiresIn).toBe(PRESIGNED_URL_SECONDS);
    expect(PRESIGNED_URL_SECONDS).toBe(15 * 60);
  });

  it("fails clearly when the bucket setting is missing", async () => {
    vi.stubEnv("PHOTO_BUCKET_NAME", "");
    await expect(photoDownloadUrl("s-1", "p-1")).rejects.toThrow("PHOTO_BUCKET_NAME is not set");
    expect(getSignedUrl).not.toHaveBeenCalled();
  });
});
