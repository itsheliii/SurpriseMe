import type { EventTemplate } from "./types";

export const graduation: EventTemplate = {
  eventType: "graduation",
  label: "Graduation",
  vibe: "Navy Pride",
  headline: "You Did It!",
  colors: {
    background: "#DDE3F5",
    texture: "rgba(27,42,92,0.07)",
    text: "#12183A",
    ribbon: "#1B2A5C",
    button: "#1B2A5C",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#1B2A5C",
  },
  effect: "caps", // TODO: build this animation
  sound: "fanfare.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "confetti",
};
