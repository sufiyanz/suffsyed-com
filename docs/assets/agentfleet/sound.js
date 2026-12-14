// The glen's sound, made on the spot with WebAudio: there are no recordings to fetch, so it costs nothing until it's
// wanted. It stays off until the visitor asks for it, and is remembered after.
//
// Beds of filtered noise follow the land under the visitor: wind on the tops, the burn, lapping at a loch, surf on the
// shore, a mill wheel, a café's murmur, the forge, crickets at night, and sand blowing off the dune crests. One-off calls come from whatever makes them:
// a sheep, the smith's anvil, the foghorn, a bird. Footsteps follow the feet, and the story has its own small sounds:
// a courier's bell going by, the letterbox, and a chime for the say-so. Over it all, quietly, the haven's own music
// (score.js): made up as it goes, never the same twice, and softer indoors; and each gathering and some of the houses
// with a music of their own that comes in as the visitor nears them.
//
// The gatherings sound as they look: the souk's crowd, its grill sizzling and spitting, the hookahs bubbling as
// someone draws on one, kahwa poured from the dallah, the dice clattering on the board and the fountain's trickle; a
// rally's pock and bounce and the bank's polite applause; the circuit's crowd and its loudspeaker, and each car
// in its own voice (the piano plays itself, the bath sloshes and its duck squeaks, the sofa's springs go); the Sunday
// Club's freewheels, its bells and the gramophone on the back of one bike; cups at the Halfway Hut, and its kettle.
import { sky } from "./render.js";
import { STATIONS, STUDY, LANE_HALF, FETES } from "./land.js";
import { Score } from "./score.js";

const KEY = "fleet:sound";
const VOL = 1.8;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
// How much of a sound reaches someone d metres off: all of it close by, falling away past ref.
const near = (d, ref) => 1 / (1 + (Math.max(d, 0) / ref) ** 2);
const rand = (a, b) => a + Math.random() * (b - a);
// The pond chime opens on D or G and rises through A to D: notes the score's day and night scales share.
const WATER_NOTES = [587, 784];
const pick = a => a[(Math.random() * a.length) | 0];
// What each house sounds like indoors: voices, cups, a clock, a typewriter, pages, the forge, a bell on the door.
const ROOMS = {
  tearoom: { murmur: 1, clink: 1, bell: 1 },
  press: { murmur: 0.8, clink: 0.6, type: 1, bell: 1 },
  manor: { clock: 1, pages: 1 },
  curio: { clock: 0.8, bell: 1 },
  study: { clock: 0.6, pages: 0.5 },
  smithy: { forge: 1 },
  camp: { murmur: 0.6, clink: 0.8 },
};
// Whose music it is near each gathering, and near (or in) some of the houses.
const FETE_MOOD = { souk: "souk", tennis: "lawn", circuit: "circuit", halfway: "lawn" };
const HOUSE_MOOD = { lighthouse: "shore", observatory: "shore", smithy: "forge", curio: "curio", manor: "lawn", estate: "lawn" };
// The gramophone's airs, on the notes every hour's scale shares (D, E, A, B), as [semitones above D4, beats].
const AIRS = [
  [[12, 1], [9, 0.5], [7, 0.5], [9, 1], [12, 1], [14, 1.5], [12, 0.5], [9, 1], [7, 2]],
  [[7, 0.5], [9, 0.5], [12, 1], [12, 0.5], [14, 0.5], [12, 1], [9, 1], [7, 0.5], [2, 0.5], [0, 2]],
  [[0, 1], [2, 0.5], [7, 0.5], [9, 1.5], [7, 0.5], [9, 0.5], [12, 0.5], [14, 1], [12, 2]],
];
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const remember = on => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private mode */ } };
const recall = () => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } };

// The shape of a sound in time: a quick rise, maybe a hold, then a fall to silence by `dur`.
function env(p, t, a, dur, g, hold = 0) {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(g, t + a);
  if (hold) p.setValueAtTime(g, t + a + hold);
  p.exponentialRampToValueAtTime(0.0001, t + dur);
}

// Seconds of noise that loop without a seam: white, pink (Kellet's filter) or brown (a leaky random walk).
function noise(ctx, kind, secs = 4) {
  const n = (ctx.sampleRate * secs) | 0, m = (ctx.sampleRate * 0.05) | 0, x = new Float32Array(n + m);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < n + m; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      x[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    } else if (kind === "brown") { last = (last + 0.02 * w) / 1.02; x[i] = last * 3.5; }
    else x[i] = w * 0.5;
  }
  // The head is crossfaded with what follows the tail, so the end runs straight on into the start.
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    if (i >= m) { d[i] = x[i]; continue; }
    const k = i / m;
    d[i] = x[i] * Math.sqrt(k) + x[n + i] * Math.sqrt(1 - k);
  }
  return buf;
}

// A room to hear things in: a couple of seconds of decaying noise, a little different in each ear.
function space(ctx, secs = 2.2) {
  const n = (ctx.sampleRate * secs) | 0, buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2 * 0.6;
  }
  return buf;
}

export class Sound {
  constructor(world, button) {
    this.w = world; this.btn = button; this.on = false; this.ctx = null; this.k = 0; this.armed = false;
    this.clock = 0; this.due = {}; this.rung = new Set(); this.stepAt = NaN; this.strokeAt = NaN; this.sec = NaN;
    this.roomWas = null; this.surface = "grass"; this.homes = new WeakMap(); this.offs = []; this.tock = false;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!button) return;
    if (!AC) { button.hidden = true; return; }
    // A saved preference isn't playback yet. Tapping the speaker first should start sound, not turn it off.
    this.armed = recall();
    const tap = () => {
      this.toggle(!this.live());
      if (this.k > 0) this.chime(this.here(), this.ctx.currentTime + 0.08, WATER_NOTES, 0.08);
    };
    button.addEventListener("click", tap);
    this.offs.push(() => button.removeEventListener("click", tap));
    // Touch grants activation on release, not pointerdown. WebKit can also be "interrupted" after a call.
    const stage = world.el.stage, nudge = e => {
      if (button.contains(e.target)) return;
      if (this.armed) this.toggle(true);
      else if (this.k > 0 && !this.live()) this.resume();
    };
    for (const event of ["pointerup", "touchend", "keydown"]) {
      stage.addEventListener(event, nudge, { capture: true, passive: true });
      this.offs.push(() => stage.removeEventListener(event, nudge, true));
    }
  }
  sync() { this.btn?.setAttribute("aria-pressed", String(this.live())); }
  toggle(on) {
    this.armed = false;
    this.on = on; remember(on);
    this.k = NaN;
    this.w.wake();
  }
  // On iOS the default Web Audio session follows the ringer switch rather than media volume.
  playback(active) {
    try {
      const session = navigator.audioSession;
      if (!session) return;
      if (active && session.type === "auto" && matchMedia("(any-pointer: coarse)").matches) {
        session.type = "playback";
        this.ownsPlayback = true;
      } else if (!active && this.ownsPlayback) {
        if (session.type === "playback") session.type = "auto";
        this.ownsPlayback = false;
      }
    } catch (error) { console.warn("AIternia could not change the audio session:", error); }
  }
  resume() {
    const ctx = this.ctx;
    if (ctx.state === "running" || ctx.state === "closed") return;
    ctx.resume().catch(error => {
      if (this.ctx !== ctx || !this.k || this.live()) return;
      console.warn("AIternia could not resume sound:", error);
      this.w.say("Sound paused. Tap the speaker to try again.");
      this.playback(false);
      this.on = false; this.k = 0; this.armed = true;
      this.sync();
    });
  }
  // Called whenever the glen wakes or rests: full while it runs, low under the map, silent (and asleep) otherwise.
  rest(run, map) {
    const k = !this.on ? 0 : run ? 1 : map ? 0.35 : 0;
    if (k === this.k) return;
    const up = k > (this.k || 0);
    this.k = k;
    clearTimeout(this.sleep);
    this.playback(k > 0);
    if (k > 0) {
      try { this.start(); }
      catch (error) {
        console.warn("AIternia could not start sound:", error);
        this.w.say("Sound unavailable. Tap the speaker to try again.");
        this.on = false; this.k = 0;
        this.close();
      }
    }
    this.sync();
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime, g = this.master.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(k * VOL, t, up ? 0.5 : 0.12);
    if (k === 0) this.sleep = setTimeout(() => {
      if (this.k === 0 && ctx.state !== "closed") ctx.suspend().catch(error => console.warn("AIternia could not suspend sound:", error));
    }, 900);
  }
  live() { return this.on && this.ctx?.state === "running" && this.k > 0; }

  // ---- building the sound ----
  start() {
    if (this.ctx && this.ctx.state !== "closed") return this.resume();
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext, ctx = (this.ctx = new AC());
    ctx.onstatechange = () => this.sync();
    this.resume();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.006; comp.release.value = 0.25;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.master.connect(comp).connect(ctx.destination);
    // Out of doors, and the reverb: stepping inside muffles both, so the room's own sounds come forward.
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = "lowpass"; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.5;
    this.out = ctx.createGain();
    this.out.connect(this.muffle).connect(this.master);
    this.verb = ctx.createConvolver(); this.verb.buffer = space(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    this.verb.connect(wet).connect(this.muffle);
    this.noise = { white: noise(ctx, "white"), pink: noise(ctx, "pink"), brown: noise(ctx, "brown") };
    const o = this.out, m = this.master;
    this.beds = {
      air: this.bed("brown", o, ["lowpass", 420, 0.5]),
      gust: this.bed("pink", o, ["bandpass", 900, 4]),
      burn: this.bed("pink", o, ["highpass", 500, 0.5], ["bandpass", 1800, 0.9]),
      wheel: this.bed("pink", o, ["bandpass", 700, 1.2]),
      lap: this.bed("brown", o, ["lowpass", 380, 0.7]),
      sea: this.bed("brown", o, ["lowpass", 500, 0.6]),
      foam: this.bed("white", o, ["highpass", 2600, 0.5]),
      roll: this.bed("white", m, ["bandpass", 1700, 0.5]),
      forge: this.bed("brown", m, ["lowpass", 220, 0.8]),
      murmur: [0, 1, 2].map(() => this.bed("pink", m, ["bandpass", 500, 2.5])),
      crickets: this.crickets(o),
      drift: this.bed("white", o, ["highpass", 2400, 0.4], ["bandpass", 4800, 0.6]),
      sizzle: this.bed("white", o, ["highpass", 2500, 0.5], ["bandpass", 5500, 0.6]),
      fount: this.bed("pink", o, ["highpass", 900, 0.5], ["bandpass", 2400, 0.8]),
      purr: this.bed("pink", o, ["bandpass", 160, 2]),
    };
    this.homes = new WeakMap();
    this.heard = new WeakMap();
    this.carDue = new WeakMap();
    this.places = [...STATIONS, STUDY];
    this.station = Object.fromEntries(this.places.map(s => [s.id, s]));
    // The music goes straight to the master, so a room doesn't muffle it, only quietens it a little.
    this.score = new Score(ctx, this.master);
  }
  // A loop of noise through its filters, at nothing until it's wanted.
  bed(kind, bus, ...filters) {
    const ctx = this.ctx, src = ctx.createBufferSource();
    src.buffer = this.noise[kind]; src.loop = true;
    let n = src;
    const f = filters.map(([type, freq, Q]) => {
      const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = Q;
      n.connect(b); n = b;
      return b;
    });
    const g = ctx.createGain(), p = ctx.createStereoPanner();
    g.gain.value = 0;
    n.connect(g).connect(p).connect(bus);
    src.start(0, Math.random() * src.buffer.duration);
    return { src, f, g, p };
  }
  // Three crickets, each a high note pulsed quickly and gated slowly, a little apart and out of step.
  crickets(bus) {
    const ctx = this.ctx, g = ctx.createGain(), srcs = [];
    g.gain.value = 0; g.connect(bus);
    const wave = (type, f) => { const s = ctx.createOscillator(); s.type = type; s.frequency.value = f; srcs.push(s); return s; };
    const mod = (param, s, depth) => { const d = ctx.createGain(); d.gain.value = depth; s.connect(d).connect(param); };
    for (const [f, pulse, gate, pan] of [[4400, 27, 1.6, -0.55], [4760, 31, 1.15, 0.5], [4120, 23, 0.85, 0.1]]) {
      const tone = wave("sine", f), a = ctx.createGain(), b = ctx.createGain(), p = ctx.createStereoPanner();
      a.gain.value = 0.5; b.gain.value = 0.5; p.pan.value = pan;
      mod(a.gain, wave("square", pulse), 0.5);
      mod(b.gain, wave("square", gate), 0.5);
      tone.connect(a).connect(b).connect(p).connect(g);
    }
    for (const s of srcs) s.start(ctx.currentTime + Math.random());
    return { g, p: null, srcs };
  }
  set(b, gain, pan = 0, tc = 0.3) {
    const t = this.ctx.currentTime;
    b.g.gain.setTargetAtTime(gain, t, tc);
    b.p?.pan.setTargetAtTime(pan, t, tc);
  }

  // ---- one-offs ----
  // Somewhere for a one-off to play: its level and side, a send to the reverb, unplugged once it's done.
  voice(g, pan, bus, wet, life = 4) {
    const ctx = this.ctx, v = ctx.createGain(), p = ctx.createStereoPanner(), s = ctx.createGain();
    v.gain.value = g; p.pan.value = pan; s.gain.value = wet;
    v.connect(p); p.connect(bus); p.connect(s).connect(this.verb);
    setTimeout(() => { v.disconnect(); p.disconnect(); s.disconnect(); }, life * 1000);
    return v;
  }
  // A one-off from a place in the glen: quieter further off, to its side, and wetter with distance.
  from(x, z, ref, g = 1, life = 4) {
    const P = this.w.P, d = Math.hypot(x - P.x, z - P.z);
    const k = g * near(d, ref) * (this.w.moments.visit ? 1 - 0.85 * sstep(1.5, 9, d) : 1);
    if (k < 0.015) return null;
    return this.voice(k, clamp((x - P.x) / 16, -0.85, 0.85), this.out, clamp(0.12 + d / 50, 0.12, 0.6), life);
  }
  // Close by: in the room with the visitor, or the visitor's own.
  here(g = 1, pan = 0, wet = 0.15, life = 4) { return this.voice(g, pan, this.master, wet, life); }
  tone(dest, t, o) {
    const s = this.ctx.createOscillator();
    s.type = o.type ?? "sine";
    s.frequency.setValueAtTime(o.f, t);
    for (const [dt, f] of o.glide ?? []) s.frequency.exponentialRampToValueAtTime(f, t + dt);
    if (o.vib) this.lfo(s.frequency, t, o.dur, ...o.vib);
    this.shape(s, dest, t, o);
    s.start(t); s.stop(t + o.dur + 0.05);
  }
  hiss(dest, t, o) {
    const s = this.ctx.createBufferSource(), b = this.noise[o.kind ?? "white"];
    s.buffer = b;
    this.shape(s, dest, t, o);
    s.start(t, Math.random() * (b.duration - o.dur - 0.2), o.dur + 0.05);
  }
  // Through its filters ([type, freq, Q, glide to, gain dB]) and its envelope, maybe a tremble, into dest.
  shape(src, dest, t, o) {
    const ctx = this.ctx;
    let n = src;
    for (const [type, f, Q = 1, to, db] of o.filters ?? []) {
      const b = ctx.createBiquadFilter();
      b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = Q;
      if (to) b.frequency.exponentialRampToValueAtTime(to, t + o.dur);
      if (db != null) b.gain.value = db;
      n.connect(b); n = b;
    }
    const e = ctx.createGain();
    env(e.gain, t, o.a ?? 0.005, o.dur, o.g ?? 0.3, o.hold);
    n.connect(e);
    if (!o.trem) { e.connect(dest); return; }
    const m = ctx.createGain();
    m.gain.value = 1 - o.trem[1];
    this.lfo(m.gain, t, o.dur, o.trem[0], o.trem[1]);
    e.connect(m).connect(dest);
  }
  lfo(param, t, dur, rate, depth) {
    const o = this.ctx.createOscillator(), d = this.ctx.createGain();
    o.frequency.value = rate; d.gain.value = depth;
    o.connect(d).connect(param);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // A struck bell or bar: partials [ratio, level, decay], from a fundamental f.
  strike(dest, t, f, partials, g = 0.2) {
    for (const [r, l, d] of partials) this.tone(dest, t, { f: f * r, dur: d, a: 0.002, g: g * l });
  }

  // ---- the voices of the glen ----
  bird(d, t) {
    const kind = pick(["robin", "chiff", "blackbird", "wren", "robin"]);
    let at = t;
    if (kind === "chiff") {
      for (let i = 0, n = 5 + ((Math.random() * 5) | 0); i < n; i++, at += 0.3) {
        const f = i % 2 ? 4300 : 5200;
        this.tone(d, at, { f, glide: [[0.07, f * 0.78]], dur: 0.08, a: 0.004, g: 0.08 });
      }
    } else if (kind === "wren") {
      const f0 = rand(3800, 5200);
      for (let i = 0, n = 14 + ((Math.random() * 9) | 0); i < n; i++, at += 0.048) {
        const f = f0 * rand(0.9, 1.2);
        this.tone(d, at, { f, glide: [[0.03, f * 1.15]], dur: 0.036, a: 0.003, g: 0.06 });
      }
    } else if (kind === "blackbird") {
      for (let i = 0, n = 4 + ((Math.random() * 4) | 0); i < n; i++) {
        const f = rand(1700, 3000), dur = rand(0.12, 0.32);
        this.tone(d, at, { f, glide: [[dur * 0.8, f * rand(0.8, 1.25)]], dur, a: 0.02, g: 0.08, vib: [rand(18, 30), f * 0.02] });
        at += dur + rand(0.03, 0.12);
      }
    } else {
      for (let i = 0, n = 6 + ((Math.random() * 5) | 0); i < n; i++) {
        const f = rand(2600, 5800), dur = rand(0.05, 0.16);
        this.tone(d, at, { f, glide: [[dur, f * rand(0.7, 1.4)]], dur, a: 0.006, g: 0.065 });
        at += dur + rand(0.02, 0.08);
      }
    }
  }
  gull(d, t) {
    for (let i = 0, n = 2 + ((Math.random() * 3) | 0); i < n; i++) {
      const f = rand(1150, 1400), at = t + i * rand(0.34, 0.42);
      this.tone(d, at, {
        type: "sawtooth", f, glide: [[0.06, f * 1.45], [0.32, f * 0.8]], dur: 0.34, a: 0.02, g: 0.16, vib: [9, 20],
        filters: [["lowpass", 3400, 0.7], ["peaking", 1800, 4, null, 12], ["peaking", 3000, 5, null, 8]],
      });
    }
  }
  owl(d, t) {
    const note = (at, dur, f, vib) => this.tone(d, t + at, {
      type: "triangle", f, glide: [[dur, f * 0.95]], dur, a: dur * 0.3, g: 0.14, vib, filters: [["lowpass", 900, 0.7]],
    });
    note(0, 0.55, 410); note(1.45, 0.16, 425); note(1.68, 0.13, 420); note(1.9, 0.95, 405, [5, 9]);
  }
  foghorn(d, t) {
    for (const [f, g] of [[92, 0.4], [138, 0.22]]) {
      this.tone(d, t, {
        type: "sawtooth", f, glide: [[2.1, f], [2.9, f * 0.86]], dur: 3.1, a: 0.5, hold: 1.5, g,
        filters: [["lowpass", 520, 2.5]],
      });
    }
  }
  anvil(d, t) {
    const ring = [[1, 1, 1.4], [2.5, 0.55, 0.9], [4, 0.3, 0.6], [5.38, 0.18, 0.4]];
    for (let i = 0, n = 3 + ((Math.random() * 4) | 0); i < n; i++) {
      const at = t + i * 0.62;
      this.strike(d, at, 1180, ring, 0.2);
      this.hiss(d, at, { dur: 0.03, g: 0.25, filters: [["bandpass", 3500, 0.8]] });
      this.strike(d, at + 0.17, 1180, ring, 0.07);
    }
  }
  cockerel(d, t) {
    const call = (at, f, glide, dur, g) => this.tone(d, t + at, {
      type: "sawtooth", f, glide, dur, a: 0.03, g, vib: [28, 16],
      filters: [["lowpass", 3600, 0.7], ["peaking", 1300, 3, null, 12], ["peaking", 2600, 4, null, 9]],
    });
    call(0, 480, [[0.1, 520]], 0.12, 0.12);
    call(0.18, 600, [[0.1, 640]], 0.14, 0.13);
    call(0.4, 560, [[0.14, 720], [0.6, 700], [1.0, 430]], 1.05, 0.15);
  }
  baa(d, t, lamb = false) {
    const f = lamb ? rand(380, 460) : rand(200, 260), dur = rand(0.55, 0.9);
    this.tone(d, t, {
      type: "sawtooth", f, glide: [[dur, f * 0.9]], dur, a: 0.05, g: 0.2, trem: [rand(8, 11), 0.55],
      filters: [["lowpass", 3000, 0.7], ["peaking", 750, 4, null, 12], ["peaking", 1500, 5, null, 9]],
    });
  }
  moo(d, t) {
    const f = rand(112, 138), dur = rand(1.3, 1.8);
    this.tone(d, t, {
      type: "sawtooth", f, glide: [[dur * 0.25, f * 1.1], [dur, f * 0.75]], dur, a: 0.15, g: 0.32,
      filters: [["lowpass", 280, 1.2, 700], ["peaking", 500, 2, null, 6]],
    });
  }
  // A camel's complaint: a low gargling burble that rises and sinks, rougher than a cow's.
  grumble(d, t, calf = false) {
    const f = calf ? rand(150, 190) : rand(78, 98), dur = rand(1.1, 1.6);
    this.tone(d, t, {
      type: "sawtooth", f, glide: [[dur * 0.3, f * 1.25], [dur, f * 0.8]], dur, a: 0.12, g: 0.26, trem: [rand(14, 19), 0.6],
      filters: [["lowpass", 900, 1, 420], ["peaking", 380, 3, null, 8]],
    });
  }
  quack(d, t) {
    for (let i = 0, n = 2 + ((Math.random() * 2) | 0); i < n; i++) {
      const f = rand(520, 600);
      this.tone(d, t + i * 0.19, {
        type: "sawtooth", f, glide: [[0.12, f * 0.88]], dur: 0.13, a: 0.01, g: 0.14,
        filters: [["lowpass", 2800, 0.7], ["peaking", 1200, 6, null, 14], ["peaking", 2300, 4, null, 8]],
      });
    }
  }
  buzz(d, t) {
    const dur = rand(1.8, 2.8);
    for (const f of [218, 224]) {
      this.tone(d, t, { type: "sawtooth", f, glide: [[dur * 0.5, f * 1.04], [dur, f * 0.97]], dur, a: 0.6, g: 0.05, vib: [11, 5], filters: [["lowpass", 1100, 1]] });
    }
  }
  bell(d, t, f = 2093, n = 4) {
    const ring = [[1, 1, 1.1], [2.4, 0.4, 0.7], [3.9, 0.2, 0.45]];
    [0, 0.085, 0.19, 0.32].slice(0, n).forEach((at, i) => this.strike(d, t + at, f * (i % 2 ? 1.12 : 1), ring, 0.14 * (1 - i * 0.22)));
  }
  ding(d, t) {
    const ring = [[1, 1, 0.8], [1.007, 0.8, 0.8], [1.4, 0.5, 0.6], [2.27, 0.25, 0.4]];
    this.strike(d, t, 2600, ring, 0.12);
    this.strike(d, t + 0.17, 2600, ring, 0.1);
  }
  chime(d, t, notes, g = 0.18) {
    const ring = [[1, 1, 1.9], [2, 0.32, 1.2], [3.01, 0.14, 0.8], [4.2, 0.05, 0.5]];
    notes.forEach((f, i) => this.strike(d, t + i * 0.15, f, ring, g * (1 - i * 0.12)));
  }
  letterbox(d, t) {
    this.hiss(d, t, { dur: 0.07, g: 0.35, filters: [["lowpass", 1500, 0.7]] });
    this.tone(d, t, { f: 140, glide: [[0.09, 90]], dur: 0.1, g: 0.4 });
    for (const at of [0.09, 0.16]) this.tone(d, t + at, { f: 1800, dur: 0.04, g: 0.06 });
  }
  clink(d, t) {
    const ring = [[1, 1, 0.35], [1.42, 0.6, 0.25], [1.98, 0.35, 0.18]], f = rand(2900, 3400);
    this.strike(d, t, f, ring, 0.08);
    if (Math.random() < 0.4) this.strike(d, t + 0.07, f, ring, 0.05);
  }
  typing(d, t) {
    let at = t;
    for (let i = 0, n = 6 + ((Math.random() * 14) | 0); i < n; i++, at += rand(0.08, 0.2)) {
      this.hiss(d, at, { dur: 0.025, g: 0.3, filters: [["bandpass", rand(2400, 3200), 1.5]] });
      this.tone(d, at, { f: 150, dur: 0.03, g: 0.2 });
    }
    if (Math.random() < 0.45) {
      this.strike(d, at + 0.1, 2400, [[1, 1, 1], [2, 0.3, 0.6]], 0.08);
      this.hiss(d, at + 0.35, { kind: "pink", dur: 0.38, a: 0.05, g: 0.14, filters: [["bandpass", 900, 0.9, 2200]] });
    }
  }
  tick(d, t, tock) { this.hiss(d, t, { dur: 0.018, g: 0.3, filters: [["bandpass", tock ? 2600 : 3600, 3]] }); }
  page(d, t) { this.hiss(d, t, { kind: "pink", dur: 0.42, a: 0.1, g: 0.12, filters: [["bandpass", 2600, 0.6, 1700]] }); }
  // A footfall on what's underfoot, a hoof, or the oars.
  foot(d, t, kind, k = 1) {
    if (kind === "wood") {
      this.tone(d, t, { f: 105, glide: [[0.08, 80]], dur: 0.09, g: 0.22 * k });
      this.hiss(d, t, { kind: "pink", dur: 0.05, g: 0.06 * k, filters: [["bandpass", 700, 0.8]] });
    } else if (kind === "gravel") {
      for (const [at, l] of [[0, 1], [0.022, 0.5], [0.05, 0.35]]) this.hiss(d, t + at, { dur: 0.09, a: 0.004, g: 0.07 * k * l, filters: [["bandpass", rand(2200, 3000), 0.7]] });
    } else if (kind === "wade") {
      this.hiss(d, t, { kind: "pink", dur: 0.32, a: 0.03, g: 0.13 * k, filters: [["bandpass", rand(420, 560), 0.9, 900]] });
      this.tone(d, t + 0.05, { f: rand(700, 900), glide: [[0.06, 1400]], dur: 0.07, g: 0.025 * k });
    } else if (kind === "sand") {
      this.hiss(d, t, { kind: "pink", dur: 0.2, a: 0.03, g: 0.075 * k, filters: [["bandpass", rand(480, 640), 0.6, 320]] });
      this.hiss(d, t + 0.04, { dur: 0.12, a: 0.02, g: 0.018 * k, filters: [["highpass", 3800, 0.5]] });
    } else if (kind === "hoof") {
      this.tone(d, t, { f: 330, glide: [[0.05, 210]], dur: 0.06, g: 0.16 * k });
      this.hiss(d, t, { dur: 0.03, g: 0.08 * k, filters: [["bandpass", 1600, 1.2]] });
    } else {
      this.hiss(d, t, { kind: "pink", dur: 0.13, a: 0.012, g: 0.1 * k, filters: [["bandpass", rand(800, 1000), 0.5]] });
    }
  }
  oar(d, t) {
    this.hiss(d, t, { kind: "pink", dur: 0.55, a: 0.06, g: 0.16, filters: [["bandpass", 750, 0.7]] });
    for (const at of [0.55, 0.7]) this.tone(d, t + at, { f: 1300, glide: [[0.04, 2100]], dur: 0.045, g: 0.025 });
  }

  // ---- the gatherings ----
  // Fat spitting on the coals.
  pop(d, t) { this.hiss(d, t, { dur: 0.03, a: 0.001, g: 0.22, filters: [["bandpass", rand(1800, 4200), 2]] }); }
  // A hookah's water as someone draws on it: low bubbles rising.
  bubble(d, t) {
    for (let i = 0, n = 2 + ((Math.random() * 3) | 0); i < n; i++) {
      const f = rand(170, 400);
      this.tone(d, t + rand(0, 0.1), { f, glide: [[0.05, f * 1.8]], dur: 0.06, a: 0.004, g: 0.1 });
    }
  }
  // Kahwa from the dallah's long beak: the note of the cup rising as it fills, and the cup set down.
  pour(d, t) {
    this.hiss(d, t, { kind: "pink", dur: 1.2, a: 0.08, hold: 0.8, g: 0.07, filters: [["bandpass", 900, 3, 2300]] });
    this.clink(d, t + 1.35);
  }
  // Dice thrown down on the board, tumbling to rest.
  rattle(d, t) {
    let at = t, gap = 0.09;
    for (let i = 0; i < 6; i++, at += gap, gap *= 0.72) {
      this.tone(d, at, { f: rand(1800, 2600), dur: 0.025, a: 0.001, g: 0.06 * (1 - i * 0.12) });
      this.hiss(d, at, { dur: 0.02, a: 0.001, g: 0.12 * (1 - i * 0.12), filters: [["bandpass", rand(2500, 4000), 3]] });
    }
  }
  // A ball off the strings, and the ball off the grass.
  pock(d, t) {
    this.tone(d, t, { f: 540, glide: [[0.04, 300]], dur: 0.06, a: 0.001, g: 0.3 });
    this.hiss(d, t, { dur: 0.016, a: 0.001, g: 0.2, filters: [["bandpass", 1500, 1.5]] });
  }
  thud(d, t) {
    this.tone(d, t, { f: 180, glide: [[0.05, 110]], dur: 0.07, a: 0.002, g: 0.12 });
    this.hiss(d, t, { kind: "pink", dur: 0.04, g: 0.05, filters: [["lowpass", 900, 0.7]] });
  }
  // The late clappers share Debounce's rhythm; the others clap at their own pace.
  applause(d, t, n = 5, dur = 2.4, together = false) {
    for (let i = 0; i < n; i++) {
      const rate = together ? 9 / Math.PI : rand(3.4, 5.4), f = rand(1100, 2400), k = rand(0.6, 1), end = t + dur * rand(0.65, 1);
      for (let at = t + rand(0, together ? 0.04 : 0.3); at < end; at += (together ? 1 : rand(0.9, 1.1)) / rate) {
        this.hiss(d, at, { dur: 0.03, a: 0.002, g: 0.08 * k * (1 - 0.6 * (at - t) / dur), filters: [["bandpass", f, 1.4]] });
      }
    }
  }
  // The loudspeaker clearing its throat: three notes down.
  tannoy(d, t) {
    const ring = [[1, 1, 1.3], [2, 0.25, 0.7], [3, 0.08, 0.35]];
    [880, 659, 587].forEach((f, i) => this.strike(d, t + i * 0.38, f, ring, 0.11));
  }
  // The cars: the piano playing itself as it goes, the bath sloshing, its duck, the snail, the paper car, the cloud,
  // the sofa's springs; the teacup just clinks.
  keys(d, t) {
    const f = 293.66 * 2 ** (pick([0, 2, 4, 7, 9, 12, 14, 16]) / 12);
    this.strike(d, t, f, [[1, 1, 1.4], [2, 0.4, 0.8], [3, 0.18, 0.5], [4, 0.08, 0.3]], 0.09);
    if (Math.random() < 0.4) this.strike(d, t + 0.003, f * 1.5, [[1, 1, 1], [2, 0.3, 0.5]], 0.05);
  }
  slosh(d, t) { this.hiss(d, t, { kind: "pink", dur: 0.5, a: 0.08, g: 0.1, filters: [["bandpass", 480, 1.2, 950]] }); }
  squeak(d, t) {
    this.tone(d, t, { type: "sawtooth", f: 1150, glide: [[0.07, 1550], [0.18, 1250]], dur: 0.18, a: 0.01, g: 0.06, filters: [["lowpass", 3200, 0.7], ["peaking", 1800, 5, null, 10]] });
  }
  squelch(d, t) {
    this.tone(d, t, { f: 230, glide: [[0.12, 90]], dur: 0.13, a: 0.01, g: 0.1 });
    this.hiss(d, t, { kind: "pink", dur: 0.15, a: 0.02, g: 0.06, filters: [["lowpass", 620, 1.5]] });
  }
  rustle(d, t) { this.hiss(d, t, { kind: "pink", dur: 0.26, a: 0.05, g: 0.08, filters: [["bandpass", 3000, 0.7, 2200]] }); }
  whoosh(d, t) { this.hiss(d, t, { kind: "pink", dur: 1.3, a: 0.5, g: 0.07, filters: [["bandpass", 380, 1.1, 1400]] }); }
  boing(d, t) { this.tone(d, t, { f: 310, glide: [[0.45, 170]], dur: 0.48, a: 0.004, g: 0.1, vib: [13, 38] }); }
  // A dozen pawls ticking over as a bike freewheels.
  freewheel(d, t, dur = 1.1) {
    const rate = rand(11, 16);
    for (let at = t; at < t + dur; at += 1 / rate) this.hiss(d, at, { dur: 0.01, a: 0.001, g: 0.07, filters: [["bandpass", rand(3800, 4600), 4]] });
  }
  // The gramophone on the back of the Club's horn bike: an old air through its horn, wobbling, with the crackle.
  gramophone(d, t) {
    const air = pick(AIRS), beat = rand(0.36, 0.44);
    let at = t;
    for (const [n, b] of air) {
      const f = 293.66 * 2 ** (n / 12), dur = b * beat;
      this.tone(d, at, { type: "square", f, dur: dur * 0.95, a: 0.02, g: 0.035, vib: [0.7, f * 0.007], filters: [["bandpass", 1300, 1.1], ["lowpass", 2600, 0.7]] });
      at += dur;
    }
    for (let i = 0, n = Math.round((at - t) * 9); i < n; i++) this.hiss(d, t + rand(0, at - t), { dur: 0.006, a: 0.001, g: rand(0.02, 0.06), filters: [["highpass", 2500, 0.7]] });
    return at - t;
  }
  // The Halfway Hut's kettle coming to the boil.
  kettle(d, t) {
    this.tone(d, t, { f: 2050, glide: [[1.4, 2500], [2.4, 2450]], dur: 2.4, a: 0.9, hold: 1, g: 0.03, vib: [6, 25] });
    this.hiss(d, t, { dur: 2.6, a: 0.8, hold: 1, g: 0.03, filters: [["bandpass", 3500, 0.8]] });
  }

  // ---- listening as the visitor goes ----
  // Every frame: the feet. Ten times a second: the beds, and whatever might call out.
  update(dt) {
    if (!this.live()) return;
    this.feet();
    if ((this.clock -= dt) > 0) return;
    this.clock = 0.1;
    try { this.listen(); } catch (err) { if (!this.stumbled) { this.stumbled = true; console.error(err); } }
  }
  feet() {
    const P = this.w.P, t = this.ctx.currentTime + 0.01;
    if (P.mode === "walk" || P.mode === "pony") {
      const k = Math.floor(P.gait / (P.mode === "pony" ? Math.PI / 2 : Math.PI));
      if (k !== this.stepAt) {
        const first = Number.isNaN(this.stepAt);
        this.stepAt = k;
        if (!first && P.amp > 0.2) {
          const kind = P.mode === "pony" ? "hoof" : P.wet > 0.2 ? "wade" : this.surface, l = 0.55 + 0.6 * P.run;
          this.foot(this.here(P.mode === "pony" && this.surface === "grass" ? 0.6 : 1, k % 2 ? 0.08 : -0.08, 0.06, 1), t, kind, l);
        }
      }
    } else this.stepAt = NaN;
    // Stepping into a pond, it rings softly as its colour starts to spread.
    const wet = P.wet > 0.2;
    if (wet && !this.wading) this.chime(this.here(0.7, 0, 0.45, 5), t, [pick(WATER_NOTES), 880, 1175], 0.07);
    this.wading = wet;
    if (P.mode === "boat") {
      const k = Math.floor(P.row / TAU);
      if (k !== this.strokeAt) {
        const first = Number.isNaN(this.strokeAt);
        this.strokeAt = k;
        if (!first && P.rowing) this.oar(this.here(1, 0, 0.2, 2), t);
      }
    } else this.strokeAt = NaN;
  }
  // Which house a room belongs to: whichever stands nearest it.
  home(room) {
    let id = this.homes.get(room);
    if (id) return id;
    let bd = Infinity;
    for (const s of this.places) { const d = Math.hypot(s.x - room.x, s.z - room.z); if (d < bd) { bd = d; id = s.id; } }
    this.homes.set(room, id);
    return id;
  }
  listen() {
    const w = this.w, P = w.P, B = this.beds, ctx = this.ctx, now = ctx.currentTime;
    const visit = w.moments.visit;
    const g = w.at(P.x, P.z), inside = w.inside ? 1 : clamp(w.cutK, 0, 1), open = 1 - inside, h = w.hourNow ?? 12, night = sky(h).night;
    const room = inside > 0.5 && w.room ? this.home(w.room) : null, R = (room && ROOMS[room]) || {};
    const dist = id => { const s = this.station[id]; return s ? Math.hypot(s.x - P.x, s.z - P.z) : Infinity; };
    const sands = clamp(g.sand ?? 0, 0, 1);
    this.surface = w.deck(P.x, P.z) != null ? "wood" : g.lane < LANE_HALF + 0.2 ? "gravel" : sands > 0.5 ? "sand" : "grass";

    // Indoors the world outside goes dull and quiet.
    this.out.gain.setTargetAtTime(1 - 0.7 * inside, now, 0.2);
    this.muffle.frequency.setTargetAtTime(600 * (18000 / 600) ** open, now, 0.2);

    // Which way the water lies: down the slope of its distance, and only once it's a little way off.
    const e = 2, L = w.at(P.x - e, P.z), Rt = w.at(P.x + e, P.z);
    const side = (k, d) => clamp(-(Rt[k] - L[k]) / (2 * e), -1, 1) * clamp(d / 6, 0, 1) * 0.75;

    // Wind: more of it up high, on the moor and by the sea, coming and going in gusts.
    const exposure = clamp(clamp(g.h / 18, 0, 1) * 0.6 + g.high * 0.5 + near(g.sea, 30) * 0.3, 0, 1);
    const gust = 0.55 + 0.45 * Math.sin(now * 0.21) * Math.sin(now * 0.077 + 2);
    this.set(B.air, 0.07 + 0.13 * exposure * gust, 0, 0.6);
    B.air.f[0].frequency.setTargetAtTime(260 + 520 * gust * exposure, now, 0.6);
    this.set(B.gust, 0.014 * exposure * gust * gust, Math.sin(now * 0.13) * 0.4, 0.6);
    B.gust.f[0].frequency.setTargetAtTime(600 + 900 * gust, now, 0.6);
    // On the dunes the gusts lift a fine hiss of sand off the crests and pour it down the lee.
    this.set(B.drift, 0.022 * sands * (0.25 + 0.75 * gust * gust), Math.sin(now * 0.09 + 1) * 0.5, 0.5);
    B.drift.f[1].frequency.setTargetAtTime(3800 + 2200 * gust, now, 0.5);

    // The burn babbles: its pitch wanders from moment to moment.
    this.set(B.burn, 0.3 * near(g.Wr, 5), side("Wr", g.Wr), 0.25);
    B.burn.f[1].frequency.setTargetAtTime(rand(1100, 2600), now, 0.05);
    // A mill wheel turning in its lade.
    let wd = Infinity, wx = P.x;
    for (const c of w.life?.chunks?.values() ?? []) for (const m of c.wheels) {
      const d = Math.hypot(m[0] - P.x, m[2] - P.z);
      if (d < wd) { wd = d; wx = m[0]; }
    }
    this.set(B.wheel, 0.24 * near(wd, 6) * (0.6 + 0.4 * Math.sin(now * 2.6)), clamp((wx - P.x) / 12, -0.8, 0.8), 0.08);
    // Still water laps at the shore of a loch, a pond or the canal.
    const lapK = Math.max(0, Math.sin(now * 1.7 + 0.6 * Math.sin(now * 0.5))) ** 2;
    const lap = Math.max(near(g.Wl, 4), P.seat?.id === "ping" ? 0.8 : 0);
    this.set(B.lap, 0.17 * lap * (0.45 + 0.55 * lapK), side("Wl", g.Wl), 0.15);
    // The sea comes in every nine seconds or so, breaks, and draws back with a hiss.
    const ph = ((now + 3) % 9) / 9, swell = ph < 0.7 ? (ph / 0.7) ** 2 : 1 - (ph - 0.7) / 0.3, sea = near(g.sea, 14);
    this.set(B.sea, 0.17 * sea * (0.35 + 0.65 * swell), side("sea", g.sea), 0.2);
    B.sea.f[0].frequency.setTargetAtTime(320 + 1200 * swell, now, 0.2);
    this.set(B.foam, 0.03 * sea * (ph > 0.68 && ph < 0.95 ? 1 : 0.1), side("sea", g.sea), 0.15);

    // Wheels on the lane or the grass; a hull through the water.
    if (P.mode === "bike") {
      this.set(B.roll, 0.035 * clamp(P.speed / 6, 0, 1) * (this.surface === "gravel" ? 1 : 0.5), 0, 0.15);
      B.roll.f[0].frequency.setTargetAtTime(this.surface === "gravel" ? 1800 : 1100, now, 0.2);
    } else if (P.mode === "boat") {
      this.set(B.roll, 0.06 * clamp(P.speed / 2.5, 0, 1), 0, 0.2);
      B.roll.f[0].frequency.setTargetAtTime(420, now, 0.2);
    } else if (P.mode === "carpet") {
      this.set(B.roll, 0.05 * clamp(P.speed / 15, 0, 1), P.lean, 0.3);
      B.roll.f[0].frequency.setTargetAtTime(350 + P.speed * 22, now, 0.3);
    } else this.set(B.roll, 0, 0, 0.1);

    // Rooms: voices in the tea room and the coffee house (a little heard outside too), and the forge's roar; and the
    // crowds at the gatherings.
    const crowd = Math.min(this.gather(P, now, open), 0.06);
    const chat = Math.max(near(dist("tearoom"), 9), near(dist("press"), 9) * 0.8) * open * 0.03 + (R.murmur ?? 0) * inside * 0.13 + crowd;
    for (const v of B.murmur) {
      if (Math.random() < 0.5) {
        v.f[0].frequency.setTargetAtTime(rand(280, 950), now, 0.04);
        v.g.gain.setTargetAtTime(chat * Math.random() * (visit ? 0.15 : 1), now, visit ? 0.4 : 0.05);
        v.p.pan.setTargetAtTime(rand(-0.6, 0.6), now, 0.5);
      }
    }
    this.set(B.forge, (0.03 * near(dist("smithy"), 6) * open + (R.forge ?? 0) * inside * 0.07) * rand(0.7, 1), 0, 0.12);
    // Crickets in the grass after dark.
    this.set(B.crickets, 0.02 * night * open * (1 - near(g.sea, 15)) * (1 - 0.8 * sands * (1 - near(g.W, 10))), 0, 0.8);
    // The music: slower and in the minor after dark, the chimes ringing when the wind gets up, softer indoors; out on
    // the sands it turns to hijaz and an oud takes the strings; and near a gathering, or in some houses, it's theirs.
    const [mood, mw] = this.mood(P, room);
    const level = (1 - 0.4 * inside) * (visit ? (visit.kind === "music" ? 0.85 : 0.38) : 1);
    this.score.plan(now, { night, sands, wind: clamp(exposure * gust * 1.6, 0, 1), level, mood, w: mw });
    if (visit?.kind === "coffee" && !visit.poured && w.t - visit.start >= 1.9) {
      visit.poured = true;
      if (w.t - visit.start < 3.5 && !w.reduced.matches) this.pour(this.here(0.55, -0.15), now + 0.03);
    }

    // Coming in: some doors have a bell.
    if (room !== this.roomWas) {
      if (room && R.bell) this.bell(this.here(1, 0, 0.25, 3), now + 0.05);
      this.roomWas = room;
      this.due.clink = this.due.type = this.due.page = now + rand(0.8, 2);
    }
    // A clock on the wall, tick and tock.
    const s = Math.floor(now);
    if (s !== this.sec) {
      this.sec = s;
      if (R.clock) { this.tock = !this.tock; this.tick(this.here(R.clock * inside, 0.3, 0.2, 2), s + 1, this.tock); }
    }
    if (room) {
      this.every("clink", 1.5, 5, R.clink, t => this.clink(this.here(R.clink, rand(-0.5, 0.5), 0.3, 2), t));
      this.every("type", 3, 8, R.type, t => this.typing(this.here(1, rand(-0.4, 0.4), 0.2, 6), t));
      this.every("page", 6, 14, R.pages, t => this.page(this.here(R.pages, rand(-0.4, 0.4), 0.2, 2), t));
    }

    // Out of doors: whoever's about.
    const day = night < 0.4, dawn = h >= 4.5 && h < 9;
    const somewhere = (lo, hi) => { const a = Math.random() * TAU, r = rand(lo, hi); return [P.x + Math.sin(a) * r, P.z + Math.cos(a) * r]; };
    this.every("bird", dawn ? 1.5 : 3, dawn ? 4 : 9, day && g.sea > 25, t => { const [x, z] = somewhere(8, 28); this.place(x, z, 14, 1, 4, d => this.bird(d, t)); });
    this.every("gull", 4, 11, night < 0.5 && g.sea < 60, t => {
      const sx = clamp(-(Rt.sea - L.sea) / (2 * e), -1, 1), [x, z] = somewhere(5, 20);
      this.place(x + sx * 18, z, 18, 1, 4, d => this.gull(d, t));
    });
    this.every("owl", 12, 28, night > 0.6, t => { const [x, z] = somewhere(20, 40); this.place(x, z, 20, 1, 5, d => this.owl(d, t)); });
    const fog = this.station.lighthouse, smith = this.station.smithy, farm = this.station.estate, bees = this.station.garden;
    this.every("foghorn", 28, 45, fog && dist("lighthouse") < 220, t => this.place(fog.x, fog.z, 50, 0.6, 7, d => this.foghorn(d, t)));
    this.every("anvil", 4, 9, smith && dist("smithy") < 80 && h >= 7 && h < 19, t => this.place(smith.x, smith.z, 10, 1, 6, d => this.anvil(d, t)));
    this.every("cockerel", 14, 32, farm && dawn && dist("estate") < 120, t => this.place(farm.x, farm.z, 25, 1, 4, d => this.cockerel(d, t)));
    this.every("bees", 3, 7, bees && day && h >= 8 && h < 18 && dist("garden") < 26, t => {
      const a = Math.random() * TAU;
      this.place(bees.x + Math.sin(a) * 6, bees.z + Math.cos(a) * 6, 5, 1, 4, d => this.buzz(d, t));
    });
    // The beasts: one now and then, and any that's just been startled.
    let pick1 = null, seen = 0;
    for (const m of w.life?.each() ?? []) {
      if (m.k !== "sheep" && m.k !== "cow" && m.k !== "duck" && m.k !== "camel") continue;
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (d > 35) continue;
      if (m.state === "flee" && !m.shied && now > (this.due.shy ?? 0)) { m.shied = true; this.due.shy = now + 0.7; this.beast(m, now + 0.05); }
      else if (m.state !== "flee") m.shied = false;
      if (Math.random() < 1 / ++seen) pick1 = m;
    }
    this.every("beast", 5, 12, pick1, t => this.beast(pick1, t));

    // A courier's bell as they go by.
    for (const c of w.errands?.couriers ?? []) {
      const d = Math.hypot(c.x - P.x, c.z - P.z);
      if (!c.gone && d < 9 && !this.rung.has(c) && w.errands.along !== c) { this.rung.add(c); this.place(c.x, c.z, 8, 1, 3, v => this.ding(v, now + 0.05)); }
      else if (d > 16) this.rung.delete(c);
    }
  }
  place(x, z, ref, g, life, play) { const d = this.from(x, z, ref, g, life); if (d) play(d); }
  // Every gathering about: the ones kept in the land and the ones that go round it.
  *scenes() {
    const L = this.w.life;
    if (!L) return;
    for (const c of L.chunks?.values() ?? []) yield* c.scenes;
    yield* L.roam ?? [];
  }
  // Whose music the visitor is in, and how far in: indoors, the house's own; out of doors, whichever gathering or
  // house is nearest in, a picnic only a little.
  mood(P, room) {
    if (room && HOUSE_MOOD[room]) return [HOUSE_MOOD[room], 1];
    let mood = "glen", w = 0;
    const take = (m, k) => { if (m && k > w) { mood = m; w = k; } };
    for (const f of FETES) take(FETE_MOOD[f.k], 1 - sstep(f.r + 4, f.r + 40, Math.hypot(f.x - P.x, f.z - P.z)));
    for (const s of this.places) take(HOUSE_MOOD[s.id], 0.85 * (1 - sstep(12, 50, Math.hypot(s.x - P.x, s.z - P.z))));
    for (const sc of this.scenes()) if (sc.g.kind === "picnic") take("lawn", 0.55 * (1 - sstep(5, 24, Math.hypot(sc.g.x - P.x, sc.g.z - P.z))));
    return [mood, w];
  }
  // What the visitor last heard of something, so each strike, throw or call sounds once.
  mem(o) { let m = this.heard.get(o); if (!m) this.heard.set(o, (m = {})); return m; }
  // The gatherings nearby: their beds and their moments. Gives how loud their crowds are, for the murmur.
  gather(P, now, open) {
    const B = this.beds, t = now + 0.03, pan = x => clamp((x - P.x) / 14, -0.85, 0.85), far = (o, r) => Math.hypot(o.x - P.x, o.z - P.z) > r;
    // Once a value changes (not the first time it's seen): what was heard of it is updated, and true if it's new.
    const moved = (m, k, v) => { const was = m[k]; m[k] = v; return was !== undefined && v !== undefined && was !== v; };
    let crowd = 0, sizzle = 0, sx = 0, fount = 0, fx = 0, purr = 0, px = 0, picnic = null, pd = Infinity;
    for (const sc of this.scenes()) {
      const g = sc.g, d = Math.hypot(g.x - P.x, g.z - P.z), m = this.mem(sc);
      if (d > (g.r ?? 6) + 45) continue;
      if (g.kind === "souk") {
        crowd += near(Math.max(d - 6, 0), 10) * 0.05;
        if (g.grill) {
          const gd = Math.hypot(g.grill.x - P.x, g.grill.z - P.z), k = near(gd, 3);
          if (k > sizzle) { sizzle = k; sx = g.grill.x; }
          if (gd < 12 && Math.random() < 0.35) this.place(g.grill.x, g.grill.z, 3, 0.8, 1, v => this.pop(v, t + rand(0, 0.08)));
        }
        if (g.fountain) { const k = near(Math.hypot(g.fountain.x - P.x, g.fountain.z - P.z), 3.5); if (k > fount) { fount = k; fx = g.fountain.x; } }
        for (const a of sc.agents) {
          if (far(a, 14)) continue;
          const am = this.mem(a);
          if (a.act === "hookah" && a.drag > 0.5) { const o = a.port ?? a; this.place(o.x, o.z, 2.5, 1, 1, v => this.bubble(v, t)); }
          if (a.act === "pour") {
            const up = a.tip > 0.5;
            if (up && am.tip === false) this.place(a.x, a.z, 3, 1, 3, v => this.pour(v, t));
            am.tip = up;
          }
        }
        if (sc.dice && moved(m, "throw", sc.dice.c >= 0.1)) {
          const b = g.board ?? g;
          if (sc.dice.c >= 0.1) this.place(b.x, b.z, 3, 1, 2, v => this.rattle(v, t));
        }
      } else if (g.kind === "tennis") {
        crowd += near(Math.max(d - 8, 0), 10) * 0.015;
        const [bx, , bz] = sc.bw ?? [g.x, 0, g.z];
        if (moved(m, "knock", sc.knock)) this.place(bx, bz, 8, 1, 1, v => (sc.knock % 2 ? this.thud(v, t) : this.pock(v, t)));
        if (moved(m, "over", sc.over ?? -1)) {
          const early = sc.watchers.filter(a => a.act === "watch" && !sc.waits(a)).length;
          if (early) this.place(g.x, g.z, 14, 1, 5, v => this.applause(v, t + 0.35, early, 2));
        }
        if (moved(m, "late", sc.tau >= 2.4) && sc.tau >= 2.4) {
          const guest = sc.joinAt != null && sc.Pn >= sc.joinAt;
          const late = sc.watchers.filter(a => sc.waits(a)).length + (guest ? 1 : 0);
          this.place(g.x, g.z, 14, 1, 5, v => this.applause(v, t, late, 1.9, true));
        }
      } else if (g.kind === "circuit") {
        crowd += near(Math.max(d - 22, 0), 12) * 0.035;
        if (moved(m, "clap", sc.clapT)) this.place(g.x, g.z, 30, 1, 6, v => this.applause(v, t, 9, 3.2));
        if (moved(m, "call", sc.call?.key)) this.place(g.x, g.z, 40, 0.9, 4, v => this.tannoy(v, t));
        for (const c of sc.cars ?? []) {
          if (c.a?.sharing) continue;
          const cd = Math.hypot(c.x - P.x, c.z - P.z), go = clamp(c.v / 3, 0, 1), k = near(cd, 6) * go;
          if (k > purr) { purr = k; px = c.x; }
          if (cd > 20 || c.v < 0.15) continue;
          if (now < (this.carDue.get(c) ?? 0)) continue;
          const [lo, hi, play] = {
            piano: [0.35, 0.7, v => this.keys(v, t)], bath: [1.4, 3, v => (Math.random() < 0.3 ? this.squeak(v, t) : this.slosh(v, t))],
            snail: [0.9, 1.6, v => this.squelch(v, t)], paper: [1, 2, v => this.rustle(v, t)], cloud: [2, 4, v => this.whoosh(v, t)],
            sofa: [1.5, 3, v => this.boing(v, t)], teacup: [1, 2.5, v => this.clink(v, t)],
          }[c.kind] ?? [9, 9, null];
          this.carDue.set(c, now + rand(lo, hi));
          if (play) this.place(c.x, c.z, 6, 1, 2, play);
        }
      } else if (g.kind === "peloton") {
        const ms = sc.ms ?? [];
        let near1 = null, nd = Infinity;
        for (const b of ms) { const bd = Math.hypot(b.x - P.x, b.z - P.z); if (bd < nd) { nd = bd; near1 = b; } }
        if (near1 && nd < 28) {
          if (near1.v > 0.6) this.every("freewheel", 1.4, 3, true, at => this.place(near1.x, near1.z, 6, 1, 2, v => this.freewheel(v, at)));
          this.every("riderbell", 6, 14, sc.phase === "ride", at => { const b = pick(ms); this.place(b.x, b.z, 8, 0.7, 2, v => this.ding(v, at)); });
          const horn = ms.find(b => b.kind === "horn");
          if (horn && now >= (m.tune ?? 0)) {
            let len = 0;
            this.place(horn.x, horn.z, 7, 1, 8, v => { len = this.gramophone(v, t); });
            m.tune = now + len + rand(1.5, 4);
          }
        }
        if (moved(m, "ding", sc.ding?.key) && sc.ding) { const a = sc.ding.a ?? sc.g; this.place(a.x, a.z, 8, 1, 2, v => this.ding(v, t)); }
      } else if (g.kind === "picnic") {
        crowd += near(d, 6) * 0.02;
        if (d < pd) { pd = d; picnic = g; }
      }
    }
    this.every("picnic", 3, 8, picnic && pd < 10, at => this.place(picnic.x, picnic.z, 4, 1, 2, v => this.clink(v, at)));
    // The Halfway Hut: cups on saucers, and now and then the kettle.
    const hut = FETES.find(f => f.k === "halfway"), hd = hut ? Math.hypot(hut.x - P.x, hut.z - P.z) : Infinity;
    this.every("hutcup", 3, 7, hd < 15, at => this.place(hut.x, hut.z, 5, 1, 2, v => this.clink(v, at)));
    this.every("kettle", 40, 80, hd < 18, at => this.place(hut.x, hut.z, 6, 1, 4, v => this.kettle(v, at)));
    // The grill crackles, the fountain trickles, the nearest car hums.
    this.set(B.sizzle, 0.05 * sizzle * open * rand(0.4, 1), pan(sx), 0.05);
    this.set(B.fount, 0.09 * fount * open, pan(fx), 0.3);
    B.fount.f[1].frequency.setTargetAtTime(rand(1800, 3200), now, 0.05);
    this.set(B.purr, (this.w.moments.visit ? 0.015 : 0.07) * purr * open, pan(px), 0.2);
    B.purr.f[0].frequency.setTargetAtTime(120 + 90 * purr, now, 0.3);
    return crowd * open;
  }
  beast(m, t) {
    this.place(m.x, m.z, 10, 1, 3, d => (m.k === "cow" ? this.moo(d, t) : m.k === "duck" ? this.quack(d, t) : m.k === "camel" ? this.grumble(d, t, !!m.lamb) : this.baa(d, t, !!m.lamb)));
  }
  // Now and then: once due, it plays if it may, and is due again a while later either way.
  every(kind, lo, hi, ok, play) {
    const now = this.ctx.currentTime;
    if (this.due[kind] == null) this.due[kind] = now + rand(lo * 0.3, hi * 0.6);
    if (now < this.due[kind]) return;
    this.due[kind] = now + rand(lo, hi);
    if (ok) play(now + rand(0.02, 0.2));
  }
  // The story's own sounds: the say-so, a send-back, and a courier at a letterbox.
  cue(kind, ch) {
    if (!this.live()) return;
    const t = this.ctx.currentTime + 0.03;
    if (kind === "sayso") this.chime(this.here(1, 0, 0.35, 4), t, [784, 1175]);
    else if (kind === "postcard") this.letterbox(this.here(), t);
    else if (kind === "wonder") this.chime(this.here(), t, [523, 659, 784, 1175], 0.11);
    else if (kind === "back") this.chime(this.here(0.8, 0, 0.35, 4), t, [659, 494], 0.13);
    else if (kind === "waiting") this.place(STUDY.x, STUDY.z, 14, 1, 2, d => this.letterbox(d, t));
    else if (kind === "delivered" && ch?.courier) this.place(ch.courier.x, ch.courier.z, 12, 1, 2, d => this.letterbox(d, t));
    else if (kind === "mark" && ch?.courier) this.place(ch.courier.x, ch.courier.z, 10, 1, 2, d => (ch.does === "lamps" ? this.match(d, t) : this.paper(d, t)));
  }
  // A letter laid on a shelf, and a lantern's wick caught.
  paper(d, t) { this.hiss(d, t, { dur: 0.12, g: 0.16, filters: [["bandpass", 2600, 0.8]] }); }
  match(d, t) {
    this.hiss(d, t, { dur: 0.16, g: 0.22, filters: [["highpass", 1900, 0.7]] });
    this.hiss(d, t + 0.14, { dur: 0.5, g: 0.1, kind: "brown", filters: [["lowpass", 600, 0.7]] });
  }
  state() {
    const beds = this.ctx && Object.fromEntries(Object.entries(this.beds).map(([k, b]) => [k, Array.isArray(b) ? b.map(v => +v.g.gain.value.toFixed(3)) : +b.g.gain.value.toFixed(3)]));
    return { on: this.on, armed: !!this.armed, ctx: this.ctx?.state ?? null, level: this.k, surface: this.surface, room: this.roomWas, beds, music: this.score && { played: this.score.played, level: +this.score.bus.gain.value.toFixed(3), mood: this.score.mood, w: +this.score.w.toFixed(2), voice: this.score.voice, from: this.score.from } };
  }
  close() {
    this.playback(false);
    if (!this.ctx) return;
    this.ctx.onstatechange = null;
    if (this.ctx.state !== "closed") this.ctx.close().catch(error => console.warn("AIternia could not close sound:", error));
    this.ctx = null;
  }
  dispose() {
    clearTimeout(this.sleep);
    for (const off of this.offs) off();
    this.offs = [];
    this.close();
  }
}
