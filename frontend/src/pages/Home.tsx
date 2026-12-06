// The public home page at "/".
// Kraft & Cherry page colors with an emerald and blush gift tower you tap to open.
// The occasions live in the "Occasions" menu in the top bar.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getSession, signIn } from "../auth/cognito";
import { ALL_TEMPLATES } from "../templates";
import "../styles/home.css";

const STEPS = [
  { title: "Build it", text: "Pick an occasion, add photos and a message.", icon: "gift" },
  { title: "Invite friends", text: "One private link, everyone adds a message.", icon: "people" },
  { title: "They open it", text: "On the day you pick, they get an email link.", icon: "mail" },
] as const;

function StepIcon({ name }: { name: (typeof STEPS)[number]["icon"] }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
  if (name === "gift") {
    return (
      <svg {...common}>
        <rect x="3" y="8" width="18" height="4" rx="1" />
        <path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
      </svg>
    );
  }
  if (name === "people") {
    return (
      <svg {...common}>
        <circle cx="9" cy="7" r="4" />
        <path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M3 9l9 6 9-6-9-6-9 6z" />
      <path d="M21 9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9M3 19l6-6M21 19l-6-6" />
    </svg>
  );
}

export default function Home() {
  const [open, setOpen] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);
  const [stepsIn, setStepsIn] = useState(false);

  // Everything wraps itself back up a few seconds after it opens.
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => setOpen(false), 4200);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    let active = true;
    getSession()
      .then((session) => { if (active) setSignedIn(Boolean(session)); })
      .catch(() => { /* not signed in is fine on a public page */ });
    return () => { active = false; };
  }, []);

  // Slide the three steps in when they scroll into view.
  useEffect(() => {
    const el = stepsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") { setStepsIn(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setStepsIn(true); io.disconnect(); }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Close the occasions menu when you click outside it or press Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function start() {
    setError("");
    try {
      await signIn();
    } catch {
      setError("We couldn't open sign-in. Please try again.");
    }
  }

  const BITS = 40;
  const bitColors = ["#F6B8C4", "#E8C26A", "#0E6B55", "#FFF6E6", "#D9708A"];

  const cta = signedIn
    ? <a className="home-cta" href="/surprises/new">Start wrapping</a>
    : <button className="home-cta" type="button" onClick={start}>Start wrapping</button>;

  return (
    <div className="home">
      <header className="home-nav">
        <span className="home-logo">SurpriseMe</span>
        <nav aria-label="Main">
          <a className="home-nav-how" href="#how">How it works</a>

          <div className="home-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="home-menu-button"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => setMenuOpen((o) => !o)}
            >
              Occasions <span aria-hidden="true">{menuOpen ? "▴" : "▾"}</span>
            </button>
            {menuOpen && (
              <ul className="home-menu" aria-label="Occasions">
                {ALL_TEMPLATES.map((t) => (
                  <li key={t.eventType}>
                    <a href={`/surprises/new?event=${t.eventType}`} onClick={() => setMenuOpen(false)}>
                      {t.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {signedIn
            ? <a className="home-signin" href="/dashboard">My surprises</a>
            : <button className="home-signin" type="button" onClick={start}>Sign in</button>}
        </nav>
      </header>

      <main>
        <section
          className="home-hero"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setTilt({
              x: Math.round(((e.clientX - r.left) / r.width - 0.5) * 12),
              y: Math.round(-((e.clientY - r.top) / r.height - 0.5) * 8),
            });
          }}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
        >
          <div className="home-hero-text">
            <p className="home-note">shhh... it's a secret</p>
            <h1>Wrap it.<br />Hide it.<br /><span className="home-reveal">Reveal it.</span></h1>
            <p className="home-lead">
              Photos and messages from everyone who loves them, in one private gift that opens on the day you pick.
            </p>
            <p className="home-occasion-line">
              Send it for a birthday, anniversary, wedding, graduation, thank-you and more.
              Open the <strong>Occasions</strong> menu above to pick one.
            </p>
            {cta}
            {error && <p className="home-error" role="alert">{error}</p>}
          </div>

          <div className="home-gift-area">
            <button
              type="button"
              className={`home-gift${open ? " is-open" : ""}`}
              aria-pressed={open}
              aria-label={open ? "Wrap the gifts back up" : "Open the gifts"}
              onClick={() => setOpen((o) => !o)}
              style={{ transform: `perspective(900px) rotateY(${tilt.x}deg) rotateX(${tilt.y}deg)` }}
            >
              <svg className="home-gift-svg" viewBox="-20 -45 240 265" role="img" aria-hidden="true">
                <ellipse cx="100" cy="212" rx="78" ry="8" fill="rgba(60,30,10,.22)" />

                {/* little gifts, a tag and ribbon curls that pop out of the top box */}
                <g transform="translate(44 -8) rotate(-12)">
                  <g className="g-it" style={{ "--dx": "54px", "--dy": "66px", "--d": "1.05s" } as CSSProperties}>
                    <rect x="-17" y="-14" width="34" height="28" rx="3" fill="#F6B8C4" />
                    <rect x="-3.5" y="-14" width="7" height="28" fill="#0E6B55" />
                    <rect x="-17" y="-2" width="34" height="3" fill="#E8C26A" />
                    <path d="M0 -14 C -4.0 -26.0, -18.0 -26.0, -15.0 -17.0 C -12.0 -12.0, -4.0 -13.0, 0 -14 Z" fill="#0E6B55" />
                    <path d="M0 -14 C 4.0 -26.0, 18.0 -26.0, 15.0 -17.0 C 12.0 -12.0, 4.0 -13.0, 0 -14 Z" fill="#0E6B55" />
                    <path d="M0 -14 L -7.0 -5.0 L -1.0 -7.0 Z" fill="#0A5543" /><path d="M0 -14 L 7.0 -5.0 L 1.0 -7.0 Z" fill="#0A5543" />
                    <rect x="-3.0" y="-17.0" width="6.0" height="6.0" rx="1.5" fill="#0A5543" />
                  </g>
                </g>
                <g transform="translate(100 -34) rotate(8)">
                  <g className="g-it" style={{ "--dx": "2px", "--dy": "92px", "--d": "1.15s" } as CSSProperties}>
                    <rect x="-14" y="-12" width="28" height="24" rx="3" fill="#E8C26A" />
                    <rect x="-3" y="-12" width="6" height="24" fill="#0E6B55" />
                    <path d="M0 -12 C -3.4 -22.2, -15.3 -22.2, -12.8 -14.5 C -10.2 -10.3, -3.4 -11.2, 0 -12 Z" fill="#F6B8C4" />
                    <path d="M0 -12 C 3.4 -22.2, 15.3 -22.2, 12.8 -14.5 C 10.2 -10.3, 3.4 -11.2, 0 -12 Z" fill="#F6B8C4" />
                    <path d="M0 -12 L -6.0 -4.4 L -0.8 -6.0 Z" fill="#D9708A" /><path d="M0 -12 L 6.0 -4.4 L 0.8 -6.0 Z" fill="#D9708A" />
                    <rect x="-2.5" y="-14.5" width="5.1" height="5.1" rx="1.5" fill="#D9708A" />
                  </g>
                </g>
                <g transform="translate(156 -14) rotate(10)">
                  <g className="g-it" style={{ "--dx": "-52px", "--dy": "84px", "--d": "1.25s" } as CSSProperties}>
                    <path d="M-22 -20 C -12 -38, 12 -38, 22 -20" fill="none" stroke="#D9708A" strokeWidth="1.5" />
                    <rect x="-34" y="-14" width="68" height="28" rx="4" fill="#FFF6E6" stroke="#D9708A" />
                    <circle cx="-27" cy="-7" r="2.4" fill="#D9708A" />
                    <text x="3" y="5" textAnchor="middle" fontSize="13" fill="#0E6B55" style={{ fontFamily: "Fraunces, serif" }}>Surprise!</text>
                  </g>
                </g>
                                                <g className="g-stack">
                  <rect x="30" y="164" width="140" height="44" rx="6" fill="#0E6B55" />
                  <path d="M128 164 H164 a6 6 0 0 1 6 6 V202 a6 6 0 0 1 -6 6 H128 Z" fill="#0B5845" />
                  <rect x="30" y="176" width="140" height="2.5" fill="#E8C26A" />
                  <rect x="92" y="164" width="16" height="44" fill="#F6B8C4" />

                  <g transform="rotate(-4 100 142)">
                    <rect x="46" y="122" width="108" height="42" rx="6" fill="#F6B8C4" />
                    <rect x="93" y="122" width="14" height="42" fill="#0E6B55" />
                    <rect x="46" y="134" width="108" height="2.5" fill="#E8C26A" />
                  </g>

                  <g transform="rotate(5 100 104)">
                    <rect x="62" y="86" width="76" height="38" rx="6" fill="#0A5543" />
                    <rect x="94" y="86" width="12" height="38" fill="#F6B8C4" />
                    <rect x="62" y="96" width="76" height="2.5" fill="#E8C26A" />
                  </g>
                </g>

                {/* top box: tap it and the rose unwinds into a cord, the cord zips away, the lid opens */}
                <g transform="rotate(-6 100 70)">
                  <rect x="78" y="60" width="44" height="28" rx="5" fill="#E8C26A" />
                  <rect x="94" y="60" width="12" height="28" fill="#0E6B55" />
                  <rect className="g-inside" x="80" y="60" width="40" height="6" fill="#0A3F32" />
                  <g className="g-lid">
                    <rect x="74" y="49" width="52" height="15" rx="5" fill="#F2D27A" />
                    <rect x="94" y="49" width="12" height="15" fill="#0E6B55" />
                  </g>
                  <g className="g-leaf" stroke="#0A5543" strokeWidth="1.2" strokeLinejoin="round">
                    <path d="M95 52 C 80 55, 66 50, 60 38 C 74 35, 88 41, 95 52 Z" fill="#0E6B55" />
                    <path d="M105 52 C 120 55, 134 50, 140 38 C 126 35, 112 41, 105 52 Z" fill="#0E6B55" />
                    <path d="M92 50 C 82 46, 72 42, 66 40 M108 50 C 118 46, 128 42, 134 40" fill="none" stroke="#F6B8C4" strokeWidth=".9" strokeOpacity=".6" />
                  </g>
                  <g className="g-rose" transform="translate(100 40)" stroke="#D9708A" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
                    <circle r="17" fill="#E58FA3" />
                    <circle r="12.5" fill="#F6B8C4" />
                    <path d="M-12.5 0 C -12.5 -8, -5 -12.5, 2 -11 C 10 -9.5, 12.5 -2.5, 10 4 C 7 10, -1 12, -5 8 C -8.5 4.5, -7 -2, -2.5 -3.5 C 1.5 -5, 5.5 -1.5, 3.5 2" fill="none" strokeWidth="1.8" />
                    <path d="M-9 -9 C -4 -15, 5 -15, 11 -9" fill="none" stroke="#FFF6E6" strokeWidth="1.5" />
                    <circle r="2.8" fill="#E8C26A" stroke="#D9A22F" />
                  </g>
                </g>

                                {/* the cord that shoots out of the rose, then zips away */}
                <g className="g-cord" fill="none" strokeLinecap="round">
                  <path pathLength="1" d="M110 44 C 150 4, 214 26, 196 70 C 184 100, 140 90, 150 130" stroke="rgba(60,30,10,.18)" strokeWidth="7" transform="translate(2 4)" />
                  <path pathLength="1" d="M110 44 C 150 4, 214 26, 196 70 C 184 100, 140 90, 150 130" stroke="#0A5543" strokeWidth="5.5" />
                  <path pathLength="1" d="M110 44 C 150 4, 214 26, 196 70 C 184 100, 140 90, 150 130" stroke="#0E6B55" strokeWidth="3.2" />
                  <g className="g-endleaf" transform="translate(150 130) rotate(70)" stroke="#0A5543" strokeWidth="1.2">
                    <path d="M0 0 C 6 -9, 18 -10, 24 -4 C 18 6, 6 8, 0 0 Z" fill="#0E6B55" />
                  </g>
                </g>
              </svg>

              {open && Array.from({ length: BITS }, (_, i) => {
                const angle = (i / BITS) * Math.PI * 2;
                const dist = 90 + (i % 5) * 28;
                return (
                  <span
                    key={i}
                    className="home-bit"
                    aria-hidden="true"
                    style={{
                      "--dx": `${Math.round(Math.cos(angle) * dist)}px`,
                      "--dy": `${Math.round(Math.sin(angle) * dist - 70)}px`,
                      "--r": `${i * 47}deg`,
                      background: bitColors[i % bitColors.length],
                      animationDelay: `${1.05 + (i % 5) * 0.03}s`,
                    } as CSSProperties}
                  />
                );
              })}
            </button>
            <div className="home-chip">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              Opens in 3 days
            </div>
            <p className="home-gift-hint">{open ? "it wraps itself back up in a moment" : "tap the gifts to open them"}</p>
          </div>
        </section>

        <section className="home-how" id="how" aria-labelledby="how-title">
          <h2 id="how-title">Three steps. Zero spoilers.</h2>
          <p>The person getting the surprise never needs an account.</p>
          <ol ref={stepsRef} className={stepsIn ? "is-in" : ""}>
            {STEPS.map((s, i) => (
              <li key={s.title} style={{ transitionDelay: `${i * 140}ms` }}>
                <span className="home-step-num"><StepIcon name={s.icon} /></span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}