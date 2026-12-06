import OpenSurprise from "./pages/OpenSurprise";
import RequireAuth from "./auth/RequireAuth";
import SurpriseDetails from "./pages/SurpriseDetails";
import SignIn from "./pages/SignIn";
import CreateSurprise from "./pages/CreateSurprise";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";

export default function App() {
  // Separate screens for local development; Cognito keeps its existing callback.
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  const recipientRoute = /^\/open\/([^/]+)$/.exec(path);
  if (recipientRoute) return <OpenSurprise key={recipientRoute[1]} token={recipientRoute[1]} />;
  if (path === "/surprises/new") return <RequireAuth><CreateSurprise /></RequireAuth>;
  const surpriseRoute = /^\/surprises\/([^/]+)$/.exec(path);
  if (surpriseRoute) return <RequireAuth><SurpriseDetails id={surpriseRoute[1]} /></RequireAuth>;
  if (path === "/dashboard") return <RequireAuth><Dashboard /></RequireAuth>;
  // RequireAuth sends signed-out visitors to "/?returnTo=...", so that case still shows sign-in.
  const needsSignIn = new URLSearchParams(window.location.search).has("returnTo");
  if (path === "/auth/callback" || path === "/signin" || (path === "/" && needsSignIn)) return <SignIn />;
  if (path === "/") return <Home />;
  return (
    <main className="auth-layout">
      <h1>Page not found</h1>
      <p><a href="/">Back to home</a></p>
    </main>
  );
}
