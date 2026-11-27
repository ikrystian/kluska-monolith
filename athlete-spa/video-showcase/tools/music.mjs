// Synthesizes the soundtrack (music + sfx) from out/cues.json → out/soundtrack.wav
// Pure Node, deterministic. 128 BPM, A minor: Am | F | C | G, one chord per bar.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const meta = JSON.parse(readFileSync(join(ROOT, 'out/cues.json'), 'utf8'));
const SR = 44100, BPM = meta.bpm, B = 60 / BPM;
const DUR = meta.duration + 0.05;
const N = Math.ceil(DUR * SR);
const L = new Float32Array(N), R = new Float32Array(N);       // dry bus
const VL = new Float32Array(N), VR = new Float32Array(N);     // reverb send
const SC = new Float32Array(N).fill(1);                       // sidechain gain
const TAU = Math.PI * 2;
const bt = b => b * B;
const idx = t => Math.floor(t * SR);

let seed = 12345;
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296 * 2 - 1; };

function put(i, v, pan = 0, send = 0) {
  if (i < 0 || i >= N) return;
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  L[i] += v * gl * 1.414; R[i] += v * gr * 1.414;
  if (send) { VL[i] += v * gl * send; VR[i] += v * gr * send; }
}
// Chamberlin state-variable filter
function svf() { let lp = 0, bp = 0; return (x, fc, q = .7) => { const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR); const hp = x - lp - q * bp; bp += f * hp; lp += f * bp; return { lp, bp, hp }; }; }
const saw = ph => 2 * (ph - Math.floor(ph + .5));
const nfreq = m => 440 * Math.pow(2, (m - 69) / 12);

/* ── chords ── */
const PROG = [ // root midi, chord tones (midi)
  { root: 45, tones: [57, 60, 64] },   // Am
  { root: 41, tones: [57, 60, 65] },   // F
  { root: 48, tones: [55, 60, 64] },   // C
  { root: 43, tones: [55, 59, 62] },   // G
];
const chordAt = b => PROG[Math.floor(b / 4) % 4];

/* ── instruments ── */
function kick(t0, g = 1) {
  const i0 = idx(t0), n = idx(.5); let ph = 0;
  for (let k = 0; k < n; k++) {
    const t = k / SR, f = 44 + 120 * Math.exp(-t * 30);
    ph += f / SR;
    const v = Math.sin(TAU * ph) * Math.exp(-t * 6.5) + rnd() * Math.exp(-t * 400) * .25;
    put(i0 + k, Math.tanh(v * 1.6) * .8 * g);
  }
  for (let k = 0; k < idx(.3); k++) if (i0 + k < N) SC[i0 + k] = Math.min(SC[i0 + k], 1 - .75 * Math.exp(-k / SR * 11));
}
function clap(t0, g = 1, pan = 0) {
  const f = svf(), i0 = idx(t0);
  for (let k = 0; k < idx(.35); k++) {
    const t = k / SR;
    let env = Math.exp(-t * 16) * .55;
    for (const o of [0, .011, .023]) if (t >= o) env += Math.exp(-(t - o) * 190) * .9;
    const v = f(rnd(), 1300, .9).bp * env;
    put(i0 + k, v * .9 * g, pan, .35 * g);
  }
}
function snare(t0, g = 1) {
  const f = svf(), i0 = idx(t0);
  for (let k = 0; k < idx(.18); k++) {
    const t = k / SR;
    const v = f(rnd(), 2200, .8).bp * Math.exp(-t * 26) + Math.sin(TAU * 190 * t) * Math.exp(-t * 30) * .5;
    put(i0 + k, v * .6 * g, 0, .2 * g);
  }
}
function hat(t0, open = false, g = 1, pan = .25) {
  const f = svf(), i0 = idx(t0), d = open ? .2 : .05;
  for (let k = 0; k < idx(d); k++) {
    const t = k / SR;
    put(i0 + k, f(rnd(), 7000, .5).hp * Math.exp(-t * (open ? 14 : 70)) * .22 * g, pan);
  }
}
function bass(t0, dur, midi, g = 1, bright = 1) {
  const f = svf(), i0 = idx(t0), fr = nfreq(midi); let p1 = 0, p2 = 0;
  for (let k = 0; k < idx(dur + .03); k++) {
    const t = k / SR;
    p1 += fr / SR; p2 += fr * 1.006 / SR;
    const x = saw(p1) + saw(p2) * .7 + Math.sin(TAU * p1) * .8;
    const cut = 140 + 900 * bright * Math.exp(-t * 14);
    const env = Math.min(1, t * 400) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / .03));
    const i = i0 + k; if (i >= N) break;
    put(i, Math.tanh(f(x, cut, .5).lp * 1.4) * .42 * env * g * SC[i]);
  }
}
function supersaw(t0, dur, midis, g = 1, cutHi = 3200, cutLo = 700, rel = .15, send = .45) {
  const voices = [];
  for (const m of midis) for (const d of [-.012, 0, .011]) voices.push({ f: nfreq(m) * (1 + d), ph: Math.abs(rnd()), pan: d * 40 });
  const fl = svf(), fr = svf(), i0 = idx(t0);
  for (let k = 0; k < idx(dur + rel); k++) {
    const t = k / SR; let l = 0, r = 0;
    for (const v of voices) { v.ph += v.f / SR; const s = saw(v.ph); l += s * (1 - v.pan); r += s * (1 + v.pan); }
    const cut = cutLo + (cutHi - cutLo) * Math.exp(-t * 9);
    const env = Math.min(1, t * 300) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel));
    const i = i0 + k; if (i >= N) break;
    const a = fl(l, cut, .6).lp * env * g * .07 * SC[i], b = fr(r, cut, .6).lp * env * g * .07 * SC[i];
    L[i] += a; R[i] += b; VL[i] += a * send; VR[i] += b * send;
  }
}
function pad(t0, dur, midis, g = 1, cut = 900) {
  const voices = [];
  for (const m of midis) for (const d of [-.008, .007]) voices.push({ f: nfreq(m) * (1 + d), ph: Math.abs(rnd()), side: d > 0 ? 1 : -1 });
  const fl = svf(), fr = svf(), i0 = idx(t0), att = .35, rel = 1.2;
  for (let k = 0; k < idx(dur + rel); k++) {
    const t = k / SR; let l = 0, r = 0;
    for (const v of voices) { v.ph += v.f / SR; const s = saw(v.ph); if (v.side < 0) l += s; else r += s; }
    const env = Math.min(1, t / att) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel));
    const i = i0 + k; if (i >= N) break;
    const a = fl(l, cut, .8).lp * env * g * .06, b = fr(r, cut, .8).lp * env * g * .06;
    L[i] += a; R[i] += b; VL[i] += a * .6; VR[i] += b * .6;
  }
}
function pluck(t0, midi, g = 1, pan = 0) {
  const i0 = idx(t0), fr = nfreq(midi); let ph = 0; const f = svf();
  for (let k = 0; k < idx(.22); k++) {
    const t = k / SR; ph += fr / SR;
    const x = (ph % 1 < .5 ? 1 : -1) * .6 + saw(ph) * .4;
    put(i0 + k, f(x, 600 + 4000 * Math.exp(-t * 25), .6).lp * Math.exp(-t * 14) * .14 * g, pan, .35);
  }
}
function impact(t0, g = 1, big = false) {
  const i0 = idx(t0), fl = svf(); let ph = 0;
  const d = big ? 2.2 : 1.2;
  for (let k = 0; k < idx(d); k++) {
    const t = k / SR, f = 30 + 55 * Math.exp(-t * 5); ph += f / SR;
    const sub = Math.sin(TAU * ph) * Math.exp(-t * (big ? 2.2 : 3.5));
    const nz = fl(rnd(), 400 + 2500 * Math.exp(-t * 6), .7).lp * Math.exp(-t * (big ? 4 : 7));
    put(i0 + k, (Math.tanh(sub * 1.5) * .7 + nz * .8) * g, 0, .5 * g);
  }
  if (big) crash(t0, g * .9);
}
function crash(t0, g = 1) {
  const fl = svf(), fr = svf(), i0 = idx(t0);
  for (let k = 0; k < idx(2.2); k++) {
    const t = k / SR, e = Math.exp(-t * 2.2) * .16 * g, i = i0 + k; if (i >= N) break;
    const a = fl(rnd(), 6500, .4).hp * e, b = fr(rnd(), 6500, .4).hp * e;
    L[i] += a; R[i] += b; VL[i] += a * .4; VR[i] += b * .4;
  }
}
function whoosh(t0, g = 1, long = false) {
  const f = svf(), d = long ? .7 : .38, i0 = idx(t0 - d * .55);
  for (let k = 0; k < idx(d); k++) {
    const x = k / idx(d), fc = 500 + 3800 * Math.sin(Math.PI * x);
    const env = Math.pow(Math.sin(Math.PI * x), 2);
    put(i0 + k, f(rnd(), fc, .35).bp * env * .55 * g, -0.8 + 1.6 * x, .15);
  }
}
function riser(t0, dur, g = 1) {
  const f = svf(), i0 = idx(t0); let ph = 0;
  for (let k = 0; k < idx(dur); k++) {
    const x = k / idx(dur), fc = 300 * Math.pow(30, x);
    ph += (180 * Math.pow(6, x)) / SR;
    const v = f(rnd(), fc, .25).bp * .5 + Math.sin(TAU * ph) * .08;
    put(i0 + k, v * x * x * .7 * g, Math.sin(x * 20) * .3, .25);
  }
}
function swell(t0, dur, g = 1) {
  const f = svf(), i0 = idx(t0);
  for (let k = 0; k < idx(dur); k++) { const x = k / idx(dur); put(i0 + k, f(rnd(), 5000, .4).hp * Math.pow(x, 3) * .35 * g, 0, .3); }
}
function tap(t0, g = 1) {
  const i0 = idx(t0);
  for (let k = 0; k < idx(.04); k++) { const t = k / SR; put(i0 + k, (Math.sin(TAU * 1700 * t) * .6 + rnd() * .3) * Math.exp(-t * 110) * .4 * g, .2); }
}
function tick(t0, g = 1) {
  const i0 = idx(t0);
  for (let k = 0; k < idx(.02); k++) { const t = k / SR; put(i0 + k, Math.sin(TAU * 2600 * t) * Math.exp(-t * 220) * .5 * g, .4); }
}
function checkDing(t0) {
  tap(t0, 1.2);
  for (const [fr, dl, g] of [[1318.5, 0, .22], [1975.5, .06, .2], [2637, .12, .1]]) {
    const i0 = idx(t0 + dl);
    for (let k = 0; k < idx(.9); k++) { const t = k / SR; put(i0 + k, Math.sin(TAU * fr * t) * Math.exp(-t * 5) * g, .1, .7); }
  }
  impact(t0, .55);
}

/* ── arrangement ── */
const has = (b, a, z) => b >= a && b < z;
for (let b = 0; b < 48; b++) {
  const t = bt(b), ch = chordAt(b);
  const groove = has(b, 0, 24) || has(b, 28, 48);
  const peak = has(b, 32, 44);
  // kick
  if (groove && !(b === 23)) kick(t, has(b, 44, 48) ? .9 : 1);
  // claps on 2 & 4
  if (groove && b % 2 === 1 && !has(b, 28, 32)) clap(t, peak ? 1 : .85, b % 4 === 1 ? -.1 : .1);
  // hats
  if (groove) {
    hat(t + B / 2, true, peak ? 1.1 : .9, .3);
    if (has(b, 8, 24) || peak) for (const q of [.25, .75]) hat(t + B * q, false, .8, -.3);
  }
  // bass: rolling 16ths off the kick
  if (groove) {
    const bright = has(b, 28, 32) ? .3 + .7 * (b - 28) / 4 : peak ? 1.2 : .8;
    for (const q of [.25, .5, .75]) bass(t + B * q, B * .2, ch.root - 12 + (q === .5 ? 12 : 0), 1, bright);
  }
  // stabs: syncopated pattern per bar
  if ((has(b, 16, 24) || peak || has(b, 44, 48)) && b % 4 === 0) {
    for (const q of [0, .75, 1.5, 2.5, 3.25]) supersaw(t + B * q, B * .3, ch.tones, peak ? 1 : .75, peak ? 3800 : 2600);
  }
  if (has(b, 8, 16) && b % 4 === 0) supersaw(t, B * .4, ch.tones, .6, 2400);
  // arp in the peak
  if (peak) {
    const notes = [...ch.tones.map(m => m + 12), ch.tones[1] + 24];
    for (let s = 0; s < 4; s++) pluck(t + B * s / 4, notes[(b * 4 + s) % notes.length], .9, s % 2 ? .35 : -.35);
  }
}
// hook: chord stab on the downbeat for the first word
supersaw(0, B * .5, PROG[0].tones, .9, 4000);
// stop (24–28): pad + heartbeat sub
pad(bt(24), bt(4), [45, 57, 60, 64], 1.1, 700);
for (const b of [24, 25, 27]) { const i0 = idx(bt(b)); let ph = 0; for (let k = 0; k < idx(.35); k++) { const t = k / SR; ph += (40 + 30 * Math.exp(-t * 20)) / SR; put(i0 + k, Math.sin(TAU * ph) * Math.exp(-t * 9) * .55); } }
// build (28–32): snare roll accelerating
for (let b = 28; b < 32; b += .5) if (b < 30) snare(bt(b), .5 + (b - 28) * .1);
for (let b = 30; b < 31; b += .25) snare(bt(b), .75);
for (let b = 31; b < 32; b += .125) snare(bt(b), .8 + (b - 31) * .3);
// landing (44–48) pad under the three phones, end chord at 48
pad(bt(44), bt(4), [45, 57, 60, 64, 69], .9, 1400);
supersaw(bt(48), bt(5), [33, 45, 57, 60, 64, 69], 1.1, 2600, 500, 1.6, .7);
pad(bt(48), bt(4.6), [57, 60, 64, 72], .9, 1100);

/* ── sfx from the film's cues ── */
for (const c of meta.cues) {
  const g = c.gain ?? 1;
  switch (c.type) {
    case 'hit': impact(c.t, g * .8, !!c.big); break;
    case 'slam': impact(c.t, g, true); break;
    case 'whoosh': whoosh(c.t, g, !!c.long); break;
    case 'tap': tap(c.t, g); break;
    case 'tick': tick(c.t, g); break;
    case 'riser': riser(c.t, c.dur, g); break;
    case 'swell': swell(c.t, c.dur, g); break;
    case 'check': checkDing(c.t); break;
  }
}

/* ── reverb (Schroeder) on the send bus ── */
function reverb(inp, offs) {
  const out = new Float32Array(N);
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map(d => ({ d: d + offs, buf: new Float32Array(d + offs), i: 0, lp: 0 }));
  const aps = [556, 441, 341].map(d => ({ d: d + offs, buf: new Float32Array(d + offs), i: 0 }));
  for (let n = 0; n < N; n++) {
    let s = 0;
    for (const c of combs) { const y = c.buf[c.i]; c.lp = y * .75 + c.lp * .25; c.buf[c.i] = inp[n] * .3 + c.lp * .82; c.i = (c.i + 1) % c.d; s += y; }
    for (const a of aps) { const y = a.buf[a.i]; const x = s + y * -.5; a.buf[a.i] = x; s = y + x * .5; a.i = (a.i + 1) % a.d; }
    out[n] = s;
  }
  return out;
}
const RL = reverb(VL, 0), RR = reverb(VR, 23);

/* ── master ── */
let peak = 0;
const mix = new Float32Array(N * 2);
// section levels: the opening sits a little under the peak so the drop lands
const SECTION = [[0, .78], [8, .8], [16, .86], [24, .95], [28, .9], [32, 1], [44, 1], [48, 1]];
const secGain = t => { const b = t / B; let g = SECTION[0][1]; for (const [s, v] of SECTION) if (b >= s) g = v; return g; };
for (let n = 0; n < N; n++) {
  const fadeOut = Math.min(1, (DUR - n / SR) / .35);
  const drive = .62 * secGain(n / SR);
  const l = Math.tanh((L[n] + RL[n] * .32) * drive) * fadeOut, r = Math.tanh((R[n] + RR[n] * .32) * drive) * fadeOut;
  mix[n * 2] = l; mix[n * 2 + 1] = r; peak = Math.max(peak, Math.abs(l), Math.abs(r));
}
const norm = .89 / peak;
const wav = Buffer.alloc(44 + N * 4);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + N * 4, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(SR, 24);
wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(N * 4, 40);
for (let n = 0; n < N * 2; n++) wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix[n] * norm * 32767))), 44 + n * 2);
writeFileSync(join(ROOT, 'out/soundtrack.wav'), wav);
console.log(`soundtrack.wav: ${DUR.toFixed(2)}s, ${meta.cues.length} cues, peak ${peak.toFixed(2)} → normalized`);
