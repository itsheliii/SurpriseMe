import type { EventTemplate } from "./types";

export const wedding: EventTemplate = {
  eventType: "wedding",
  label: "Wedding",
  vibe: "Ivory & Gold",
  headline: "Congratulations!",
  colors: {
    background: "#FBF3E4",
    texture: "rgba(212,175,55,0.10)",
    text: "#3B3A2E",
    ribbon: "#D4AF37",
    button: "#8A6D12",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#8A6D12",
  },
  effect: "petals", // TODO: build this animation
  sound: "bells.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "simple-fade",
};
