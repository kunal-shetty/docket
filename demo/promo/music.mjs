// Synthesizes the promo's music bed: 120 BPM (one bar = 2 s, matching scene cuts), vi–IV–I–V,
// pads + plucked arpeggio + bass + drums, whooshes on every scene cut, an impact on the end card.
// Usage: node music.mjs out.wav
import fs from "node:fs";

const SR = 44100, DUR = 68, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
const BEAT = 0.5, BAR = 2;
const CUTS = [4, 8, 16, 20, 24, 30, 36, 42, 50, 56, 60];
const END_HIT = 60, DRUMS_FROM = 4, DRUMS_TO = 66;

let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const add = (i, l, r = l) => { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } };

// chords per bar: Am F C G
const CHORDS = [
  { root: 110.0, notes: [220.0, 261.63, 329.63] },
  { root: 87.31, notes: [174.61, 220.0, 261.63] },
  { root: 130.81, notes: [196.0, 261.63, 329.63] },
  { root: 98.0, notes: [196.0, 246.94, 293.66] },
];

const bars = DUR / BAR;
for (let b = 0; b < bars; b++) {
  const ch = CHORDS[b % 4], t0 = b * BAR, s0 = Math.floor(t0 * SR);
  const ending = t0 >= 64;
  // pad: additive saw-ish, two detuned voices, slow attack/release
  const padLen = BAR + 0.4;
  for (const f of ch.notes) {
    for (const det of [0.997, 1.003]) {
      const pan = det < 1 ? 0.7 : 0.3;
      for (let i = 0; i < padLen * SR; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.35) * Math.min(1, (padLen - t) / 0.4);
        let v = 0;
        for (let k = 1; k <= 5; k++) v += Math.sin(2 * Math.PI * f * det * k * t) / (k * 1.6);
        v *= 0.022 * env * (ending ? Math.max(0, 1 - (t0 + t - 64) / 4) : 1);
        add(s0 + i, v * (1 - pan) * 2, v * pan * 2);
      }
    }
  }
  if (ending) continue;
  // plucked arpeggio (16ths)
  const pattern = [0, 1, 2, 1, 2, 0, 1, 2];
  for (let s = 0; s < 16; s++) {
    const f = ch.notes[pattern[s % 8]] * (s % 8 === 4 ? 4 : 2);
    const st = s0 + Math.floor(s * (BEAT / 4) * SR);
    const pan = s % 2 ? 0.35 : 0.65;
    const amp = t0 < 4 ? 0.05 : 0.07;
    for (let i = 0; i < 0.3 * SR; i++) {
      const t = i / SR;
      const v = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 16) * amp;
      add(st + i, v * (1 - pan) * 2, v * pan * 2);
    }
  }
  // bass: eighth-note root pulse from the first drop
  if (t0 >= DRUMS_FROM) {
    for (let e = 0; e < 8; e++) {
      const st = s0 + Math.floor(e * (BEAT / 2) * SR);
      const f = ch.root * (e % 4 === 3 ? 2 : 1);
      for (let i = 0; i < 0.23 * SR; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 7);
        const v = (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * 0.16 * env;
        add(st + i, v);
      }
    }
  }
}

// drums
function kick(at, gain = 1) {
  const s0 = Math.floor(at * SR);
  let ph = 0;
  for (let i = 0; i < 0.35 * SR; i++) {
    const t = i / SR;
    const f = 45 + 110 * Math.exp(-t * 28);
    ph += (2 * Math.PI * f) / SR;
    add(s0 + i, Math.sin(ph) * Math.exp(-t * 9) * 0.5 * gain);
  }
}
function clap(at) {
  const s0 = Math.floor(at * SR);
  let lp = 0;
  for (let i = 0; i < 0.2 * SR; i++) {
    const t = i / SR;
    const n = noise();
    lp += 0.45 * (n - lp);
    const v = (n - lp) * Math.exp(-t * 22) * 0.16;
    add(s0 + i, v * 0.9, v * 1.1);
  }
}
function hat(at, open = false) {
  const s0 = Math.floor(at * SR);
  let prev = 0;
  for (let i = 0; i < (open ? 0.18 : 0.05) * SR; i++) {
    const t = i / SR;
    const n = noise();
    const v = (n - prev) * Math.exp(-t * (open ? 18 : 70)) * 0.05;
    prev = n;
    add(s0 + i, v * 1.2, v * 0.8);
  }
}
for (let t = DRUMS_FROM; t < DRUMS_TO; t += BEAT) {
  const beat = Math.round((t - DRUMS_FROM) / BEAT) % 4;
  kick(t);
  if (beat === 1 || beat === 3) clap(t);
  hat(t + BEAT / 2, beat === 3);
}
for (let t = 0; t < DRUMS_FROM; t += BEAT / 2) hat(t);

// riser into the first drop, whooshes on cuts, impact on the end card
function swell(from, to, gain) {
  const s0 = Math.floor(from * SR), len = Math.floor((to - from) * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const a = 0.02 + 0.5 * k * k;
    lp += a * (noise() - lp);
    const env = Math.pow(k, 2) * (1 - Math.pow(k, 12));
    add(s0 + i, lp * env * gain, lp * env * gain * 0.9);
  }
}
swell(2.2, 4.05, 0.5);
for (const c of CUTS) if (c !== 4) swell(c - 0.55, c + 0.05, 0.28);
kick(END_HIT, 1.6);
{
  const s0 = END_HIT * SR;
  for (let i = 0; i < 1.6 * SR; i++) {
    const t = i / SR;
    const v = noise() * Math.exp(-t * 2.6) * 0.07;
    add(s0 + i, v, -v);
  }
}

// master: fade in/out, soft clip, normalise
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const g = Math.min(1, t / 0.3) * Math.min(1, (DUR - t) / 2.5);
  L[i] = Math.tanh(L[i] * 1.4 * g);
  R[i] = Math.tanh(R[i] * 1.4 * g);
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.89 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVE", 8);
buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(L[i] * norm * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(R[i] * norm * 32767), 46 + i * 4);
}
fs.writeFileSync(process.argv[2] || "music.wav", buf);
console.log("music →", process.argv[2] || "music.wav");
