import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => { vi.resetModules(); });

it("loads the API URL and Cognito values from hosted configuration", async () => {
  const config = { authority: "https://issuer.example", clientId: "client", domain: "https://login.example", apiBaseUrl: "https://api.example" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(config))));
  const runtime = await import("./runtime-config");
  await runtime.loadAppConfig();
  expect(runtime.appConfig).toEqual(config);
});

it("rejects missing config fields and unavailable config files", async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response("{}"))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);
  const runtime = await import("./runtime-config");
  await expect(runtime.loadAppConfig()).rejects.toThrow("Missing website configuration");
  await expect(runtime.loadAppConfig()).rejects.toThrow("Unable to load");
});
