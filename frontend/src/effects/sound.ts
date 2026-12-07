// Reveal sound effects, made in the browser with the Web Audio API.
// No .mp3 files to download or host. Browsers only allow sound after a click,
// so call playRevealSound() from the "Open your surprise" click handler.

import type { RevealStyle } from "@surpriseme/shared";

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let context: AudioContext | undefined;

export function playRevealSound(style: RevealStyle): void {
  try {
    const AudioCtor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!AudioCtor) return;
    context = context ?? new AudioCtor();
    const ac = context;
    if (ac.state === "suspended") void ac.resume();
    const t = ac.currentTime;

    const tone = (freq: number, start: number, length: number, type: OscillatorType, gain: number) => {
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t + start);
      amp.gain.setValueAtTime(0.0001, t + start);
      amp.gain.exponentialRampToValueAtTime(Math.min(1, gain * 3), t + start + 0.02);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + start + length);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(t + start);
      osc.stop(t + start + length + 0.05);
    };

    const noise = (start: number, length: number, gain: number, highpass: number) => {
      const size = Math.floor(ac.sampleRate * length);
      const buffer = ac.createBuffer(1, size, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
      const source = ac.createBufferSource();
      source.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = highpass;
      const amp = ac.createGain();
      amp.gain.value = Math.min(1, gain * 2);
      source.connect(filter);
      filter.connect(amp);
      amp.connect(ac.destination);
      source.start(t + start);
    };

    if (style === "confetti") {
      noise(0, 0.25, 0.5, 800);
      tone(520, 0, 0.15, "triangle", 0.25);
      tone(780, 0.08, 0.2, "triangle", 0.25);
      tone(1040, 0.16, 0.4, "triangle", 0.2);
    } else if (style === "gift-unwrap") {
      noise(0, 0.6, 0.35, 300);
      tone(880, 0.55, 0.3, "sine", 0.15);
      tone(1320, 0.65, 0.4, "sine", 0.12);
      tone(1760, 0.75, 0.5, "sine", 0.1);
    } else if (style === "scratch-off") {
      for (let i = 0; i < 6; i++) noise(i * 0.15, 0.12, 0.35, 3000);
      tone(988, 0.95, 0.4, "sine", 0.15);
    } else {
      tone(660, 0, 0.9, "sine", 0.18);
      tone(990, 0.12, 0.9, "sine", 0.14);
      tone(1320, 0.24, 1.1, "sine", 0.1);
    }
  } catch {
    // Sound is a bonus. Never let it break the page.
  }
}

// One short scratchy sound. Called while someone scratches the foil.
export function playScratchTick(): void {
  try {
    const AudioCtor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!AudioCtor) return;
    context = context ?? new AudioCtor();
    const ac = context;
    if (ac.state === "suspended") void ac.resume();
    const size = Math.floor(ac.sampleRate * 0.07);
    const buffer = ac.createBuffer(1, size, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 2500;
    const amp = ac.createGain();
    amp.gain.value = 0.5;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ac.destination);
    source.start();
  } catch {
    // Sound is a bonus. Never let it break the page.
  }
}
