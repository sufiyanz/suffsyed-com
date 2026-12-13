// The haven's music: a slow score made up as it goes, in the manner of a temple garden at rest. A shakuhachi breathes a
// few notes and lets them go; a koto is plucked now and then; a low drone holds the ground; wind chimes ring when the
// air moves; and, once in a long while, a temple bell sounds from somewhere far off. Nothing is recorded, so no two
// visits hear the same piece, and there is always more silence than sound.
//
// By day it keeps to the bright yo scale; from dusk it turns to miyako-bushi, the in scale, and slows. Everything is
// in D, over the same drone, so whatever plays together agrees. Out on the sands it turns to a hijaz pentatonic, with
// its wide step from the second up to the third, and the strings drop an octave and go dry, more oud than koto.
//
// And every gathering keeps a music of its own, which comes in as the visitor nears it and goes again as they leave
// (each phrase is the place's more often the closer they are): the souk a ney, an oud, a qanun's tremolo and a darbuka
// keeping a slow maqsum; the tennis lawn a harp lilting in three and a low whistle with its cuts, in a Highland major;
// the circuit a music box that winds down as it goes, over a soft frame drum; the shore a glass harmonica; the curio
// shop its music boxes; and the smithy a taiko's slow heartbeat under the glen's own. It runs on any AudioContext, live
// or offline.

const YO = [0, 2, 5, 7, 9];
const IN = [0, 1, 5, 7, 8];
const HIJAZ = [0, 1, 4, 7, 8];
// D major pentatonic: the open scale of a Highland air, for the lawns and the track.
const MAJOR = [0, 2, 4, 7, 9];
const D3 = 146.83;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
// A degree of the scale, counted up from the root in steps of the scale (five to the octave).
const hz = (scale, deg, root) => root * 2 ** ((scale[((deg % 5) + 5) % 5] + 12 * Math.floor(deg / 5)) / 12);
// Where a phrase likes to come to rest: the root and the fifth, in either octave.
const HOME = [0, 3, 5, 8, 10];
// The breathed voices: how much breath there is under the tone, how wide the vibrato grows, where a bent note slides
// up from, how much of the octave sounds, how slowly it speaks, and whether its ornament is a cut (a flick to the note
// above) rather than a slide. The shakuhachi; the ney, all breath; and a low whistle in D.
const SHAKU = { breath: 1, vib: 0.012, bend: [0.94, 0.955], harm: 0.16, a: 0.13, notes: [3, 4], durs: [0.7, 1, 1, 1.3, 1.8], hold: [2.8, 4.6] };
const NEY = { breath: 2.2, vib: 0.018, bend: [0.965, 0.975], harm: 0.09, a: 0.3, notes: [3, 5], durs: [0.6, 0.9, 1.2, 1.6], hold: [2.4, 3.8], g: 0.85 };
const WHISTLE = { breath: 0.4, vib: 0.009, bend: [0.99, 0.99], harm: 0.07, a: 0.05, cut: true, notes: [5, 4], durs: [0.32, 0.45, 0.45, 0.62, 0.9], hold: [1.6, 2.6], g: 0.8 };
// Each place's music: the scale it keeps (otherwise the hour's), what it plays and how often ([weight, lead, and what
// plays under it]), the silence between phrases, the strings it plucks, and the drum that keeps time under it.
const MOODS = {
  glen: { play: [[50, "shaku"], [34, "koto"], [16, "shaku", "koto"]], gap: [5, 11] },
  sands: { scale: HIJAZ, strings: "oud", play: [[44, "shaku"], [36, "koto"], [20, "ney", "koto"]], gap: [5, 11] },
  souk: { scale: HIJAZ, strings: "oud", play: [[30, "ney"], [26, "koto"], [24, "qanun"], [20, "ney", "koto"]], gap: [2.5, 6], pulse: "maqsum" },
  lawn: { scale: MAJOR, play: [[42, "harp"], [34, "whistle"], [24, "whistle", "harp"]], gap: [3, 7] },
  circuit: { scale: MAJOR, play: [[46, "box"], [28, "harp"], [26, "whistle", "harp"]], gap: [3, 7], pulse: "frame" },
  shore: { play: [[60, "glass"], [40, "koto"]], gap: [6, 12] },
  forge: { play: [[50, "shaku"], [50, "koto"]], gap: [5, 11], pulse: "taiko" },
  curio: { play: [[60, "box"], [40, "koto"]], gap: [5, 10] },
};
// The drums, one step at a time: the darbuka's maqsum (doum, tek, and the soft ka between), a bodhran lilting in six,
// and the taiko's double beat. `dt` is a step, `swing` how much longer the first of each pair is.
const PULSES = {
  maqsum: { dt: 0.34, swing: 0.06, g: 1, steps: ["D", "T", "k", "T", "D", "k", "T", "k"] },
  frame: { dt: 0.3, swing: 0.1, g: 0.8, steps: ["B", "", "b", "B", "b", ""] },
  taiko: { dt: 0.42, swing: 0, g: 0.9, steps: ["O", "", "", "o", "O", "", "", ""] },
};
// What a string sounds like: its level, octave, how its filter closes, and its partials [ratio, level, decay].
const STRINGS = {
  koto: { g: 0.07, oct: 1, Q: 0.6, f0: 5200, f1: 800, close: 1.4, parts: [[1, 1, 2.8], [2, 0.5, 1.6], [3, 0.26, 1], [4.08, 0.12, 0.55], [5.3, 0.06, 0.32]] },
  oud: { g: 0.085, oct: 0.5, Q: 1.4, f0: 2600, f1: 420, close: 0.7, parts: [[1, 1, 1.5], [2, 0.6, 0.9], [3, 0.34, 0.5], [4, 0.16, 0.3]] },
  harp: { g: 0.062, oct: 1, Q: 0.5, f0: 4200, f1: 1300, close: 2.4, parts: [[1, 1, 3.4], [2, 0.3, 2], [3, 0.1, 1.1], [4, 0.04, 0.6]] },
  qanun: { g: 0.045, oct: 2, Q: 0.9, f0: 6800, f1: 1600, close: 0.6, parts: [[1, 1, 1], [2, 0.55, 0.55], [3, 0.3, 0.34], [4.02, 0.14, 0.2]] },
};
const choose = list => {
  let r = Math.random() * list.reduce((n, e) => n + e[0], 0);
  for (const e of list) if ((r -= e[0]) < 0) return e;
  return list[0];
};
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
    // The drums play mostly dry, with only a little of the hall, so they stay close and don't smear.
    this.kit = ctx.createGain(); this.kit.gain.value = 0;
    const send = ctx.createGain(); send.gain.value = 0.35;
    this.kit.connect(dest); this.kit.connect(send).connect(room);
    this.air = breath(ctx);
    this.drone = this.ground();
    this.next = NaN; this.chimeAt = NaN; this.bellAt = NaN; this.deg = 6; this.played = 0;
    this.mood = "glen"; this.w = 0; this.voice = null; this.beat = NaN; this.step = 0;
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
  // night (0-1) turns the scale and slows it; wind (0-1) rings the chimes; level sets the whole score's volume; mood is
  // the place the visitor is nearest that keeps a music of its own, and w (0-1) how far into it they are.
  plan(now, { night = 0, sands = 0, wind = 0.4, level = 1, mood = "glen", w = 0 } = {}) {
    if (Number.isNaN(this.next)) { this.next = now + rand(2.5, 4); this.chimeAt = now + rand(4, 9); this.bellAt = now + rand(40, 80); }
    this.bus.gain.setTargetAtTime(level, now, 1.6);
    this.kit.gain.setTargetAtTime(level, now, 1.6);
    this.drone.g.gain.setTargetAtTime(0.009 * (0.72 + 0.28 * Math.sin(now * 0.05) * Math.sin(now * 0.021 + 1)), now, 2);
    const home = sands > 0.5 ? "sands" : "glen", M = MOODS[mood] ?? MOODS[home], slow = 1 + 0.7 * night;
    this.mood = MOODS[mood] ? mood : home; this.w = MOODS[mood] ? w : 0;
    if (now >= this.next) {
      // Nearer the place, more of its phrases are its own; the rest are the glen's, or the sands'.
      const id = Math.random() < this.w ? this.mood : home, H = MOODS[id], scale = H.scale ?? (night > 0.5 ? IN : YO);
      const [, lead, under] = choose(H.play), t = now + 0.08, len = this.play(t, lead, scale, H, false);
      if (under) this.play(t + len * rand(0.3, 0.55), under, scale, H, true);
      this.next = t + len + rand(...H.gap) * slow;
      this.voice = under ? `${lead}+${under}` : lead; this.from = id;
      this.played++;
    }
    this.pulse(now, M.pulse, this.w);
    if (now >= this.chimeAt) {
      if (Math.random() < (0.25 + 0.75 * wind) * (1 - 0.6 * this.w)) this.furin(now + rand(0.1, 1.5));
      this.chimeAt = now + rand(6, 16) / (0.5 + wind);
    }
    if (now >= this.bellAt) {
      if (this.w < 0.5) this.kane(now + 0.5, rand(-0.6, 0.6));
      this.bellAt = now + rand(100, 200);
    }
  }
  // One phrase in a given voice; gives how long it lasts. `under` plays softer, beneath another.
  play(t, voice, scale, H, under) {
    switch (voice) {
      case "shaku": return this.phrase(t, scale, SHAKU);
      case "ney": return this.phrase(t, scale, NEY);
      case "whistle": return this.phrase(t, scale, WHISTLE);
      case "harp": return this.harp(t, scale, under);
      case "box": return this.box(t, scale, under);
      case "glass": return this.glass(t, scale);
      case "qanun": return this.qanun(t, scale);
      default: return this.koto(t, scale, under, H.strings ?? "koto");
    }
  }
  // A drum keeping slow time under a gathering, scheduled a little ahead, louder the further in the visitor is.
  pulse(now, kind, w) {
    const P = PULSES[kind];
    if (!P || w < 0.04) { this.beat = NaN; return; }
    if (!(this.beat > now - 0.05) || this.beat > now + 1) { this.beat = now + 0.12; this.step = 0; }
    while (this.beat < now + 0.32) {
      const i = this.step % P.steps.length, s = P.steps[i];
      if (s) this.drum(this.beat + rand(-0.006, 0.006), s, w * w * P.g * rand(0.85, 1));
      this.beat += P.dt * (1 + (i % 2 ? -P.swing : P.swing));
      this.step++;
    }
  }

  // ---- the breathed voices ----
  // A few notes, mostly stepping to a neighbour in the scale, the last held long on somewhere to rest. V is the voice:
  // the shakuhachi's are few and long; the whistle's quick, and lilting, with a cut on some of them.
  phrase(t, scale, V = SHAKU) {
    const n = V.notes[0] + ((Math.random() * V.notes[1]) | 0);
    let at = t, deg = clamp(this.deg + pick([-2, -1, 0, 1, 2]), 1, 9);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (last) deg = HOME.reduce((b, h) => (Math.abs(h - deg) < Math.abs(b - deg) ? h : b), HOME[0]);
      const dur = last ? rand(...V.hold) : pick(V.durs), orn = i === 0 || Math.random() < (V.cut ? 0.4 : 0.3);
      this.flute(at, hz(scale, deg, D3 * 2), dur, orn, V, hz(scale, deg + 1, D3 * 2));
      at += dur + (V.cut ? rand(0.02, 0.08) : rand(0.05, 0.3));
      deg = clamp(deg + pick([-2, -1, -1, 1, 1, 2]), 1, 10);
    }
    this.deg = clamp(deg, 2, 8);
    return at - t;
  }
  // One breathed note: a pure tone with a reedy octave, sliding up into pitch (more so when bent) or flicked in from
  // the note above (a cut), the breath through the bore under it, a puff of air to start, and a vibrato that only
  // arrives as the note is held.
  flute(t, f, dur, bend, V = SHAKU, above = f) {
    const c = this.ctx, end = t + dur + 0.6, g = rand(0.03, 0.043) * (V.g ?? 1), a = bend && !V.cut ? V.a + 0.19 : V.a;
    const e = c.createGain(), lp = c.createBiquadFilter(), pan = c.createStereoPanner(), lfo = c.createOscillator();
    lp.type = "lowpass"; lp.frequency.value = 1400 + f * 1.5; lp.Q.value = 0.5; pan.pan.value = rand(-0.18, 0.18);
    lfo.frequency.value = rand(4.6, 5.6);
    const from = bend && !V.cut ? f * pick(V.bend) : f * 0.99;
    for (const [type, k, l] of [["sine", 1, 1], ["triangle", 2, V.harm]]) {
      const o = c.createOscillator(), v = c.createGain(), vib = c.createGain();
      o.type = type; v.gain.value = l;
      if (bend && V.cut) { o.frequency.setValueAtTime(above * k, t); o.frequency.setValueAtTime(f * k, t + 0.055); }
      else {
        o.frequency.setValueAtTime(from * k, t);
        o.frequency.exponentialRampToValueAtTime(f * k, t + (bend ? 0.5 : 0.12));
      }
      vib.gain.setValueAtTime(0, t); vib.gain.setValueAtTime(0, t + dur * 0.4); vib.gain.linearRampToValueAtTime(f * k * V.vib, t + dur);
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
    const b = V.breath;
    this.air1(t, end, f * 1.4, 1.1, [[0, 0], [a, g * 0.5 * b], [dur, g * 0.35 * b], [dur + 0.5, 0]], pan);
    this.air1(t, t + 0.4, 2200, 0.7, [[0, 0], [0.03, g * (bend ? 0.9 : 0.4) * Math.min(b, 1.3)], [0.3, 0]], pan);
  }
  air1(t, end, f, Q, shape, dest) {
    const c = this.ctx, s = c.createBufferSource(), bp = c.createBiquadFilter(), e = c.createGain();
    s.buffer = this.air; s.loop = true; bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = Q;
    e.gain.setValueAtTime(0, t);
    for (const [dt, v] of shape.slice(1)) e.gain.linearRampToValueAtTime(v, t + dt);
    s.connect(bp).connect(e).connect(dest);
    s.start(t, Math.random() * this.air.duration); s.stop(end);
  }

  // ---- the strings ----
  // A rolled chord of three strings, or a line falling and slowing; a chord under a held flute note is softer.
  koto(t, scale, under = false, kind = "koto") {
    if (under || Math.random() < 0.45) {
      const d = pick([0, 2, 3, 5]);
      [d, d + 2, d + pick([4, 5])].forEach((k, i) => this.pluck(t + i * rand(0.08, 0.14), hz(scale, k, D3), under ? 0.55 : 0.9, kind));
      return 2.6;
    }
    let at = t, d = 7 + ((Math.random() * 3) | 0);
    for (let i = 0, n = 4 + ((Math.random() * 3) | 0); i < n; i++) {
      this.pluck(at, hz(scale, d, D3), 1 - i * 0.06, kind);
      at += 0.36 + i * 0.09 + rand(0, 0.12);
      d -= pick([1, 1, 2]);
    }
    return at - t + 1.8;
  }
  // A plucked string (silk, gut or wire): a few partials dying away at their own rates, a filter closing over them,
  // and the pick.
  pluck(t, f, k = 1, kind = "koto", side = rand(-0.4, 0.4)) {
    const S = STRINGS[kind] ?? STRINGS.koto, c = this.ctx, g = S.g * k, lp = c.createBiquadFilter(), pan = c.createStereoPanner();
    f *= S.oct;
    lp.type = "lowpass"; lp.Q.value = S.Q;
    lp.frequency.setValueAtTime(S.f0, t); lp.frequency.exponentialRampToValueAtTime(S.f1, t + S.close);
    pan.pan.value = side;
    lp.connect(pan).connect(this.bus);
    for (const [r, l, d] of S.parts) {
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * l, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(lp);
      o.start(t); o.stop(t + d + 0.05);
    }
    this.air1(t, t + 0.05, 2800, 1.2, [[0, 0], [0.002, g * 0.5], [0.03, 0]], pan);
  }
  // The harp, lilting in three: a bass string on the beat and the chord broken above it, long and short, for a few
  // bars, coming to rest on a rolled chord. Under a whistle it keeps to two bars and plays softer.
  harp(t, scale, under = false) {
    const bars = under ? 2 : 2 + ((Math.random() * 3) | 0), e = rand(0.27, 0.32), roots = pick([[0, 4, 3, 0], [0, 3, 4, 3], [3, 4, 0, 0], [0, 1, 3, 0]]);
    const k = under ? 0.6 : 1, side = rand(-0.3, 0.3);
    let at = t;
    for (let b = 0; b < bars; b++) {
      const r = roots[b % 4], up = [r, r + 3, r + 5, r + 7, r + 5, r + 3];
      if (b === bars - 1) {
        [r, r + 3, r + 5, r + 7].forEach((d, i) => this.pluck(at + i * 0.07, hz(scale, d, D3), k * (i ? 0.7 : 0.9), "harp", side));
        return at - t + 3;
      }
      up.forEach((d, i) => {
        this.pluck(at, hz(scale, d, D3), k * (i ? 0.62 + 0.1 * (i % 2 ? 0 : 1) : 0.95), "harp", side + (i % 2 ? 0.1 : -0.1));
        at += e * (i % 2 ? 0.85 : 1.15);
      });
    }
    return at - t + 3;
  }
  // The qanun: a run tumbling down from high, then a tremolo on the note it lands on, the plectrums flickering.
  qanun(t, scale) {
    let at = t, d = 12 + ((Math.random() * 3) | 0);
    const side = rand(-0.35, 0.35);
    for (let i = 0, n = 5 + ((Math.random() * 4) | 0); i < n; i++) {
      this.pluck(at, hz(scale, d, D3), 0.9 - i * 0.04, "qanun", side);
      at += 0.085 + rand(0, 0.02);
      d -= pick([1, 1, 1, 2]);
    }
    d = HOME.reduce((b, h) => (Math.abs(h - d) < Math.abs(b - d) ? h : b), HOME[0]) + 5;
    for (let i = 0, n = 9 + ((Math.random() * 6) | 0); i < n; i++) {
      this.pluck(at, hz(scale, d, D3), 0.8 * (1 - i / (n + 2)), "qanun", side);
      at += 0.062;
    }
    return at - t + 1.4;
  }

  // ---- tines and glass ----
  // A music box: a little tune of six or eight notes, twice through, the second time running down as the spring goes;
  // a lower tine on the beat.
  box(t, scale, under = false) {
    const n = pick([6, 8]), tune = [], k = under ? 0.6 : 1;
    let d = 10 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) { tune.push(d); d = clamp(d + pick([-2, -1, 1, 2, 3, -3]), 8, 16); }
    let at = t, dt = rand(0.2, 0.25);
    const side = rand(-0.4, 0.4);
    for (let rep = 0; rep < 2; rep++) for (let i = 0; i < n; i++) {
      this.tine(at, hz(scale, tune[i], D3), k * (rep ? 0.85 : 1), side);
      if (i % 4 === 0) this.tine(at, hz(scale, tune[i] - 5, D3), k * 0.45, side);
      at += dt;
      if (rep) dt *= 1.07;
    }
    return at - t + 1.4;
  }
  tine(t, f, k = 1, side = 0) {
    const c = this.ctx, pan = c.createStereoPanner(), g = 0.03 * k;
    pan.pan.value = side; pan.connect(this.bus);
    for (const [r, l, d] of [[1, 1, 1.7], [2.002, 0.07, 0.6], [5.86, 0.13, 0.14]]) {
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.value = f * r;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * l, t + 0.0015); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(e).connect(pan);
      o.start(t); o.stop(t + d + 0.05);
    }
  }
  // A glass harmonica by the sea: two or three long notes that swell in slowly, overlap, and shimmer as they fade.
  glass(t, scale) {
    let at = t, d = 5 + ((Math.random() * 4) | 0);
    for (let i = 0, n = 2 + ((Math.random() * 2) | 0); i < n; i++) {
      const dur = rand(2.6, 4.2);
      this.bowl(at, hz(scale, d, D3), dur);
      at += dur * rand(0.55, 0.75);
      d = clamp(d + pick([-2, -1, 1, 2, 3]), 4, 11);
    }
    return at - t + 3;
  }
  bowl(t, f, dur) {
    const c = this.ctx, e = c.createGain(), pan = c.createStereoPanner(), trem = c.createOscillator(), tg = c.createGain(), end = t + dur + 1.2;
    pan.pan.value = rand(-0.5, 0.5);
    trem.frequency.value = rand(4, 5.5); tg.gain.value = 0.18;
    const m = c.createGain(); m.gain.value = 0.82;
    trem.connect(tg).connect(m.gain);
    for (const [r, l] of [[1, 1], [2, 0.12], [3.01, 0.04]]) {
      const o = c.createOscillator(), v = c.createGain();
      o.frequency.value = f * r; v.gain.value = l;
      o.connect(v).connect(e);
      o.start(t); o.stop(end);
    }
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.026, t + 0.45); e.gain.linearRampToValueAtTime(0.02, t + dur);
    e.gain.exponentialRampToValueAtTime(0.0001, end);
    e.connect(m).connect(pan).connect(this.bus);
    trem.start(t); trem.stop(end);
  }

  // ---- the drums ----
  // A struck skin: a falling tone for the body and a little noise for the hand. Doum and tek on the darbuka (and the
  // soft ka), the bodhran's beater, the taiko's don.
  drum(t, s, k) {
    const c = this.ctx, hit = (f0, f1, dur, g) => {
      const o = c.createOscillator(), e = c.createGain();
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * k, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e).connect(this.kit);
      o.start(t); o.stop(t + dur + 0.05);
    };
    const skin = (f, Q, dur, g) => this.air1(t, t + dur + 0.02, f, Q, [[0, 0], [0.002, g * k], [dur, 0]], this.kit);
    if (s === "D") { hit(118, 66, 0.5, 0.11); skin(260, 0.8, 0.07, 0.05); }
    else if (s === "T") { skin(3900, 1.6, 0.05, 0.07); hit(720, 640, 0.06, 0.012); }
    else if (s === "k") skin(3300, 1.4, 0.035, 0.03);
    else if (s === "B" || s === "b") { const l = s === "B" ? 1 : 0.5; hit(96, 72, 0.38, 0.1 * l); skin(900, 0.7, 0.05, 0.035 * l); }
    else if (s === "O" || s === "o") { const l = s === "O" ? 1 : 0.6; hit(72, 50, 1, 0.14 * l); skin(180, 0.7, 0.12, 0.05 * l); }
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
