import { UserManager, WebStorageStateStore } from "oidc-client-ts";
import { appConfig } from "./runtime-config";

const { authority, clientId, domain } = appConfig;
const redirectUri = `${window.location.origin}/auth/callback`;
export const SESSION_CHANGED = "surpriseme:session-changed";
const RETURN_TO_KEY = "surpriseme:return-to";

const manager = authority && clientId && domain ? new UserManager({
  authority,
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: "openid email profile",
  userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  // Expired sessions require sign-in again; no hidden iframe/token renewal.
  automaticSilentRenew: false,
  loadUserInfo: false,
}) : null;

function requireManager() {
  if (!manager) throw new Error("Sign-in isn't configured yet. Please try again later.");
  return manager;
}

// Only allow known, same-site creator pages as post-login destinations.
export function safeReturnTo(value: string | null): string {
  if (!value || /[\\\\#]/.test(value)) return "/dashboard";
  const path = value.split("?")[0];
  return path === "/dashboard" || /^\/surprises\/[^/?]+$/.test(path)
    ? value : "/dashboard";
}

export function signIn() {
  const auth = requireManager();
  const requested = new URLSearchParams(window.location.search).get("returnTo");
  window.sessionStorage.setItem(RETURN_TO_KEY, safeReturnTo(requested));
  return auth.signinRedirect();
}

export function consumeReturnTo() {
  const destination = safeReturnTo(window.sessionStorage.getItem(RETURN_TO_KEY));
  window.sessionStorage.removeItem(RETURN_TO_KEY);
  return destination;
}

// Only cache the one-time callback exchange, not normal session reads.
let callbackPromise: ReturnType<UserManager["signinRedirectCallback"]> | undefined;
export async function getSession() {
  if (!manager) return null;
  let user;
  if (window.location.pathname === "/auth/callback") {
    callbackPromise ??= manager.signinRedirectCallback().finally(() => {
      window.history.replaceState({}, document.title, "/");
    });
    user = await callbackPromise;
  } else {
    user = await manager.getUser();
  }
  if (!user || user.expired) return null;
  return user;
}

export class AuthenticationRequiredError extends Error {
  constructor() { super("Your session has expired. Please sign in again."); }
}

export async function clearSession() {
  try {
    await manager?.removeUser();
  } finally {
    window.dispatchEvent(new Event(SESSION_CHANGED));
  }
}

export async function getAccessToken(): Promise<string> {
  const user = await getSession();
  if (!user?.access_token) {
    await clearSession();
    throw new AuthenticationRequiredError();
  }
  return user.access_token;
}

export async function signOut() {
  if (!domain || !clientId) throw new Error("Sign-in isn't configured yet. Please try again later.");
  await requireManager().removeUser();
  const url = new URL("/logout", domain);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("logout_uri", `${window.location.origin}/`);
  window.location.assign(url);
}
