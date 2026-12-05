import type { EventTemplate } from "./types";

export const justBecause: EventTemplate = {
  eventType: "just-because",
  label: "Just Because",
  vibe: "Lavender Mint",
  headline: "This Is For You",
  colors: {
    background: "#E6DCFF",
    texture: "rgba(91,52,199,0.07)",
    text: "#2B2547",
    ribbon: "#7FE5C1",
    button: "#5B34C7",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#5B34C7",
  },
  effect: "stars", // TODO: build this animation
  sound: "sparkle.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "scratch-off",
};
