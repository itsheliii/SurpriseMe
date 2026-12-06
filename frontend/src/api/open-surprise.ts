import type { OpenSurpriseResponse } from "@surpriseme/shared";
import { apiRequest } from "./client";

export function openSurprise(token: string, signal?: AbortSignal) {
  return apiRequest<OpenSurpriseResponse>(`/open/${encodeURIComponent(token)}`, {
    auth: false, cache: "no-store", signal,
  });
}
