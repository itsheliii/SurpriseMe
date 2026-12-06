import type { EventTemplate } from "./types";

export const thankYou: EventTemplate = {
  eventType: "thank-you",
  label: "Thank You",
  vibe: "Mint Fresh",
  headline: "Thank You!",
  colors: {
    background: "#BFEFD9",
    texture: "rgba(15,122,90,0.08)",
    text: "#0F3B2E",
    ribbon: "#FF6B57",
    button: "#0F7A5A",
    buttonText: "#FFFFFF",
    paper: "#FFFDF4",
    note: "#0F7A5A",
  },
  effect: "bubbles", // TODO: build this animation
  sound: "warm-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "gift-unwrap",
};
