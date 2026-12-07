// The shape every occasion template follows. One file per occasion, all in this folder.
// Colors come from the gift-wrap design (see the "Gift wrap + 6 color vibes" board).

import type { EventType, RevealStyle } from "@surpriseme/shared";

// The falling/floating animation behind the surprise page
export type EffectName =
  | "confetti" | "hearts" | "petals" | "caps" | "bubbles" | "stars"
  | "sunrays" | "clouds" | "lanterns" | "feathers";

export interface EventTemplate {
  eventType: EventType;      // must match the event types in shared
  label: string;             // shown in the UI, e.g. "Birthday"
  vibe: string;              // name of the color scheme, e.g. "Bubblegum Pop"
  headline: string;          // big text on the reveal screen
  colors: {
    background: string;      // page background (the "wrapping paper")
    texture: string;         // faint diagonal stripes drawn on the background
    text: string;            // main text
    ribbon: string;          // the ribbon and big accents
    button: string;          // main buttons
    buttonText: string;      // text on the main buttons
    paper: string;           // gift box, cards, message bubbles
    note: string;            // handwritten notes (must be readable on background)
  };
  layout?: "story" | "letter"; // optional own page layout (see styles/template-layouts.css). Missing = classic
  effect: EffectName;        // TODO: build this animation
  sound: string;             // "synth" = made in the browser (effects/sound.ts). Or a file name in frontend/public/sounds/
  defaultRevealStyle: RevealStyle; // suggested style, the creator can change it
}
