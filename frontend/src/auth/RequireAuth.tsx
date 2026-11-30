import { useEffect, useState, type ReactNode } from "react";
import { getSession, SESSION_CHANGED } from "./cognito";

export default function RequireAuth({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function check() {
      try {
        const user = await getSession();
        if (!active) return;
        clearTimeout(timer);
        if (!user) {
          setReady(false);
          const returnTo = window.location.pathname + window.location.search;
          window.location.replace(`/?returnTo=${encodeURIComponent(returnTo)}`);
          return;
        }
        setReady(true);
        setError(false);
        if (user.expires_at) {
          timer = setTimeout(() => { void check(); }, Math.min(Math.max(0, user.expires_at * 1000 - Date.now()) + 100, 2_147_483_647));
        }
      } catch {
        if (active) { setReady(false); setError(true); }
      }
    }
    void check();
    window.addEventListener(SESSION_CHANGED, check);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener(SESSION_CHANGED, check);
      window.removeEventListener("focus", check);
    };
  }, []);

  if (error) return <main className="auth-layout"><p role="alert">Your session couldn't be checked. Please refresh or sign in again.</p><a href="/">Go to sign in</a></main>;
  if (!ready) return <main className="auth-layout"><p role="status">Checking your session…</p></main>;
  return children;
}
