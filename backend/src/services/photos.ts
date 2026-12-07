// The ONE place that knows where photos live in S3 and makes temporary links to them.
// The bucket is private: browsers only ever get short-lived signed links.
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PRESIGNED_URL_SECONDS } from "@surpriseme/shared";

const s3 = new S3Client({});

// Where a surprise's photo is stored in the bucket.
export function photoKey(surpriseId: string, photoId: string): string {
  return `surprises/${surpriseId}/${photoId}`;
}

// A temporary link to VIEW one photo. Expires after PRESIGNED_URL_SECONDS (15 minutes).
export async function photoDownloadUrl(surpriseId: string, photoId: string): Promise<string> {
  const bucket = process.env.PHOTO_BUCKET_NAME;
  if (!bucket) throw new Error("PHOTO_BUCKET_NAME is not set");
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: photoKey(surpriseId, photoId) }),
    { expiresIn: PRESIGNED_URL_SECONDS },
  );
}
