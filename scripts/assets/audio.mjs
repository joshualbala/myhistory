// Usage: node scripts/assets/audio.mjs <output-dir>   (writes story.wav and page-1..3.wav)
// Synthesizes original audio for the site: a slow, relaxing felt-piano loop with a warm pad and
// reverb, and soft paper page-flip sounds. Everything is generated from scratch here, so there is
// no third-party license to track. Convert to mp3 with: ffmpeg -i story.wav -q:a 4 story.mp3
import { writeFileSync } from "node:fs";

const SR = 44100;
const OUT = process.argv[2] ?? ".";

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

function normalize(chs, peak) {
  let m = 0;
  for (const c of chs) for (const v of c) m = Math.max(m, Math.abs(v));
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= peak / m;
}

// deterministic random, so the files are the same every run
let seed = 20261221;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const jitter = (amt) => (rnd() * 2 - 1) * amt;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- simple filters ----------
function onePoleLP(x, cutoff) {
  const a = Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) x[i] = y = (1 - a) * x[i] + a * y;
}
function onePoleHP(x, cutoff) {
  const a = Math.exp((-2 * Math.PI * cutoff) / SR);
  let lp = 0;
  for (let i = 0; i < x.length; i++) { lp = (1 - a) * x[i] + a * lp; x[i] -= lp; }
}
function bandpass(x, f0, q) {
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

// ---------- Freeverb-style stereo reverb ----------
function reverb(inL, inR, { room = 0.86, damp = 0.45, wet = 0.32, dry = 0.8 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const alls = [556, 441, 341, 225];
  const scale = SR / 44100;
  const make = (spread) => ({
    c: combs.map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale)), i: 0, store: 0 })),
    a: alls.map((d) => ({ buf: new Float32Array(Math.round((d + spread) * scale)), i: 0 })),
  });
  const ch = [make(0), make(23)];
  const outL = new Float32Array(inL.length);
  const outR = new Float32Array(inL.length);
  for (let n = 0; n < inL.length; n++) {
    const input = (inL[n] + inR[n]) * 0.015;
    for (let k = 0; k < 2; k++) {
      let acc = 0;
      for (const c of ch[k].c) {
        const y = c.buf[c.i];
        c.store = y * (1 - damp) + c.store * damp;
        c.buf[c.i] = input + c.store * room;
        if (++c.i >= c.buf.length) c.i = 0;
        acc += y;
      }
      for (const a of ch[k].a) {
        const b = a.buf[a.i];
        a.buf[a.i] = acc + b * 0.5;
        acc = b - acc;
        if (++a.i >= a.buf.length) a.i = 0;
      }
      if (k === 0) outL[n] = inL[n] * dry + acc * wet * 3;
      else outR[n] = inR[n] * dry + acc * wet * 3;
    }
  }
  return [outL, outR];
}

// =====================================================================
// Music: a slow felt-piano piece in F major with a soft pad
// =====================================================================
const bpm = 64;
const beat = 60 / bpm;
const barLen = 4 * beat;
// Two 8-bar phrases. Each chord: bass note, chord tones (voiced around middle C), melody pool.
const F = 41, Bb = 46, C = 48, D = 50, A = 45, G = 43, E = 40;
const phrase1 = [
  [F, [60, 64, 65, 69]],   // Fmaj7
  [E, [59, 62, 64, 67]],   // Em7
  [D, [57, 60, 62, 65]],   // Dm7
  [C, [55, 60, 62, 64]],   // Cadd9
  [Bb, [57, 62, 65, 70]],  // Bbmaj7
  [A, [57, 60, 64, 67]],   // Am7
  [G, [58, 62, 65, 67]],   // Gm7
  [C, [55, 60, 65, 67]],   // Csus4
];
const phrase2 = [
  [F, [60, 64, 67, 69]],   // F6/9-ish
  [A, [57, 60, 64, 67]],   // Am7
  [Bb, [57, 62, 65, 69]],  // Bbmaj7
  [F, [60, 65, 67, 69]],   // F add9
  [D, [57, 60, 62, 65]],   // Dm7
  [Bb, [57, 62, 65, 70]],  // Bbmaj7
  [G, [58, 62, 65, 67]],   // Gm7
  [C, [55, 58, 60, 64]],   // C7, back to F at the loop
];
const chords = [...phrase1, ...phrase2];
const loopLen = Math.round(chords.length * barLen * SR);
const tail = Math.round(7 * SR);
const L = new Float32Array(loopLen + tail);
const R = new Float32Array(loopLen + tail);

// gentle "tape" wobble shared by every piano note: slow and very small, so it feels warm not wobbly
const wobble = (t) => 1 + 0.0011 * Math.sin(2 * Math.PI * 0.23 * t) + 0.0005 * Math.sin(2 * Math.PI * 0.71 * t + 1.3);

/** Felt piano: two slightly detuned strings, slightly stretched overtones, soft hammer, natural decay. */
function piano(t0, midi, held, vel, pan) {
  const f = mtof(midi);
  const start = Math.max(0, Math.round(t0 * SR));
  const ring = Math.min(6.5, 2.2 + (72 - midi) * 0.06);
  const len = Math.round((held + ring) * SR);
  const B = 0.00035; // string stiffness
  const bright = 0.55 + vel * 0.45; // softer notes are darker
  const partials = [];
  for (let n = 1; n <= 9; n++) {
    const fn = f * n * Math.sqrt(1 + B * n * n);
    if (fn > 9000) break;
    partials.push({
      fn,
      amp: Math.pow(bright, n - 1) / Math.pow(n, 1.25),
      decay: 0.55 + 0.35 * n + (midi - 60) * 0.02, // higher partials fade faster
      ph: rnd() * Math.PI * 2,
    });
  }
  const detune = 1.0009; // second string, ~1.5 cents sharp: a slow, natural beating
  const gl = vel * Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = vel * Math.sin(((pan + 1) * Math.PI) / 4);
  const pL = new Float64Array(partials.length * 2);
  for (let i = 0; i < len && start + i < L.length; i++) {
    const t = i / SR;
    const tt = t0 + t;
    const w = wobble(tt);
    // felt hammer: ~12 ms soft attack; damper eases the note out after it is released
    const att = t < 0.012 ? Math.sin((t / 0.012) * (Math.PI / 2)) : 1;
    const rel = t > held ? Math.exp(-(t - held) * 2.2) : 1;
    let s = 0;
    for (let k = 0; k < partials.length; k++) {
      const p = partials[k];
      const e = Math.exp(-t * p.decay);
      if (e < 1e-4) continue;
      pL[2 * k] += (2 * Math.PI * p.fn * w) / SR;
      pL[2 * k + 1] += (2 * Math.PI * p.fn * detune * w) / SR;
      s += p.amp * e * (Math.sin(pL[2 * k] + p.ph) + 0.8 * Math.sin(pL[2 * k + 1] + p.ph * 1.7));
    }
    s *= att * rel * 0.5;
    L[start + i] += s * gl;
    R[start + i] += s * gr;
  }
}

/** Warm pad: a few detuned, band-limited soft-saw voices that swell in and out slowly. */
function pad(t0, midis, dur, amp) {
  const start = Math.round(t0 * SR);
  const fadeIn = 2.2, fadeOut = 2.8;
  const len = Math.round((dur + fadeOut) * SR);
  const voices = [];
  midis.forEach((m, vi) => {
    for (const d of [-0.004, 0, 0.0037]) {
      voices.push({ f: mtof(m) * (1 + d), ph: rnd() * 6.28, pan: (vi / Math.max(1, midis.length - 1)) * 1.2 - 0.6 + d * 60 });
    }
  });
  for (let i = 0; i < len && start + i < L.length; i++) {
    const t = i / SR;
    const env = Math.min(1, Math.pow(t / fadeIn, 1.5)) * (t > dur ? Math.exp(-(t - dur) * 1.6) : 1);
    let l = 0, r = 0;
    for (const v of voices) {
      // first four harmonics only, so it stays round and quiet
      const x = 2 * Math.PI * v.f * (t0 + t) + v.ph;
      const s = Math.sin(x) + 0.32 * Math.sin(2 * x) + 0.12 * Math.sin(3 * x) + 0.05 * Math.sin(4 * x);
      l += s * (0.5 - v.pan * 0.5);
      r += s * (0.5 + v.pan * 0.5);
    }
    L[start + i] += l * env * amp;
    R[start + i] += r * env * amp;
  }
}

// melody: slow, mostly stepwise, from the F major pentatonic plus chord tones, an octave up
const penta = [65, 67, 69, 72, 74, 77, 79, 81];
let melNote = 72;
function nextMelody(chordTones) {
  const pool = [...new Set([...penta, ...chordTones.map((m) => m + 12)])].filter((m) => m >= 64 && m <= 81).sort((a, b) => a - b);
  const near = pool.filter((m) => Math.abs(m - melNote) <= 4 && m !== melNote);
  const choice = near.length ? near[Math.floor(rnd() * near.length)] : pool[Math.floor(pool.length / 2)];
  melNote = choice;
  return choice;
}

const human = () => jitter(0.018); // timing a pianist would not quite keep
chords.forEach(([bass, tones], bi) => {
  const t0 = bi * barLen;
  const lastBar = bi === chords.length - 1;
  // left hand: low root, then a soft fifth or tenth
  piano(t0 + human(), bass, barLen * 0.95, 0.42 + jitter(0.04), -0.25);
  piano(t0 + 2 * beat + human(), bass + (rnd() < 0.5 ? 7 : 16), beat * 1.8, 0.2 + jitter(0.03), -0.15);
  // right hand: a slow broken chord, slightly rolled, not every beat
  const pattern = bi % 4 === 3 ? [0, 1.5, 2.5] : [0, 1, 2, 3];
  pattern.forEach((b, k) => {
    const note = tones[(k + (bi % 2)) % tones.length];
    piano(t0 + b * beat + 0.03 + human(), note, beat * 1.6, 0.2 + jitter(0.04) - (k % 2) * 0.03, 0.05 + (k - 1.5) * 0.12);
  });
  // melody: one or two long notes a bar, sometimes a passing note, some bars rest
  const rest = bi % 8 === 7 || (bi % 4 === 1 && rnd() < 0.35);
  if (!rest) {
    piano(t0 + human() + 0.01, nextMelody(tones), beat * (rnd() < 0.5 ? 2.6 : 1.8), 0.34 + jitter(0.05), 0.2);
    if (rnd() < 0.7) piano(t0 + 2 * beat + (rnd() < 0.4 ? beat * 0.5 : 0) + human(), nextMelody(tones), beat * 1.8, 0.28 + jitter(0.05), 0.22);
    if (rnd() < 0.3) piano(t0 + 3.5 * beat + human(), nextMelody(tones), beat * 0.9, 0.2 + jitter(0.04), 0.22);
  }
  if (lastBar) piano(t0 + 3 * beat + human(), 72, beat * 1.2, 0.18, 0.2); // leads back into the top
  // pad: chord tones an octave apart, swelling under each bar
  pad(t0, [bass + 12, tones[1], tones[3]], barLen, 0.012);
});

// a very faint, soft "room" noise bed so silence never sounds digital
const bed = new Float32Array(L.length);
for (let i = 0; i < bed.length; i++) bed[i] = rnd() * 2 - 1;
onePoleLP(bed, 900);
onePoleLP(bed, 900);
for (let i = 0; i < bed.length; i++) { L[i] += bed[i] * 0.012; R[i] += bed[(i + 7919) % bed.length] * 0.012; }

// warm it up, add the room, fold the tail back to the start so the loop is seamless
onePoleLP(L, 6500); onePoleLP(R, 6500);
onePoleHP(L, 35); onePoleHP(R, 35);
const [rvL, rvR] = reverb(L, R, { room: 0.88, damp: 0.5, wet: 0.36, dry: 0.78 });
const outL = rvL.slice(0, loopLen);
const outR = rvR.slice(0, loopLen);
for (let i = 0; i < tail; i++) { outL[i] += rvL[loopLen + i]; outR[i] += rvR[loopLen + i]; }
// soft limiter, then level
for (const c of [outL, outR]) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * 1.2);
normalize([outL, outR], 0.82);
writeWav(`${OUT}/story.wav`, [outL, outR]);

// =====================================================================
// Page flips: a soft paper whoosh made of many tiny random crackles
// =====================================================================
function flip(variant) {
  const dur = 0.55 + variant * 0.05;
  const n = Math.round(dur * SR);
  const peakAt = 0.17 + variant * 0.035;
  // envelope of the page moving through the air: swell, then settle
  const env = (t) => (t < peakAt ? Math.pow(Math.sin((t / peakAt) * (Math.PI / 2)), 2) : Math.exp(-(t - peakAt) * 9));
  // 1) air: smooth noise, band-limited low
  const air = new Float32Array(n);
  for (let i = 0; i < n; i++) air[i] = rnd() * 2 - 1;
  const airB = bandpass(air, 650 + variant * 120, 0.7);
  // 2) paper texture: random little crackles, more of them while the page moves fastest
  const crackle = new Float32Array(n);
  let i = 0;
  while (i < n) {
    const t = i / SR;
    const rate = 120 + 2600 * env(t); // crackles per second
    i += Math.max(1, Math.round((-Math.log(1 - rnd() * 0.999) / rate) * SR));
    if (i >= n) break;
    const g = Math.round((0.0008 + rnd() * 0.0025) * SR);
    const a = (0.2 + rnd() * 0.8) * (rnd() < 0.08 ? 1.8 : 1);
    for (let k = 0; k < g && i + k < n; k++) crackle[i + k] += (rnd() * 2 - 1) * a * Math.exp(-k / (g * 0.35));
  }
  const crispB = bandpass(crackle, 3000 + variant * 450, 0.6);
  const bodyB = bandpass(crackle, 1300 + variant * 200, 0.9);
  // 3) the page landing: a soft, low pat
  const land = new Float32Array(n);
  const landAt = Math.round((peakAt + 0.09 + variant * 0.01) * SR);
  for (let k = 0; landAt + k < n; k++) land[landAt + k] = (rnd() * 2 - 1) * Math.exp(-k / (0.012 * SR));
  const landB = bandpass(land, 260, 0.8);
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const e = env(k / SR);
    out[k] = airB[k] * e * 0.55 + crispB[k] * (0.35 + 0.65 * e) * 0.5 + bodyB[k] * e * 0.5 + landB[k] * 0.9;
  }
  onePoleLP(out, 7000);
  for (let k = 0; k < 400; k++) { out[k] *= k / 400; out[n - 1 - k] *= k / 400; }
  // a little room so it sounds like it is happening on a desk, not inside the computer
  const [l, r] = reverb(out, out, { room: 0.45, damp: 0.6, wet: 0.12, dry: 1 });
  const mono = new Float32Array(n);
  for (let k = 0; k < n; k++) mono[k] = (l[k] + r[k]) * 0.5;
  normalize([mono], 0.6);
  return mono;
}
for (let v = 1; v <= 3; v++) writeWav(`${OUT}/page-${v}.wav`, [flip(v - 1)]);
console.log("done");
