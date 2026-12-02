import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiError } from "./client";
import { clearSession, getAccessToken } from "../auth/cognito";
import { appConfig } from "../auth/runtime-config";

vi.mock("../auth/cognito", () => ({ getAccessToken: vi.fn(), clearSession: vi.fn() }));
vi.mock("../auth/runtime-config", () => ({ appConfig: { apiBaseUrl: "https://api.example/dev" } }));
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  appConfig.apiBaseUrl = "https://api.example/dev";
  vi.mocked(getAccessToken).mockResolvedValue("access-token");
});

describe("API requests", () => {
  it("keeps the API stage path, sends the access token, and serializes JSON", async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"abc"}'));
    expect(await apiRequest("/surprises", { method: "POST", json: { title: "Hello" } })).toEqual({ id: "abc" });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url.href).toBe("https://api.example/dev/surprises");
    expect(options.headers.get("Authorization")).toBe("Bearer access-token");
    expect(options.headers.get("Content-Type")).toBe("application/json");
    expect(options.body).toBe('{"title":"Hello"}');
  });

  it("allows public requests without obtaining or sending credentials", async () => {
    fetchMock.mockResolvedValue(new Response('{"state":"countdown"}'));
    await apiRequest("/open/token", { auth: false, headers: { Authorization: "do-not-send" } });
    expect(getAccessToken).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[0][1].headers.has("Authorization")).toBe(false);
  });

  it("handles a successful empty 204 response", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await apiRequest("/surprises/abc", { method: "DELETE" })).toBeUndefined();
  });

  it.each([{ error: "Invalid input" }, { message: "Invalid input" }])("normalizes backend and gateway errors: %j", async (body) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 400 }));
    await expect(apiRequest("/surprises")).rejects.toMatchObject({ status: 400, message: "Invalid input" });
  });

  it("invalidates the local session on a protected 401", async () => {
    fetchMock.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    await expect(apiRequest("/surprises")).rejects.toMatchObject({ status: 401 });
    expect(clearSession).toHaveBeenCalledOnce();
  });

  it("doesn't log users out for public endpoint errors", async () => {
    fetchMock.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    await expect(apiRequest("/contribute/token", { auth: false })).rejects.toMatchObject({ status: 401 });
    expect(clearSession).not.toHaveBeenCalled();
  });

  it("does not make a request when authentication fails", async () => {
    vi.mocked(getAccessToken).mockRejectedValue(new Error("Sign in again"));
    await expect(apiRequest("/surprises")).rejects.toThrow("Sign in again");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports network and invalid JSON errors", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(apiRequest("/surprises")).rejects.toMatchObject({ status: 0 });
    fetchMock.mockResolvedValueOnce(new Response("<html>wrong host</html>"));
    await expect(apiRequest("/surprises")).rejects.toThrow("invalid response");
  });

  it("preserves request cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = new DOMException("Aborted", "AbortError");
    fetchMock.mockRejectedValue(error);
    await expect(apiRequest("/surprises", { signal: controller.signal })).rejects.toBe(error);
  });

  it("rejects external URLs, stage escapes, and missing configuration", async () => {
    for (const path of ["https://evil.example", "//evil.example", "/../outside", "/%2e%2e/outside"]) {
      await expect(apiRequest(path)).rejects.toBeInstanceOf(ApiError);
    }
    appConfig.apiBaseUrl = "";
    await expect(apiRequest("/surprises")).rejects.toThrow("isn't configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
