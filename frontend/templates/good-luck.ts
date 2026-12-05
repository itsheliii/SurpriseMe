import type { EventTemplate } from "./types";

export const goodLuck: EventTemplate = {
  eventType: "good-luck",
  label: "Good Luck",
  vibe: "Lucky Green",
  headline: "You've Got This!",
  colors: {
    background: "#CDEFD6",
    texture: "rgba(31,122,69,0.08)",
    text: "#1D3B2A",
    ribbon: "#FFD54F",
    button: "#1F7A45",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#1F7A45",
  },
  effect: "stars", // TODO: build this animation
  sound: "sparkle.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "scratch-off",
};
