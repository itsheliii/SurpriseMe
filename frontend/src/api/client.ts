import { appConfig } from "../auth/runtime-config";
import { clearSession, getAccessToken } from "../auth/cognito";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

type ApiOptions = Omit<RequestInit, "body"> & {
  json?: unknown;
  /** Public recipient/contribution requests must explicitly set auth: false. */
  auth?: boolean;
};

// Returns undefined for successful empty responses (including DELETE's 204).
export async function apiRequest<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  if (!appConfig.apiBaseUrl) throw new ApiError(0, "The API isn't configured yet.");
  // Accept API-relative paths only, so credentials cannot be sent to arbitrary URLs.
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\\#]/.test(path)) {
    throw new ApiError(0, "Invalid API path.");
  }
  const base = new URL(appConfig.apiBaseUrl.replace(/\/$/, "") + "/");
  const url = new URL(path.slice(1), base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new ApiError(0, "Invalid API path.");
  const { auth = true, json, headers: suppliedHeaders, ...init } = options;
  const headers = new Headers(suppliedHeaders);
  headers.set("Accept", "application/json");
  headers.delete("Authorization");
  if (auth) headers.set("Authorization", `Bearer ${await getAccessToken()}`);
  if (json !== undefined) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, body: json === undefined ? undefined : JSON.stringify(json), credentials: "omit", redirect: "error" });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(0, "Couldn't reach the server. Check your connection and try again.");
  }
  if (response.status === 401 && auth) {
    await clearSession();
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }
  const text = response.status === 204 ? "" : await response.text();
  let data: unknown;
  try { data = text ? JSON.parse(text) : undefined; }
  catch {
    if (response.ok) throw new ApiError(response.status, "The server returned an invalid response.");
  }
  if (!response.ok) {
    const body = data as { error?: unknown; message?: unknown } | undefined;
    const message = typeof body?.error === "string" ? body.error : typeof body?.message === "string" ? body.message : "The request failed. Please try again.";
    throw new ApiError(response.status, message);
  }
  return data as T;
}
