import type { EventTemplate } from "./types";

export const thankYou: EventTemplate = {
  eventType: "thank-you",
  label: "Thank You",
  vibe: "Golden Letter",
  headline: "Thank You!",
  colors: {
    background: "#F4E8D2",
    texture: "rgba(217,164,65,0.10)",
    text: "#1F3A33",
    ribbon: "#2F6F62",
    button: "#2F6F62",
    buttonText: "#FFFFFF",
    paper: "#FFFDF6",
    note: "#2F6F62",
  },
  layout: "letter",
  effect: "bubbles", // TODO: build this animation
  sound: "synth", // made in the browser, see effects/sound.ts
  defaultRevealStyle: "simple-fade",
};
