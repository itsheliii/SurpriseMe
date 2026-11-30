import type { PhotoAttachment } from "@surpriseme/shared";
import { apiRequest } from "./client";

export async function uploadPhoto(id: string, file: File): Promise<PhotoAttachment> {
  const path = `/surprises/${encodeURIComponent(id)}/photos`;
  const { uploadUrl, photoId } = await apiRequest<{ uploadUrl: string; photoId: string }>(
    `${path}/upload-url`,
    { method: "POST", json: { contentType: file.type, sizeBytes: file.size } },
  );

  const upload = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type, "If-None-Match": "*" },
    body: file,
  });
  if (!upload.ok) throw new Error("The photo couldn't be uploaded. Try again.");

  return apiRequest(`${path}/confirm`, { method: "POST", json: { photoId } });
}
