import type { Message } from "@surpriseme/shared";
import { apiRequest } from "./client";

// Adds one message to a surprise the signed-in user owns.
// Messages can't be edited or listed by the owner yet; the recipient sees them at the reveal.
export function addMessage(surpriseId: string, input: { authorName: string; text: string }): Promise<Message> {
  return apiRequest(`/surprises/${encodeURIComponent(surpriseId)}/messages`, { method: "POST", json: input });
}
