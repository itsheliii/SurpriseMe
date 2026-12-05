import type { EventTemplate } from "./types";

export const sorry: EventTemplate = {
  eventType: "sorry",
  label: "I'm Sorry",
  vibe: "Ocean Party",
  headline: "I'm Sorry",
  colors: {
    background: "#9FD8FF",
    texture: "rgba(11,37,69,0.07)",
    text: "#0B2545",
    ribbon: "#FF3D81",
    button: "#0B2545",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#C4195A",
  },
  effect: "feathers", // TODO: build this animation
  sound: "soft-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "simple-fade",
};
