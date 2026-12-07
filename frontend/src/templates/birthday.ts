import type { EventTemplate } from "./types";

export const birthday: EventTemplate = {
  eventType: "birthday",
  label: "Birthday",
  vibe: "Story Mode",
  headline: "Happy Birthday!",
  colors: {
    background: "#0D0D0D",
    texture: "rgba(255,255,255,0)",
    text: "#FFFFFF",
    ribbon: "#FF3DA5",
    button: "#C6FF3D",
    buttonText: "#0D0D0D",
    paper: "#262626",
    note: "#C6FF3D",
  },
  layout: "story",
  effect: "confetti", // TODO: build this animation
  sound: "synth", // made in the browser, see effects/sound.ts
  defaultRevealStyle: "confetti",
};
