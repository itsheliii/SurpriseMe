import { useEffect, useState, type CSSProperties } from "react";
import type { OpenSurpriseResponse } from "@surpriseme/shared";
import { openSurprise } from "../api/open-surprise";
import { ApiError } from "../api/client";
import { getTemplate } from "../templates";
import { LetterScene, StoryHero } from "../templates/layout-art";
import { playRevealSound } from "../effects/sound";
import { ScratchCard } from "../effects/ScratchCard";
import "../styles/open-surprise.css";
import "../styles/template-layouts.css";

function Gift() {
  return <svg viewBox="0 0 240 220" aria-hidden="true" className="recipient-gift">
    <ellipse cx="120" cy="200" rx="90" ry="10" fill="currentColor" opacity=".12" />
    <rect x="40" y="85" width="160" height="110" rx="10" fill="var(--paper)" stroke="var(--ink)" strokeWidth="3" />
    <path d="M109 86h22v108h-22z" fill="var(--ribbon)" />
    <g className="recipient-gift-lid">
      <rect x="29" y="62" width="182" height="32" rx="8" fill="var(--ribbon)" stroke="var(--ink)" strokeWidth="3" />
      <path d="M120 62C48 63 65 2 99 26c12 9 21 36 21 36Zm0 0c72 1 55-60 21-36-12 9-21 36-21 36Z" fill="var(--paper)" stroke="var(--ink)" strokeWidth="3" />
    </g>
    <path d="m151 114 31 8-9 37-31-8z" fill="var(--background)" stroke="var(--ink)" strokeWidth="2" />
    <path d="m164 128 2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="var(--ribbon)" />
  </svg>;
}

function Photo({ url, index }: { url: string; index: number }) {
  const [failed, setFailed] = useState(false);
  return <figure className="recipient-photo">{failed
    ? <p>Photo unavailable. Try refreshing the surprise.</p>
    : <img src={url} alt={`Surprise photo ${index + 1}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}</figure>;
}

export default function OpenSurprise({ token }: { token: string }) {
  const [data, setData] = useState<OpenSurpriseResponse | null>(null);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [opened, setOpened] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [unwrapping, setUnwrapping] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    setError(""); setNotFound(false);
    async function load() {
      if (inFlight || stopped || !active) return;
      inFlight = true;
      clearTimeout(timer);
      let delay: number | undefined;
      try {
        const response = await openSurprise(token, controller.signal);
        if (!active) return;
        setData(response); setError(""); setNow(Date.now());
        if (response.state === "countdown") {
          const remaining = new Date(response.deliverAt).getTime() - Date.now();
          delay = remaining > 0 ? Math.min(30000, Math.max(1000, remaining)) : 3000;
          setOpened(false);
        } else if (response.messages.some((message) => !message.text && message.unlockAt)) {
          // The API blanks future messages. Ask it again; never unlock text locally.
          delay = 15000;
        }
      } catch (failure) {
        if (!active) return;
        if (failure instanceof ApiError && failure.status === 404) {
          setData(null); setOpened(false); setNotFound(true); stopped = true;
        } else {
          setError("We couldn't load your surprise. Please try again.");
          delay = 30000;
        }
      } finally {
        inFlight = false;
        if (active && delay !== undefined) timer = setTimeout(() => { void load(); }, delay);
      }
    }
    void load();
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => { active = false; controller.abort(); clearTimeout(timer); window.removeEventListener("focus", onFocus); };
  }, [token, attempt]);

  const template = getTemplate(data?.state === "open" ? data.eventType : "farewell");
  const colors = template.colors;
  const theme = {
    "--background": colors.background, "--texture": colors.texture,
    "--ink": colors.text, "--ribbon": colors.ribbon, "--paper": colors.paper,
    "--button": colors.button, "--button-text": colors.buttonText, "--note": colors.note,
  } as CSSProperties;
  const openGift = () => {
    if (!data || data.state !== "open" || unwrapping) return;
    playRevealSound(data.revealStyle);
    if (data.revealStyle === "gift-unwrap") { setUnwrapping(true); window.setTimeout(() => setOpened(true), 1100); }
    else setOpened(true);
  };
  const remaining = data?.state === "countdown" ? Math.max(0, Math.ceil((Date.parse(data.deliverAt) - now) / 1000)) : 0;
  const units = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];

  return <div className="recipient" style={theme} data-layout={template.layout}>
    <header className="recipient-header"><a href="/" className="recipient-logo">SurpriseMe</a><span>A gift, just for you</span></header>
    <main className="recipient-main">
      {notFound ? <section className="recipient-state"><h1>This gift couldn't be found.</h1><p>The link may be invalid or the surprise may have been cancelled. Ask the sender for a new link.</p></section>
        : !data ? <section className="recipient-state" aria-busy={!error}><Gift /><h1>{error ? "Let's try that again." : "Finding your surprise…"}</h1>{!error && <p role="status">One moment while we check your gift.</p>}</section>
        : data.state === "countdown" ? <section className="recipient-state">
          <p className="recipient-note">For {data.recipientName}</p><h1>Something's waiting<br />with your name on it.</h1>
          <Gift /><p>Your surprise opens in</p>
          <div className="recipient-countdown" role="timer" aria-live="off" aria-label="Time until reveal">
            {units.map((value, index) => <div key={index}><strong>{String(value).padStart(2, "0")}</strong><span>{["Days", "Hours", "Minutes", "Seconds"][index]}</span></div>)}
          </div>
          {remaining === 0 && <p role="status">Checking whether your surprise is ready…</p>}
          <p className="recipient-date">Opens <time dateTime={data.deliverAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short" }).format(new Date(data.deliverAt))}</time> ({Intl.DateTimeFormat().resolvedOptions().timeZone})</p>
          <p className="recipient-small">Keep this link. No account needed.</p>
        </section> : !opened ? <section className="recipient-state">
          <p className="recipient-note">For {data.recipientName}</p><h1>It's time.<br />This one's for you.</h1>
          {data.revealStyle === "scratch-off" ? <><ScratchCard onDone={() => { playRevealSound(data.revealStyle); setOpened(true); }}><Gift /></ScratchCard><p className="scratch-hint">Rub the gold with your finger or mouse.</p><button className="recipient-link-button" type="button" onClick={() => { playRevealSound(data.revealStyle); setOpened(true); }}>Open without scratching</button></> : <button className={unwrapping ? "recipient-open-gift unwrapping" : "recipient-open-gift"} type="button" aria-label="Open your surprise" onClick={openGift}><Gift /><span className="recipient-button">Open your surprise</span></button>}
        </section> : <article className="recipient-reveal" data-reveal={data.revealStyle}>
          {template.layout === "story" && <StoryHero photoUrl={data.photoUrls[0]} />}
          {template.layout === "letter" && <LetterScene name={data.recipientName} />}
          <p className="recipient-note">For {data.recipientName}</p><h1>{template.headline}</h1><h2 className="recipient-title">{data.title}</h2>
          {data.revealStyle === "confetti" && <div className="recipient-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ "--i": i, "--x": `${(i * 37) % 100}%`, background: [colors.ribbon, colors.button, colors.paper][i % 3] } as CSSProperties} />)}</div>}
          <section className="recipient-messages" aria-label="Messages">
            {data.messages.map((message) => <section key={message.id} className="recipient-message">
              <p>{message.text || "A little more to look forward to. This message hasn't unlocked yet."}</p><h3>From {message.authorName}</h3>
            </section>)}
          </section>
          {data.photoUrls.length > 0 && <section className="recipient-gallery" aria-label="Photos">{data.photoUrls.map((url, index) => <Photo key={`${url}-${attempt}`} url={url} index={index} />)}</section>}
          {data.giftCards.length > 0 && <section className="recipient-messages" aria-label="Gift cards">{data.giftCards.map((card, index) => <section className="recipient-message" key={index}><h3>{card.storeName}</h3><p>Gift code: <code>{card.code}</code></p>{card.pin && <p>PIN: <code>{card.pin}</code></p>}</section>)}</section>}
          {!data.messages.length && !data.photoUrls.length && !data.giftCards.length && <p className="recipient-empty">Your surprise is open! There are no messages or photos attached yet.</p>}
          <button className="recipient-refresh" type="button" onClick={() => setAttempt(attempt + 1)}>Refresh surprise</button>
        </article>}
      {error && <div className="recipient-error"><p role="alert">{error}</p><button className="recipient-button" type="button" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
    </main>
    <footer className="recipient-footer">Wrapped with SurpriseMe</footer>
  </div>;
}
