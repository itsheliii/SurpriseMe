import type { EventTemplate } from "./types";

export const getWellSoon: EventTemplate = {
  eventType: "get-well-soon",
  label: "Get Well Soon",
  vibe: "Sunflower",
  headline: "Get Well Soon",
  colors: {
    background: "#FFEFA3",
    texture: "rgba(242,169,0,0.10)",
    text: "#3D3A1E",
    ribbon: "#F2A900",
    button: "#8A5A00",
    buttonText: "#FFFFFF",
    paper: "#FFFDF0",
    note: "#8A5A00",
  },
  effect: "sunrays", // TODO: build this animation
  sound: "gentle-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "simple-fade",
};
