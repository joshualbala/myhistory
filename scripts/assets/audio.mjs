// Usage: node scripts/assets/audio.mjs <output-dir>   (writes story.wav and page-1..3.wav)
// Synthesizes original audio for the site: a gentle music-box loop and paper page-flip sounds.
// Everything is generated from scratch here, so there is no third-party license to track.
import { writeFileSync } from "node:fs";

const SR = 44100;

function writeWav(path, ch) {
  const n = ch[0].length;
  const nc = ch.length;
  const buf = Buffer.alloc(44 + n * nc * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * nc * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(nc, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * nc * 2, 28); buf.writeUInt16LE(nc * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * nc * 2, 40);
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const v = Math.max(-1, Math.min(1, ch[c][i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + (i * nc + c) * 2);
  }
  writeFileSync(path, buf);
}

function normalize(chs, peak = 0.9) {
  let m = 0;
  for (const c of chs) for (const v of c) m = Math.max(m, Math.abs(v));
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= peak / m;
}

// deterministic random
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- music loop ----------
const bpm = 84;
const beat = 60 / bpm;
const bars = 16;
const loopLen = Math.round(bars * 4 * beat * SR);
const tail = Math.round(4 * SR);
const L = new Float32Array(loopLen + tail);
const R = new Float32Array(loopLen + tail);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function addTone(t0, midi, dur, amp, kind, pan = 0) {
  const f = mtof(midi);
  const start = Math.round(t0 * SR);
  const len = Math.round((dur + (kind === "pad" ? 1.2 : 2.5)) * SR);
  const gl = amp * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = amp * Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < len && start + i < L.length; i++) {
    const t = i / SR;
    let env, s;
    if (kind === "bell") {
      env = Math.min(1, t / 0.004) * Math.exp(-t * 2.2);
      s = Math.sin(2 * Math.PI * f * t) + 0.28 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 4) + 0.08 * Math.sin(2 * Math.PI * f * 3.01 * t) * Math.exp(-t * 7);
    } else if (kind === "pad") {
      const a = Math.min(1, t / 0.9);
      const r = t > dur ? Math.exp(-(t - dur) * 3) : 1;
      env = a * r;
      s = 0.6 * Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 1.003 * t + 0.6);
    } else {
      env = Math.min(1, t / 0.02) * Math.exp(-t * 1.4);
      s = Math.sin(2 * Math.PI * f * t) + 0.15 * Math.sin(2 * Math.PI * f * 2 * t);
    }
    L[start + i] += s * env * gl;
    R[start + i] += s * env * gr;
  }
}

// C major: C - Am - F - G, then C - Em - F - G (2 bars each)
const chords = [
  [48, [60, 64, 67]], [45, [57, 60, 64]], [41, [57, 60, 65]], [43, [59, 62, 67]],
  [48, [60, 64, 67]], [40, [59, 64, 67]], [41, [57, 60, 65]], [43, [55, 59, 62]],
];
const melodyA = [76, 74, 72, 74, 76, 79, 76, 74];
const melodyB = [72, 74, 76, 79, 81, 79, 76, 74];
chords.forEach(([bass, triad], ci) => {
  const t0 = ci * 8 * beat;
  addTone(t0, bass, 8 * beat, 0.22, "bass");
  addTone(t0 + 4 * beat, bass, 4 * beat, 0.12, "bass");
  triad.forEach((m, k) => addTone(t0, m, 8 * beat - 0.3, 0.05, "pad", -0.4 + k * 0.4));
  // music-box arpeggio in eighth notes
  const arp = [triad[0] + 12, triad[1] + 12, triad[2] + 12, triad[1] + 12];
  for (let e = 0; e < 16; e++) {
    addTone(t0 + e * beat * 0.5, arp[e % 4], 0.3, e % 4 === 0 ? 0.13 : 0.09, "bell", e % 2 ? 0.35 : -0.35);
  }
  const mel = ci < 4 ? melodyA : melodyB;
  addTone(t0, mel[ci * 2 % 8], 2 * beat, 0.16, "bell", 0.1);
  addTone(t0 + 3 * beat, mel[(ci * 2 + 1) % 8], 2 * beat, 0.14, "bell", -0.1);
  if (ci % 2 === 1) addTone(t0 + 6 * beat, mel[(ci * 2 + 3) % 8], beat, 0.1, "bell", 0.2);
});

// soft stereo echo
const dL = Math.round(beat * 0.75 * SR);
const dR = Math.round(beat * 1.0 * SR);
for (let i = 0; i < L.length; i++) {
  if (i >= dL) L[i] += R[i - dL] * 0.22;
  if (i >= dR) R[i] += L[i - dR] * 0.22;
}
// fold the tail back to the start so the loop is seamless
const outL = L.slice(0, loopLen);
const outR = R.slice(0, loopLen);
for (let i = 0; i < tail; i++) { outL[i] += L[loopLen + i]; outR[i] += R[loopLen + i]; }
normalize([outL, outR], 0.8);
writeWav(process.argv[2] + "/story.wav", [outL, outR]);

// ---------- paper page flips ----------
function biquadBandpass(x, f0, q) {
  const w = (2 * Math.PI * f0) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w), a2 = 1 - alpha;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

function flip(variant) {
  const dur = 0.42 + variant * 0.06;
  const n = Math.round(dur * SR);
  const noise = new Float32Array(n);
  for (let i = 0; i < n; i++) noise[i] = rnd() * 2 - 1;
  const hi = biquadBandpass(noise, 3200 + variant * 600, 0.8);
  const lo = biquadBandpass(noise, 900 + variant * 150, 0.9);
  const out = new Float32Array(n);
  const peakAt = 0.16 + variant * 0.03;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // swoosh envelope with a small papery flutter, ending in a soft "slap"
    const swoosh = t < peakAt ? Math.pow(t / peakAt, 2) : Math.exp(-(t - peakAt) * 14);
    const flutter = 0.75 + 0.25 * Math.sin(2 * Math.PI * (22 + variant * 5) * t);
    const slapT = t - (peakAt + 0.04);
    const slap = slapT > 0 ? Math.exp(-slapT * 60) * 0.9 : 0;
    out[i] = hi[i] * swoosh * flutter * 0.9 + lo[i] * (swoosh * 0.5 + slap);
  }
  // short fade in/out
  for (let i = 0; i < 200; i++) { out[i] *= i / 200; out[n - 1 - i] *= i / 200; }
  normalize([out], 0.7);
  return out;
}
for (let v = 1; v <= 3; v++) writeWav(`${process.argv[2]}/page-${v}.wav`, [flip(v - 1)]);
console.log("done");
