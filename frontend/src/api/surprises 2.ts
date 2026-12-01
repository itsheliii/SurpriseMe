import type { CreateSurpriseInput, Surprise, UpdateSurpriseInput } from "@surpriseme/shared";
import { apiRequest } from "./client";

const pathFor = (id: string) => `/surprises/${encodeURIComponent(id)}`;

export async function listSurprises(signal?: AbortSignal): Promise<Surprise[]> {
  const result = await apiRequest<{ surprises: Surprise[] }>("/surprises", { signal });
  return result.surprises;
}
export async function getSurprise(id: string, signal?: AbortSignal): Promise<Surprise> {
  const result = await apiRequest<{ surprise: Surprise }>(pathFor(id), { signal });
  return result.surprise;
}
export function createSurprise(input: CreateSurpriseInput): Promise<Surprise> {
  return apiRequest("/surprises", { method: "POST", json: input });
}
export function updateSurprise(id: string, input: UpdateSurpriseInput): Promise<Surprise> {
  return apiRequest(pathFor(id), { method: "PATCH", json: input });
}
export function cancelSurprise(id: string): Promise<void> {
  return apiRequest(pathFor(id), { method: "DELETE" });
}
export async function createShareLink(id: string): Promise<string> {
  const result = await apiRequest<{ link: string }>(`${pathFor(id)}/share-link`, { method: "POST" });
  return result.link;
}
export function requestError(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
