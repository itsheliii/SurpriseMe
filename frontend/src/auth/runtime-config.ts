interface CognitoConfig {
  authority: string;
  clientId: string;
  domain: string;
}

export let cognitoConfig: Partial<CognitoConfig> = {
  authority: import.meta.env.VITE_COGNITO_AUTHORITY,
  clientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
  domain: import.meta.env.VITE_COGNITO_DOMAIN,
};

export async function loadCognitoConfig() {
  const response = await fetch("/config.json");
  if (!response.ok) throw new Error("Unable to load website configuration.");
  cognitoConfig = await response.json();
}
