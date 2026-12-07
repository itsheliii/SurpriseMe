// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OpenedSurpriseResponse } from "@surpriseme/shared";
import OpenSurprise from "./OpenSurprise";
import { getAccessToken } from "../auth/cognito";

vi.mock("../auth/cognito", () => ({ getAccessToken: vi.fn(), clearSession: vi.fn() }));
vi.mock("../auth/runtime-config", () => ({ appConfig: { apiBaseUrl: "https://api.example" } }));
const token = "a".repeat(43);
const fetchMock = vi.fn();
const opened: OpenedSurpriseResponse = {
  state: "open", title: "A birthday gift", eventType: "birthday", revealStyle: "confetti", recipientName: "Sam",
  messages: [{ id: "m1", authorName: "Alex", text: "Happy birthday, Sam!", hidden: true }], photoUrls: ["https://photos.example/image.jpg"], giftCards: [],
};
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const settle = () => act(async () => {});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2030-01-01T12:00:00Z"));
  vi.clearAllMocks(); fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("opens publicly without fetching credentials and waits for the recipient's click", async () => {
  fetchMock.mockResolvedValueOnce(response(opened));
  render(<OpenSurprise token={token} />); await settle();
  expect(screen.queryByText(opened.messages[0].text)).toBeNull();
  expect(getAccessToken).not.toHaveBeenCalled();
  expect(fetchMock.mock.calls[0][0].href).toBe(`https://api.example/open/${token}`);
  expect(fetchMock.mock.calls[0][1].headers.has("Authorization")).toBe(false);
  expect(fetchMock.mock.calls[0][1].cache).toBe("no-store");
  fireEvent.click(screen.getByRole("button", { name: "Open your surprise" }));
  expect(screen.getByRole("heading", { name: "Happy Birthday!" })).toBeTruthy();
  expect(screen.getByText(opened.messages[0].text)).toBeTruthy();
  expect(screen.getByAltText("Surprise photo 1").getAttribute("src")).toBe(opened.photoUrls[0]);
});

it("counts down, rechecks at zero, and never reveals on clock alone", async () => {
  const countdown = { state: "countdown", recipientName: "Sam", deliverAt: "2030-01-01T12:00:02Z" };
  fetchMock.mockResolvedValueOnce(response(countdown)).mockResolvedValueOnce(response(countdown)).mockResolvedValueOnce(response(opened));
  render(<OpenSurprise token={token} />); await settle();
  expect(screen.getByRole("timer").textContent).toContain("02Seconds");
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Open your surprise" })).toBeNull();
  expect(screen.getByText("Checking whether your surprise is ready…")).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(screen.getByRole("button", { name: "Open your surprise" })).toBeTruthy();
});

it("shows a generic not-found page for unknown or cancelled links", async () => {
  fetchMock.mockResolvedValueOnce(response({ error: "Not found" }, 404));
  render(<OpenSurprise token="invalid" />); await settle();
  expect(screen.getByRole("heading", { name: "This gift couldn't be found." })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Open your surprise" })).toBeNull();
});

it("retries network failures without requiring login", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(response(opened));
  render(<OpenSurprise token={token} />); await settle();
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" })); await settle();
  expect(screen.getByRole("button", { name: "Open your surprise" })).toBeTruthy();
});

it("refreshes locked messages from the server instead of inventing their contents", async () => {
  const locked = { ...opened, messages: [{ ...opened.messages[0], text: "", unlockAt: "2030-01-01T12:00:10Z" }] };
  fetchMock.mockResolvedValueOnce(response(locked)).mockResolvedValueOnce(response(opened));
  render(<OpenSurprise token={token} />); await settle();
  fireEvent.click(screen.getByRole("button", { name: "Open your surprise" }));
  expect(screen.queryByText(opened.messages[0].text)).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
  expect(screen.getByText(opened.messages[0].text)).toBeTruthy();
});

it("handles an opened surprise with no content", async () => {
  fetchMock.mockResolvedValueOnce(response({ ...opened, messages: [], photoUrls: [] }));
  render(<OpenSurprise token={token} />); await settle();
  fireEvent.click(screen.getByRole("button", { name: "Open your surprise" }));
  expect(screen.getByText(/There are no messages or photos attached yet/)).toBeTruthy();
});

it("aborts requests and clears polling after leaving the page", async () => {
  fetchMock.mockResolvedValueOnce(response({ state: "countdown", recipientName: "Sam", deliverAt: "2030-01-02T12:00:00Z" }));
  const view = render(<OpenSurprise token={token} />); await settle();
  const signal = fetchMock.mock.calls[0][1].signal as AbortSignal;
  view.unmount();
  expect(signal.aborted).toBe(true);
  await vi.advanceTimersByTimeAsync(60000);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("rechecks on tab focus and removes content when a link becomes cancelled", async () => {
  fetchMock.mockResolvedValueOnce(response(opened)).mockResolvedValueOnce(response({}, 404));
  render(<OpenSurprise token={token} />); await settle();
  fireEvent.click(screen.getByRole("button", { name: "Open your surprise" }));
  fireEvent(window, new Event("focus")); await settle();
  expect(screen.queryByText(opened.messages[0].text)).toBeNull();
  expect(screen.getByRole("heading", { name: "This gift couldn't be found." })).toBeTruthy();
});

it("uses the occasion template's own layout after opening", async () => {
  fetchMock.mockResolvedValueOnce(response(opened));
  const view = render(<OpenSurprise token={token} />); await settle();
  fireEvent.click(screen.getByRole("button", { name: "Open your surprise" }));
  expect(view.container.querySelector('[data-layout="story"] .story-hero')).toBeTruthy();
});
