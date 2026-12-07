// Decorative artwork for the templates that have their own layout.
// Everything here is aria-hidden: the real content (headline, messages, photos)
// stays in OpenSurprise.tsx so screen readers and tests see the same page.

import type { CSSProperties } from "react";

// ----- Birthday: "Story mode" ---------------------------------------------

export function StoryHero({ photoUrl }: { photoUrl?: string }) {
  return <div className="story-hero" aria-hidden="true">
    {photoUrl && <div className="story-photo" style={{ backgroundImage: `url(${JSON.stringify(photoUrl)})` }} />}
    <div className="story-bars"><i /><i /><i /></div>
    <div className="story-user"><b>S</b><span>surpriseme</span><em>just now</em></div>
    <span className="story-sticker story-sticker-lime">yay!!</span>
    <span className="story-sticker story-sticker-pink">it's ur day</span>
  </div>;
}

// ----- Thank you: "Golden letter" -----------------------------------------

const CONFETTI = [
  { x: -150, y: -230, c: "#D9A441", w: 10, h: 16 }, { x: 140, y: -250, c: "#2F6F62", w: 12, h: 12 },
  { x: -90, y: -290, c: "#FFFFFF", w: 8, h: 16 }, { x: 100, y: -200, c: "#D9A441", w: 12, h: 12 },
  { x: -170, y: -120, c: "#2F6F62", w: 10, h: 16 }, { x: 170, y: -140, c: "#FFFFFF", w: 10, h: 16 },
  { x: -30, y: -310, c: "#D9A441", w: 12, h: 12 }, { x: 50, y: -300, c: "#2F6F62", w: 8, h: 16 },
];

export function LetterScene({ name }: { name: string }) {
  return <div className="letter-scene" aria-hidden="true">
    <div className="letter-rays" />
    <div className="letter-fx">
      <i style={{ left: "8%", width: 34, height: 34, "--d": "2.2s", "--t": "12s" } as CSSProperties} />
      <i style={{ left: "30%", width: 18, height: 18, "--d": "3s", "--t": "9s" } as CSSProperties} />
      <i style={{ left: "54%", width: 46, height: 46, "--d": "2.6s", "--t": "14s" } as CSSProperties} />
      <i style={{ left: "74%", width: 24, height: 24, "--d": "3.6s", "--t": "10s" } as CSSProperties} />
      <i style={{ left: "88%", width: 30, height: 30, "--d": "4s", "--t": "13s" } as CSSProperties} />
      <s style={{ left: "10%", top: 60 }} /><s style={{ right: "12%", top: 120 }} /><s style={{ left: "70%", top: 20 }} />
    </div>
    <div className="letter-confetti">
      {CONFETTI.map((piece, index) => <i key={index} style={{ "--x": `${piece.x}px`, "--y": `${piece.y}px`, background: piece.c, width: piece.w, height: piece.h } as CSSProperties} />)}
    </div>
    <div className="letter-env">
      <div className="letter-back" />
      <div className="letter-paper">
        <div className="letter-photo" />
        <div className="letter-title">Thank you</div>
        <div className="letter-lines"><i /><i /><i /></div>
        <div className="letter-sign">for {name}</div>
      </div>
      <div className="letter-pocket" />
      <div className="letter-pocket-edge" />
      <div className="letter-flap" />
      <div className="letter-seal"><svg width="20" height="20" viewBox="0 0 20 20"><path d="M10 1 L12.6 7.2 L19 7.8 L14.2 12 L15.6 18.5 L10 15.2 L4.4 18.5 L5.8 12 L1 7.8 L7.4 7.2Z" fill="#8A5E12" /></svg></div>
    </div>
  </div>;
}
