// The haven's music: a slow score made up as it goes, in the manner of a temple garden at rest. A shakuhachi breathes a
// few notes and lets them go; a koto is plucked now and then; a low drone holds the ground; wind chimes ring when the
// air moves; and, once in a long while, a temple bell sounds from somewhere far off. Nothing is recorded, so no two
// visits hear the same piece, and there is always more silence than sound.
//
// By day it keeps to the bright yo scale; from dusk it turns to miyako-bushi, the in scale, and slows. Everything is
// in D, over the same drone, so whatever plays together agrees. Out on the sands it turns to a hijaz pentatonic, with
// its wide step from the second up to the third, and the strings drop an octave and go dry, more oud than koto.
// It runs on any AudioContext, live or offline.

const YO = [0, 2, 5, 7, 9];
const IN = [0, 1, 5, 7, 8];
const HIJAZ = [0, 1, 4, 7, 8];
const D3 = 146.83;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
// A degree of the scale, counted up from the root in steps of the scale (five to the octave).
const hz = (scale, deg, root) => root * 2 ** ((scale[((deg % 5) + 5) % 5] + 12 * Math.floor(deg / 5)) / 12);
// Where a phrase likes to come to rest: the root and the fifth, in either octave.
const HOME = [0, 3, 5, 8, 10];

// A hall for the music to sound in: longer and softer than the glen's own reverb, a little different in each ear.
function hall(ctx, secs) {
  const n = (ctx.sampleRate * secs) | 0, buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.4 * (i / n));
      d[i] = lp * (1 - i / n) ** 2.4 * 0.5;
    }
  }
  return buf;
}
function breath(ctx, secs = 3) {
  const n = (ctx.sampleRate * secs) | 0, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export class Score {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 0;
    const room = ctx.createConvolver(), wet = ctx.createGain(), dry = ctx.createGain();
    room.buffer = hall(ctx, 6.5); wet.gain.value = 0.8; dry.gain.value = 0.55;
    this.bus.connect(dry).connect(dest);
    this.bus.connect(room).connect(wet).connect(dest);
    this.air = breath(ctx);
    this.drone = this.ground();
    this.next = NaN; this.chimeAt = NaN; this.bellAt = NaN; this.deg = 6; this.played = 0;
  }
  // The ground under everything: D and A an octave and more down, slowly breathing, one voice a hair apart from the other.
  ground() {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(), oscs = [];
    lp.type = "lowpass"; lp.frequency.value = 340; lp.Q.value = 0.4; g.gain.value = 0;
    for (const [f, l, type] of [[D3 / 2, 1, "sine"], [D3 / 2 * 1.0025, 0.7, "sine"], [D3 * 0.75, 0.45, "sine"], [D3, 0.18, "triangle"]]) {
      const o = c.createOscillator(), v = c.createGain();
      o.type = type; o.frequency.value = f; v.gain.value = l;
      o.connect(v).connect(lp);
      o.start();
      oscs.push(o);
    }
    lp.connect(g).connect(this.bus);
    return { g, oscs };
  }
  // Called every tenth of a second or so with the audio clock: keeps the drone breathing and plays whatever is due.
  // night (0-1) turns the scale and slows it; wind (0-1) rings the chimes; level sets the whole score's volume.
  plan(now, { night = 0, sands = 0, wind = 0.4, level = 1 } = {}) {
    if (Number.isNaN(this.next)) { this.next = now + rand(2.5, 4); this.chimeAt = now + rand(4, 9); this.bellAt = now + rand(40, 80); }
    this.bus.gain.setTargetAtTime(level, now, 1.6);
    this.drone.g.gain.setTargetAtTime(0.009 * (0.72 + 0.28 * Math.sin(now * 0.05) * Math.sin(now * 0.021 + 1)), now, 2);
    this.oud = sands > 0.5;
    const scale = this.oud ? HIJAZ : night > 0.5 ? IN : YO, slow = 1 + 0.7 * night;
    if (now >= this.next) {
      const t = now + 0.08, r = Math.random();
      let len;
      if (r < 0.5) len = this.phrase(t, scale);
      else if (r < 0.84) len = this.koto(t, scale);
      else { len = this.phrase(t, scale); this.koto(t + len * rand(0.35, 0.6), scale, true); }
      this.next = t + len + rand(5, 11) * slow;
      this.played++;
    }
    if (now >= this.chimeAt) {
      if (Math.random() < 0.25 + 0.75 * wind) this.furin(now + rand(0.1, 1.5));
      this.chimeAt = now + rand(6, 16) / (0.5 + wind);
    }
    if (now >= this.bellAt) {
      this.kane(now + 0.5, rand(-0.6, 0.6));
      this.bellAt = now + rand(100, 200);
    }
  }

  // ---- the shakuhachi ----
  // A few notes, mostly stepping to a neighbour in the scale, the last held long on somewhere to rest.
  phrase(t, scale) {
    const n = 3 + ((Math.random() * 4) | 0);
    let at = t, deg = clamp(this.deg + pick([-2, -1, 0, 1, 2]), 1, 9);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (last) deg = HOME.reduce((b, h) => (Math.abs(h - deg) < Math.abs(b - deg) ? h : b), HOME[0]);
      const dur = last ? rand(2.8, 4.6) : pick([0.7, 1, 1, 1.3, 1.8]);
      this.flute(at, hz(scale, deg, D3 * 2), dur, i === 0 || Math.random() < 0.3);
      at += dur + rand(0.05, 0.3);
      deg = clamp(deg + pick([-2, -1, -1, 1, 1, 2]), 1, 10);
    }
    this.deg = clamp(deg, 2, 8);
    return at - t;
  }
  // One breathed note: a pure tone with a reedy octave, sliding up into pitch (more so when bent), the breath through
  // the bore under it, a puff of air to start, and a vibrato that only arrives as the note is held.
  flute(t, f, dur, bend) {
    const c = this.ctx, end = t + dur + 0.6, g = rand(0.03, 0.043), a = bend ? 0.32 : 0.13;
    const e = c.createGain(), lp = c.createBiquadFilter(), pan = c.createStereoPanner(), lfo = c.createOscillator();
    lp.type = "lowpass"; lp.frequency.value = 1400 + f * 1.5; lp.Q.value = 0.5; pan.pan.value = rand(-0.18, 0.18);
    lfo.frequency.value = rand(4.6, 5.6);
    const from = bend ? f * pick([0.94, 0.955]) : f * 0.99;
    for (const [type, k, l] of [["sine", 1, 1], ["triangle", 2, 0.16]]) {
      const o = c.createOscillator(), v = c.createGain(), vib = c.createGain();
      o.type = type; v.gain.value = l;
      o.frequency.setValueAtTime(from * k, t);
      o.frequency.exponentialRampToValueAtTime(f * k, t + (bend ? 0.5 : 0.12));
      vib.gain.setValueAtTime(0, t); vib.gain.setValueAtTime(0, t + dur * 0.4); vib.gain.linearRampToValueAtTime(f * k * 0.012, t + dur);
      lfo.connect(vib).connect(o.frequency);
      o.connect(v).connect(e);
      o.start(t); o.stop(end);
    }
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(g, t + a);
    e.gain.linearRampToValueAtTime(g * 0.78, t + Math.min(dur * 0.5, a + 0.5));
    e.gain.linearRampToValueAtTime(g * 0.9, t + dur);
    e.gain.exponentialRampToValueAtTime(0.0001, end);
    e.connect(lp).connect(pan).connect(this.bus);
    lfo.start(t); lfo.stop(end);
    // The breath: noise through a band at the note, following the tone, and a puff at the start (a hard one when bent).
    this.air1(t, end, f * 1.4, 1.1, [[0, 0], [a, g * 0.5], [dur, g * 0.35], [dur + 0.5, 0]], pan);
    this.air1(t, t + 0.4, 2200, 0.7, [[0, 0], [0.03, g * (bend ? 0.9 : 0.4)], [0.3, 0]], pan);
  }
  air1(t, end, f, Q, shape, dest) {
    const c = this.ctx, s = c.createBufferSource(), bp = c.createBiquadFilter(), e = c.createGain();
    s.buffer = this.air; s.loop = true; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = Q;
    e.gain.setValueAtTime(0, t);
    for (const [dt, v] of shape.slice(1)) e.gain.linearRampToValueAtTime(v, t + dt);
    s.connect(bp).connect(e).connect(dest);
    s.start(t, Math.random() * this.air.duration); s.stop(end);
  }

  // ---- the koto ----
  // A rolled chord of three strings, or a line falling and slowing; a chord under a held flute note is softer.
  koto(t, scale, under = false) {
    if (under || Math.random() < 0.45) {
      const d = pick([0, 2, 3, 5]);
      [d, d + 2, d + pick([4, 5])].forEach((k, i) => this.pluck(t + i * rand(0.08, 0.14), hz(scale, k, D3), under ? 0.55 : 0.9));
      return 2.6;
    }
    let at = t, d = 7 + ((Math.random() * 3) | 0);
    for (let i = 0, n = 4 + ((Math.random() * 3) | 0); i < n; i++) {
      this.pluck(at, hz(scale, d, D3), 1 - i * 0.06);
      at += 0.36 + i * 0.09 + rand(0, 0.12);
      d -= pick([1, 1, 2]);
    }
    return at - t + 1.8;
  }
  // A plucked silk string: a few partials dying away at their own rates, a filter closing over them, and the pick.
  pluck(t, f, k = 1) {
    const oud = this.oud, c = this.ctx, g = (oud ? 0.085 : 0.07) * k, lp = c.createBiquadFilter(), pan = c.createStereoPanner();
    if (oud) f /= 2;
    lp.type = "lowpass"; lp.Q.value = oud ? 1.4 : 0.6;
    lp.frequency.setValueAtTime(oud ? 2600 : 5200, t); lp.frequency.exponentialRampToValueAtTime(oud ? 420 : 800, t + (oud ? 0.7 : 1.4));
    pan.pan.value = rand(-0.4, 0.4);
    lp.connect(pan).connect(this.bus);
    for (const [r, l, d] of oud ? [[1, 1, 1.5], [2, 0.6, 0.9], [3, 0.34, 0.5], [4, 0.16, 0.3]] : [[1, 1, 2.8], [2, 0.5, 1.6], [3, 0.26, 1], [4.08, 0.12, 0.55], [5.3, 0.06, 0.32]]) {
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * l, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(lp);
      o.start(t); o.stop(t + d + 0.05);
    }
    this.air1(t, t + 0.05, 2800, 1.2, [[0, 0], [0.002, g * 0.5], [0.03, 0]], pan);
  }

  // ---- far off ----
  // Wind chimes on a porch: a few glassy strikes on the high notes of the scale, wide in the stereo field.
  furin(t) {
    const c = this.ctx, pan = c.createStereoPanner(), g = c.createGain();
    pan.pan.value = rand(-0.8, 0.8); g.gain.value = 1;
    g.connect(pan).connect(this.bus);
    let at = t;
    for (let i = 0, n = 1 + ((Math.random() * 3) | 0); i < n; i++) {
      const f = pick([2349.3, 2637, 3136, 3520, 3951]);
      for (const [r, l, d] of [[1, 1, 2.6], [1.003, 0.6, 2.6], [2.32, 0.3, 1.5], [4.25, 0.12, 0.8]]) {
        const o = c.createOscillator(), e = c.createGain();
        o.frequency.value = f * r;
        e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(0.016 * l, at + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, at + d);
        o.connect(e).connect(g);
        o.start(at); o.stop(at + d + 0.05);
      }
      at += rand(0.25, 0.9);
    }
  }
  // A temple bell somewhere over the hills: struck once with a soft beam, its hum and the beat of two near partials
  // lasting long after.
  kane(t, side) {
    const c = this.ctx, pan = c.createStereoPanner(), lp = c.createBiquadFilter();
    pan.pan.value = side; lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 0.4;
    lp.connect(pan).connect(this.bus);
    for (const [r, l, d] of [[0.5, 0.6, 14], [1, 1, 11], [1.004, 0.75, 11], [2.01, 0.32, 7], [2.74, 0.2, 5], [3.92, 0.08, 3]]) {
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.value = D3 * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.04 * l, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(lp);
      o.start(t); o.stop(t + d + 0.05);
    }
    const o = c.createOscillator(), e = c.createGain();
    o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.4);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.03, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(e).connect(lp);
    o.start(t); o.stop(t + 0.5);
  }
  stop() { for (const o of this.drone.oscs) o.stop(); }
}
