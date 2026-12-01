// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import Dashboard from "./Dashboard";
import CreateSurprise from "./CreateSurprise";
import SurpriseDetails from "./SurpriseDetails";
import type { Surprise } from "@surpriseme/shared";

vi.mock("../auth/cognito", () => ({ getAccessToken: vi.fn().mockResolvedValue("access-token"), clearSession: vi.fn(), signOut: vi.fn() }));
vi.mock("../auth/runtime-config", () => ({ appConfig: { apiBaseUrl: "https://api.example" } }));

const surprise: Surprise = {
  id: "0b6f8f9e-2c1d-4c3b-9a8e-1f2d3c4b5a69", ownerId: "account-1",
  title: "Birthday surprise", recipientName: "Sam", recipientEmail: "sam@example.com",
  eventType: "birthday", revealStyle: "simple-fade", status: "draft",
  deliverAt: "2099-12-01T15:00:00Z", createdAt: "2026-11-30T12:00:00Z", updatedAt: "2026-11-30T12:00:00Z",
};
const fetchMock = vi.fn();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
let navigate: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  navigate = vi.spyOn(window.location, "assign").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("loads the dashboard through the authenticated API and links to details", async () => {
  fetchMock.mockResolvedValue(json({ surprises: [surprise] }));
  render(<Dashboard />);
  expect(await screen.findByRole("link", { name: surprise.title })).toHaveProperty("pathname", `/surprises/${surprise.id}`);
  expect(fetchMock.mock.calls[0][0].href).toBe("https://api.example/surprises");
  expect(fetchMock.mock.calls[0][1].headers.get("Authorization")).toBe("Bearer access-token");
});

it("retries dashboard failures instead of showing a misleading empty list", async () => {
  fetchMock.mockResolvedValueOnce(json({ error: "Temporarily unavailable" }, 500)).mockResolvedValueOnce(json({ surprises: [] }));
  render(<Dashboard />);
  expect((await screen.findByRole("alert")).textContent).toContain("Temporarily unavailable");
  expect(screen.queryByText("No surprises yet.")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("No surprises yet.");
});

it("creates metadata via POST, excludes unsupported content, and uses the server ID", async () => {
  fetchMock.mockResolvedValue(json(surprise, 201));
  render(<CreateSurprise />);
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: surprise.title } });
  fireEvent.change(screen.getByLabelText("Recipient name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Reveal date and time"), { target: { value: "2099-12-01T10:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/surprises/${surprise.id}`));
  const options = fetchMock.mock.calls[0][1];
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toMatchObject({ title: surprise.title, recipientName: "Sam" });
  expect(JSON.parse(options.body)).not.toHaveProperty("message");
  expect(screen.getByLabelText("Your message").closest("fieldset")?.disabled).toBe(true);
});

it("keeps form input on a failed save", async () => {
  fetchMock.mockResolvedValue(json({ error: "Save failed" }, 500));
  render(<CreateSurprise />);
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: surprise.title } });
  fireEvent.change(screen.getByLabelText("Recipient name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Reveal date and time"), { target: { value: "2099-12-01T10:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Save failed");
  expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe(surprise.title);
  expect(navigate).not.toHaveBeenCalled();
});

it("loads an existing surprise then saves with PATCH rather than creating a duplicate", async () => {
  window.history.replaceState({}, "", `/surprises/new?draft=${surprise.id}`);
  fetchMock.mockResolvedValueOnce(json({ surprise })).mockResolvedValueOnce(json({ ...surprise, title: "Changed" }));
  render(<CreateSurprise />);
  await waitFor(() => expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe(surprise.title));
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Changed" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(navigate).toHaveBeenCalled());
  expect(fetchMock.mock.calls[1][1].method).toBe("PATCH");
  expect(fetchMock.mock.calls[1][0].href).toBe(`https://api.example/surprises/${surprise.id}`);
});

it("shows not-found for inaccessible surprises", async () => {
  fetchMock.mockResolvedValue(json({ error: "Not found" }, 404));
  render(<SurpriseDetails id={surprise.id} />);
  await screen.findByRole("heading", { name: "Surprise not found" });
  expect(screen.queryByText("Edit surprise")).toBeNull();
});

it("requires explicit confirmation before link generation and copy doesn't rotate it", async () => {
  fetchMock.mockResolvedValueOnce(json({ surprise })).mockResolvedValueOnce(json({ link: "https://site.example/open/private" }));
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  render(<SurpriseDetails id={surprise.id} />);
  fireEvent.click(await screen.findByRole("button", { name: "Generate recipient link" }));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Generate new link" }));
  const input = await screen.findByLabelText("Recipient link");
  expect((input as HTMLInputElement).value).toBe("https://site.example/open/private");
  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
  await screen.findByText("Copied");
  expect(writeText).toHaveBeenCalledWith("https://site.example/open/private");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("cancels via DELETE and updates the view after a 204", async () => {
  fetchMock.mockResolvedValueOnce(json({ surprise })).mockResolvedValueOnce(new Response(null, { status: 204 }));
  render(<SurpriseDetails id={surprise.id} />);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel surprise" }));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  await screen.findByText("cancelled");
  expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  expect(screen.queryByText("Edit surprise")).toBeNull();
  expect(screen.queryByRole("button", { name: "Generate recipient link" })).toBeNull();
});
