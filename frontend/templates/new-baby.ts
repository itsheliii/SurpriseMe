import type { EventTemplate } from "./types";

export const newBaby: EventTemplate = {
  eventType: "new-baby",
  label: "New Baby",
  vibe: "Baby Sky",
  headline: "Welcome, Little One!",
  colors: {
    background: "#D6ECFF",
    texture: "rgba(63,111,181,0.07)",
    text: "#2F3E55",
    ribbon: "#FF8FB8",
    button: "#3F6FB5",
    buttonText: "#FFFFFF",
    paper: "#FFFFFF",
    note: "#3F6FB5",
  },
  effect: "clouds", // TODO: build this animation
  sound: "lullaby-chime.mp3", // TODO: add this sound file to frontend/public/sounds/
  defaultRevealStyle: "gift-unwrap",
};
