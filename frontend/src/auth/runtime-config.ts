export interface AppConfig {
  authority: string;
  clientId: string;
  domain: string;
  apiBaseUrl: string;
  emailDeliveryEnabled?: boolean;
}

// Vite variables are used locally; CDK supplies config.json for hosted builds.
export let appConfig: Partial<AppConfig> = {
  authority: import.meta.env.VITE_COGNITO_AUTHORITY,
  clientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
  domain: import.meta.env.VITE_COGNITO_DOMAIN,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL,
  emailDeliveryEnabled: import.meta.env.VITE_EMAIL_DELIVERY_ENABLED === "true",
};

export async function loadAppConfig() {
  const response = await fetch("/config.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load website configuration.");
  const value: unknown = await response.json();
  if (!value || typeof value !== "object") throw new Error("Invalid website configuration.");
  const config = value as Record<string, unknown>;
  for (const key of ["authority", "clientId", "domain", "apiBaseUrl"] as const) {
    if (typeof config[key] !== "string" || !config[key].trim()) {
      throw new Error(`Missing website configuration: ${key}`);
    }
  }
  appConfig = config as unknown as AppConfig;
}
