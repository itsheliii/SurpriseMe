import type { EventTemplate } from "./types";

export const birthday: EventTemplate = {
  eventType: "birthday",
  label: "Birthday",
  vibe: "Bubblegum Pop",
  headline: "Happy Birthday!",
  colors: {
    background: "#FFC2DA",
    texture: "rgba(124,58,237,0.07)",
    text: "#3A0B2B",
    ribbon: "#7C3AED",
    button: "#7C3AED",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#7C3AED",
  },
  effect: "confetti", // TODO: build this animation
  sound: "party-pop.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "confetti",
};
