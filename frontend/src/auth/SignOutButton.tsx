import { useState } from "react";
import { signOut } from "./cognito";

export default function SignOutButton() {
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function leave() {
    setBusy(true);
    setError(false);
    try { await signOut(); }
    catch { setError(true); setBusy(false); }
  }
  return <span className="account-actions">
    <button type="button" className="sign-out-button" disabled={busy} onClick={leave}>{busy ? "Signing out…" : "Sign out"}</button>
    {error && <span role="alert">Sign-out failed. Try again.</span>}
  </span>;
}
