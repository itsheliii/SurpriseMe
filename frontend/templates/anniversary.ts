import type { EventTemplate } from "./types";

export const anniversary: EventTemplate = {
  eventType: "anniversary",
  label: "Anniversary",
  vibe: "Midnight Gold",
  headline: "Happy Anniversary",
  colors: {
    background: "#1B1530",
    texture: "rgba(255,255,255,0.04)",
    text: "#F7EBD0",
    ribbon: "#F5B82E",
    button: "#F5B82E",
    buttonText: "#1B1530",
    paper: "#2C2346",
    note: "#F5B82E",
  },
  effect: "hearts", // TODO: build this animation
  sound: "soft-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "simple-fade",
};
