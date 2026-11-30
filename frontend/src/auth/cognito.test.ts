import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signinRedirect: vi.fn(),
  signinRedirectCallback: vi.fn(),
  getUser: vi.fn(),
  removeUser: vi.fn(),
}));
vi.mock("oidc-client-ts", () => ({
  UserManager: class {
    signinRedirect = mocks.signinRedirect;
    signinRedirectCallback = mocks.signinRedirectCallback;
    getUser = mocks.getUser;
    removeUser = mocks.removeUser;
  },
  WebStorageStateStore: class {},
}));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv("VITE_COGNITO_AUTHORITY", "https://issuer.example");
  vi.stubEnv("VITE_COGNITO_CLIENT_ID", "public-client");
  vi.stubEnv("VITE_COGNITO_DOMAIN", "https://login.example");
  vi.stubGlobal("window", {
    location: { origin: "http://localhost:5173", pathname: "/", assign: vi.fn() },
    sessionStorage: { setItem: vi.fn(), getItem: vi.fn(), removeItem: vi.fn() },
    dispatchEvent: vi.fn(),
    history: { replaceState: vi.fn() },
  });
  vi.stubGlobal("document", { title: "SurpriseMe" });
});

describe("hosted sign-in", () => {
  it("does not start authentication when configuration is missing", async () => {
    vi.stubEnv("VITE_COGNITO_CLIENT_ID", "");
    const auth = await import("./cognito");
    expect(() => auth.signIn()).toThrow("isn't configured");
    expect(mocks.signinRedirect).not.toHaveBeenCalled();
  });

  it("handles a callback once and removes its query parameters", async () => {
    window.location.pathname = "/auth/callback";
    const user = { expired: false };
    mocks.signinRedirectCallback.mockResolvedValue(user);
    const auth = await import("./cognito");
    expect(await Promise.all([auth.getSession(), auth.getSession()])).toEqual([user, user]);
    expect(mocks.signinRedirectCallback).toHaveBeenCalledTimes(1);
    expect(window.history.replaceState).toHaveBeenCalledWith({}, "SurpriseMe", "/");
  });

  it("does not restore an expired session", async () => {
    mocks.getUser.mockResolvedValue({ expired: true });
    const auth = await import("./cognito");
    expect(await auth.getSession()).toBeNull();
  });

  it("cleans up the URL even when Cognito rejects the callback", async () => {
    window.location.pathname = "/auth/callback";
    mocks.signinRedirectCallback.mockRejectedValue(new Error("Invalid state"));
    const auth = await import("./cognito");
    await expect(auth.getSession()).rejects.toThrow("Invalid state");
    expect(window.history.replaceState).toHaveBeenCalled();
  });
});


describe("session freshness and navigation", () => {
  it("reads the current session again instead of caching a signed-in user", async () => {
    mocks.getUser.mockResolvedValueOnce({ expired: false, access_token: "current" }).mockResolvedValueOnce({ expired: true });
    const auth = await import("./cognito");
    expect(await auth.getAccessToken()).toBe("current");
    await expect(auth.getAccessToken()).rejects.toThrow("session has expired");
    expect(mocks.removeUser).toHaveBeenCalledOnce();
    expect(window.dispatchEvent).toHaveBeenCalled();
  });

  it("clears the session on sign-out and uses Cognito's logout URL", async () => {
    const auth = await import("./cognito");
    await auth.signOut();
    expect(mocks.removeUser).toHaveBeenCalledOnce();
    const url = new URL(vi.mocked(window.location.assign).mock.calls[0][0] as string);
    expect(url.origin).toBe("https://login.example");
    expect(url.searchParams.get("logout_uri")).toBe("http://localhost:5173/");
  });

  it("only accepts local creator destinations after login", async () => {
    const { safeReturnTo } = await import("./cognito");
    expect(safeReturnTo("/surprises/new?draft=abc")).toBe("/surprises/new?draft=abc");
    for (const value of ["https://evil.example", "//evil.example", "/auth/callback", "/contribute/token", "/surprises/abc#fragment"]) {
      expect(safeReturnTo(value)).toBe("/dashboard");
    }
  });
});
