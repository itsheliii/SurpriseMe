import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { loadAppConfig } from "./auth/runtime-config";
import "./styles/theme.css";

const root = createRoot(document.getElementById("root")!);

async function start() {
  if (import.meta.env.MODE === "cdk") await loadAppConfig();
  const { default: App } = await import("./App");
  root.render(<StrictMode><App /></StrictMode>);
}

void start().catch(error => {
  console.error(error);
  root.render(<main role="alert">SurpriseMe could not load. Try refreshing the page.</main>);
});

