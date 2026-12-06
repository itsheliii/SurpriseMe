// Tests for upload-photo.ts, which serves two routes:
//   POST /surprises/{id}/photos/upload-url  -> a temporary link to upload one photo straight to S3
//   POST /surprises/{id}/photos/confirm     -> check the uploaded file, then attach it to the surprise
// S3 and the link signer are faked, so nothing touches AWS.
import { HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { LIMITS } from "@surpriseme/shared";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSurprise, saveSurprisePhoto } from "../../database/surprises-db";
import { authedRequest, bodyOf, makeSurprise } from "../../test-utils/events";
import { handler } from "./upload-photo";

vi.mock("../../database/surprises-db");
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: vi.fn() }));

const s3Mock = mockClient(S3Client);
const surprise = makeSurprise({ deliverAt: "2030-12-01T09:00:00Z" });
const pathParameters = { id: surprise.id };
const UPLOAD = "POST /surprises/{id}/photos/upload-url";
const CONFIRM = "POST /surprises/{id}/photos/confirm";
const photoId = "22222222-2222-4222-8222-222222222222";

// userId null = not logged in.
function call(routeKey: string, body: unknown, userId: string | null = "user-123") {
  return handler(authedRequest({
    userId: userId ?? undefined, pathParameters, routeKey,
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}

function notFoundError() {
  return new S3ServiceException({ name: "NotFound", $fault: "client", $metadata: { httpStatusCode: 404 }, message: "Not Found" });
}

beforeEach(() => {
  vi.resetAllMocks();
  s3Mock.reset();
  vi.stubEnv("PHOTO_BUCKET_NAME", "photos-test");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-11-01T00:00:00Z")); // before delivery
  vi.mocked(getSurprise).mockResolvedValue(surprise);
  vi.mocked(getSignedUrl).mockResolvedValue("https://s3.example/signed-upload");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("upload-photo: both routes", () => {
  it("reject a request that is not logged in (401)", async () => {
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 }, null)).statusCode).toBe(401);
    expect((await call(CONFIRM, { photoId }, null)).statusCode).toBe(401);
  });

  it("answer 404 for a missing surprise or someone else's", async () => {
    vi.mocked(getSurprise).mockResolvedValue(null);
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 })).statusCode).toBe(404);

    vi.mocked(getSurprise).mockResolvedValue(surprise);
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 }, "user-999")).statusCode).toBe(404);
    expect((await call(CONFIRM, { photoId }, "user-999")).statusCode).toBe(404);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("answer 500 without details when the bucket setting is missing", async () => {
    vi.stubEnv("PHOTO_BUCKET_NAME", "");
    const res = await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("PHOTO_BUCKET_NAME");
  });

  it("reject a body that is not valid JSON (400)", async () => {
    expect((await call(UPLOAD, "{not json")).statusCode).toBe(400);
  });
});

describe("upload-photo: getting an upload link", () => {
  it("rejects other file types and files over 5 MB (400)", async () => {
    expect((await call(UPLOAD, { contentType: "image/gif", sizeBytes: 1000 })).statusCode).toBe(400);
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: LIMITS.maxPhotoSizeBytes + 1 })).statusCode).toBe(400);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("refuses for delivered or cancelled surprises, or after delivery time (400)", async () => {
    for (const status of ["delivered", "cancelled"] as const) {
      vi.mocked(getSurprise).mockResolvedValue({ ...surprise, status });
      expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 })).statusCode).toBe(400);
    }
    vi.mocked(getSurprise).mockResolvedValue(surprise);
    vi.setSystemTime(new Date("2030-12-01T09:00:00Z"));
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 })).statusCode).toBe(400);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("refuses when the surprise already has a photo (400)", async () => {
    vi.mocked(getSurprise).mockResolvedValue({ ...surprise, photo: { id: photoId, contentType: "image/png", sizeBytes: 1 } });
    expect((await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 })).statusCode).toBe(400);
  });

  it("returns a 5-minute link locked to this surprise, this file type and size (200)", async () => {
    const res = await call(UPLOAD, { contentType: "image/png", sizeBytes: 1000 });
    expect(res.statusCode).toBe(200);
    const { uploadUrl, photoId: newId } = bodyOf(res);
    expect(uploadUrl).toBe("https://s3.example/signed-upload");
    expect(newId).toMatch(/^[0-9a-f-]{36}$/);

    const [, command, options] = vi.mocked(getSignedUrl).mock.calls[0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect((command as PutObjectCommand).input).toMatchObject({
      Bucket: "photos-test",
      Key: `surprises/${surprise.id}/${newId}`,
      ContentType: "image/png",
      ContentLength: 1000,
      IfNoneMatch: "*", // can't overwrite an existing file
    });
    expect(options?.expiresIn).toBe(300);
  });
});

describe("upload-photo: confirming an upload", () => {
  it("rejects a photo id that is not a UUID (400)", async () => {
    expect((await call(CONFIRM, { photoId: "abc" })).statusCode).toBe(400);
    expect(s3Mock.commandCalls(HeadObjectCommand)).toHaveLength(0);
  });

  it("answers 400 when the file was never uploaded", async () => {
    s3Mock.on(HeadObjectCommand).rejects(notFoundError());
    const res = await call(CONFIRM, { photoId });
    expect(res.statusCode).toBe(400);
    expect(bodyOf(res).error).toBe("Upload the photo before confirming it");
    expect(saveSurprisePhoto).not.toHaveBeenCalled();
  });

  it("answers 400 when the uploaded file has the wrong type or size", async () => {
    s3Mock.on(HeadObjectCommand).resolves({ ContentType: "image/gif", ContentLength: 1000 });
    expect((await call(CONFIRM, { photoId })).statusCode).toBe(400);
    s3Mock.on(HeadObjectCommand).resolves({ ContentType: "image/png", ContentLength: LIMITS.maxPhotoSizeBytes + 1 });
    expect((await call(CONFIRM, { photoId })).statusCode).toBe(400);
    expect(saveSurprisePhoto).not.toHaveBeenCalled();
  });

  it("checks the right file, then attaches the photo to the surprise (200)", async () => {
    s3Mock.on(HeadObjectCommand).resolves({ ContentType: "image/jpeg", ContentLength: 2048 });
    const res = await call(CONFIRM, { photoId });

    expect(res.statusCode).toBe(200);
    const photo = { id: photoId, contentType: "image/jpeg", sizeBytes: 2048 };
    expect(bodyOf(res)).toEqual(photo);
    expect(s3Mock.commandCalls(HeadObjectCommand)[0].args[0].input).toEqual({
      Bucket: "photos-test",
      Key: `surprises/${surprise.id}/${photoId}`,
    });
    expect(saveSurprisePhoto).toHaveBeenCalledWith(surprise, photo, `surprises/${surprise.id}/${photoId}`);
  });

  it("confirming the same photo twice is fine and changes nothing", async () => {
    const photo = { id: photoId, contentType: "image/png", sizeBytes: 1000 };
    vi.mocked(getSurprise).mockResolvedValue({ ...surprise, photo });
    const res = await call(CONFIRM, { photoId });
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual(photo);
    expect(s3Mock.commandCalls(HeadObjectCommand)).toHaveLength(0);
    expect(saveSurprisePhoto).not.toHaveBeenCalled();
  });

  it("refuses to confirm after delivery time (400)", async () => {
    vi.setSystemTime(new Date("2030-12-01T09:00:00Z"));
    expect((await call(CONFIRM, { photoId })).statusCode).toBe(400);
    expect(saveSurprisePhoto).not.toHaveBeenCalled();
  });

  it("answers 500 without details for any other storage error", async () => {
    s3Mock.on(HeadObjectCommand).rejects(new Error("S3 is down"));
    const res = await call(CONFIRM, { photoId });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("S3");
  });
});
