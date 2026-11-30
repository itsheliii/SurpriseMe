import { randomUUID } from "node:crypto";
import { HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { uploadUrlRequestSchema } from "@surpriseme/shared";
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { z } from "zod";
import { getSurprise, saveSurprisePhoto } from "../../database/surprises-db";
import { getUserId } from "../../utils/auth";
import { badRequest, json, notFound, toResponse } from "../../utils/errors";
import { parseSurpriseId } from "../../utils/ids";

const s3 = new S3Client({ requestChecksumCalculation: "WHEN_REQUIRED" });
const confirmSchema = z.object({ photoId: z.string().uuid() });

function parseBody(raw: string | undefined): unknown {
  try {
    return JSON.parse(raw ?? "");
  } catch {
    throw badRequest("Body must be valid JSON");
  }
}

export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer) {
  try {
    const ownerId = getUserId(event);
    const id = parseSurpriseId(event.pathParameters?.id);
    const surprise = await getSurprise(id);
    if (!surprise || surprise.ownerId !== ownerId) throw notFound("Surprise not found");

    const body = parseBody(event.body);
    const bucketName = process.env.PHOTO_BUCKET_NAME;
    if (!bucketName) throw new Error("PHOTO_BUCKET_NAME is not set");

    if (event.routeKey === "POST /surprises/{id}/photos/confirm") {
      const parsed = confirmSchema.safeParse(body);
      if (!parsed.success) throw badRequest("Invalid photo ID");
      const { photoId } = parsed.data;
      if (surprise.photo?.id === photoId) return json(200, surprise.photo);
      checkCanUpload(surprise);

      const key = photoKey(id, photoId);
      const object = await s3.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }))
        .catch((error: unknown) => {
          if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) {
            throw badRequest("Upload the photo before confirming it");
          }
          throw error;
        });
      const metadata = uploadUrlRequestSchema.safeParse({
        contentType: object.ContentType,
        sizeBytes: object.ContentLength,
      });
      if (!metadata.success) throw badRequest("Unsupported photo type or size");
      const photo = { id: photoId, ...metadata.data };
      await saveSurprisePhoto(surprise, photo, key);
      return json(200, photo);
    }

    checkCanUpload(surprise);
    const parsed = uploadUrlRequestSchema.safeParse(body);
    if (!parsed.success) throw badRequest("Choose a JPEG, PNG, or WebP photo up to 5 MB");

    const photoId = randomUUID();
    const { contentType, sizeBytes } = parsed.data;
    const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
      Bucket: bucketName,
      Key: photoKey(id, photoId),
      ContentType: contentType,
      ContentLength: sizeBytes,
      IfNoneMatch: "*",
    }), {
      expiresIn: 300,
      signableHeaders: new Set(["content-type", "content-length", "if-none-match"]),
    });
    return json(200, { uploadUrl, photoId });
  } catch (error) {
    return toResponse(error);
  }
}

function checkCanUpload(surprise: NonNullable<Awaited<ReturnType<typeof getSurprise>>>) {
  if (surprise.status === "cancelled" || surprise.status === "delivered" ||
      Date.parse(surprise.deliverAt) <= Date.now()) {
    throw badRequest("Photos can only be added before the reveal");
  }
  if (surprise.photo) throw badRequest("This surprise already has a photo");
}

function photoKey(surpriseId: string, photoId: string) {
  return `surprises/${surpriseId}/${photoId}`;
}
