// @vitest-environment happy-dom
// Tests for writing a message on the create page: it is saved through
// POST /surprises/{id}/messages after the surprise itself is created.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Surprise } from "@surpriseme/shared";
import CreateSurprise from "./CreateSurprise";

vi.mock("../auth/cognito", () => ({ getAccessToken: vi.fn().mockResolvedValue("access-token"), clearSession: vi.fn(), signOut: vi.fn() }));
vi.mock("../auth/runtime-config", () => ({ appConfig: { apiBaseUrl: "https://api.example" } }));

const surprise: Surprise = {
  id: "0b6f8f9e-2c1d-4c3b-9a8e-1f2d3c4b5a69", ownerId: "account-1",
  title: "Birthday surprise", recipientName: "Sam",
  eventType: "birthday", revealStyle: "simple-fade", status: "draft",
  deliverAt: "2099-12-01T15:00:00Z", createdAt: "2026-11-30T12:00:00Z", updatedAt: "2026-11-30T12:00:00Z",
};
const fetchMock = vi.fn();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
let navigate: ReturnType<typeof vi.spyOn>;

function fillDetails() {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: surprise.title } });
  fireEvent.change(screen.getByLabelText("Recipient name"), { target: { value: "Sam" } });
  fireEvent.change(screen.getByLabelText("Reveal date and time"), { target: { value: "2099-12-01T10:00" } });
}
const requests = () => fetchMock.mock.calls.map(([url, options]) => ({ url: String(url), method: options.method, body: options.body && JSON.parse(options.body) }));

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/surprises/new");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  navigate = vi.spyOn(window.location, "assign").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("lets the creator type a message and a From name", () => {
  render(<CreateSurprise />);
  const box = screen.getByLabelText("Your message") as HTMLTextAreaElement;
  expect(box.disabled).toBe(false);
  fireEvent.change(box, { target: { value: "Happy birthday!" } });
  expect(box.value).toBe("Happy birthday!");
  expect(screen.queryByText(/coming soon/i)).toBeNull();
});

it("creates the surprise first, then saves the message on it", async () => {
  fetchMock
    .mockResolvedValueOnce(json(surprise, 201))
    .mockResolvedValueOnce(json({ id: "m-1", surpriseId: surprise.id, authorName: "Alex", text: "Happy birthday!", hidden: false, createdAt: "x" }, 201));
  render(<CreateSurprise />);
  fillDetails();
  fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "  Alex " } });
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: " Happy birthday! " } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));

  await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/surprises/${surprise.id}`));
  const [create, addMessage] = requests();
  expect(create).toMatchObject({ url: "https://api.example/surprises", method: "POST" });
  expect(create.body).not.toHaveProperty("message");
  expect(addMessage).toEqual({
    url: `https://api.example/surprises/${surprise.id}/messages`,
    method: "POST",
    body: { authorName: "Alex", text: "Happy birthday!" },
  });
  expect(fetchMock.mock.calls[1][1].headers.get("Authorization")).toBe("Bearer access-token");
});

it("asks for a From name before saving anything when a message is written", async () => {
  render(<CreateSurprise />);
  fillDetails();
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "Happy birthday!" } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));

  expect((await screen.findByRole("alert")).textContent).toContain("From");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("sends no message when the message box is empty", async () => {
  fetchMock.mockResolvedValueOnce(json(surprise, 201));
  render(<CreateSurprise />);
  fillDetails();
  fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "Alex" } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));

  await waitFor(() => expect(navigate).toHaveBeenCalled());
  expect(requests()).toHaveLength(1);
});

it("shows the server's error and stays on the page if the message can't be saved", async () => {
  fetchMock
    .mockResolvedValueOnce(json(surprise, 201))
    .mockResolvedValueOnce(json({ error: "This Surprise already has the maximum number of messages" }, 400));
  render(<CreateSurprise />);
  fillDetails();
  fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "Alex" } });
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "Hi" } });
  fireEvent.click(screen.getByRole("button", { name: "Create surprise" }));

  expect((await screen.findByRole("alert")).textContent).toContain("maximum number of messages");
  expect(navigate).not.toHaveBeenCalled();
});
