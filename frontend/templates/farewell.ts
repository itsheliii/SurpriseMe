import type { EventTemplate } from "./types";

export const farewell: EventTemplate = {
  eventType: "farewell",
  label: "Farewell",
  vibe: "Kraft & Cherry",
  headline: "We'll Miss You!",
  colors: {
    background: "#D9B98C",
    texture: "rgba(120,80,30,0.07)",
    text: "#3B2A1A",
    ribbon: "#C8102E",
    button: "#A3162B",
    buttonText: "#FFF6E6",
    paper: "#FFF6E6",
    note: "#A3162B",
  },
  effect: "lanterns", // TODO: build this animation
  sound: "warm-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "simple-fade",
};
