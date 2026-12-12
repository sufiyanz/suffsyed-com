// The living glen: agents at work, beasts that graze and wander, boats and bikes to borrow, chimney smoke.
import { MESH, MAT } from "./render.js";
import { field, rng, WATER_Y } from "./land.js";
import { person, bike, sheep, cow, pony, duck, collie, boat, puff, lantern, millWheel, lookOf, stationLayout, PLAYER, BIKES, C } from "./models.js";

const PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (a, b, k) => a + (b - a) * Math.min(k, 1);
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const WARM = C("#ffcf7a");
export const WIND = [1, -0.3];

// Walking pace and fleeing pace (m/s), the ground a walking stride covers (m), body radius, how far each beast wanders,
// whether it shies from people, and the soft shadow it stands in (half width, half length, darkness).
const BEAST = {
  sheep: { pace: 0.55, flee: 1.8, step: 0.57, r: 0.5, reach: 4.5, shy: true, draw: sheep, foot: [0.36, 0.56, 0.62] },
  cow: { pace: 0.42, flee: 1.0, step: 0.84, r: 0.85, reach: 4, shy: true, draw: cow, foot: [0.6, 1.1, 0.66] },
  pony: { pace: 0.75, flee: 1.7, step: 1.14, r: 0.75, reach: 4.5, draw: pony, foot: [0.5, 1.0, 0.62] },
};
// A stride lengthens as a beast breaks into a run.
const strideOf = (B, run) => B.step * (1 + 0.6 * run);
export const strideFor = (k, run = 0) => strideOf(BEAST[k], run);
// The lie of the land under something facing `yaw`: its rise per metre to the local right (gx) and ahead (gz).
export function slopeAt(ground, x, z, yaw, out, e = 0.6) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out.gz = clamp((ground(x + s * e, z + c * e) - ground(x - s * e, z - c * e)) / (2 * e), -0.6, 0.6);
  out.gx = clamp((ground(x + c * e, z - s * e) - ground(x - c * e, z + s * e)) / (2 * e), -0.6, 0.6);
  return out;
}
const LIE = { gx: 0, gz: 0 };
// Settle a beast onto the ground where it stands; `k` eases the slope in rather than snapping to it.
function settle(m, env, k = 1) {
  m.y = env.ground(m.x, m.z);
  slopeAt(env.ground, m.x, m.z, m.yaw, LIE);
  m.gx = ease(m.gx ?? LIE.gx, LIE.gx, k); m.gz = ease(m.gz ?? LIE.gz, LIE.gz, k);
}
// What the visitor can borrow, and how close they must be.
export const RIDES = { bike: 1.7, pony: 1.9, boat: 3.4 };

// Where a point sits relative to something facing `yaw`.
export const local = (o, lx, lz) => [o.x + Math.cos(o.yaw) * lx + Math.sin(o.yaw) * lz, o.z - Math.sin(o.yaw) * lx + Math.cos(o.yaw) * lz];

function grazeable(m, x, z, env) {
  if (m.pen) return Math.hypot(x - m.pen[0], z - m.pen[1]) < m.pen[2] - 1 && !env.blocked(x, z, BEAST[m.k].r);
  const g = env.at(x, z);
  return g.lane > 2.6 && g.W > 2.2 && g.yard < 0.01 && Math.hypot(x - m.home[0], z - m.home[1]) < 8 && field(x, z).id === m.field && !env.blocked(x, z, BEAST[m.k].r);
}

// Ducks paddle a loop as wide as their water allows.
function paddle(m, env) {
  const [hx, hz] = m.home;
  let r = 0;
  for (const want of [2.4, 1.8, 1.3, 0.9, 0.6]) {
    let ok = true;
    for (let k = 0; k < 8 && ok; k++) {
      const a = (k / 8) * TAU;
      ok = env.at(hx + Math.cos(a) * (want + 0.5), hz + Math.sin(a) * (want + 0.5)).W < -0.35;
    }
    if (ok) { r = want; break; }
  }
  m.r = r * (0.65 + 0.35 * m.v); m.dir = m.v < 0.5 ? 1 : -1;
  m.ang = Math.atan2(m.z - hz, m.x - hx); m.w = (0.2 + 0.12 * m.v) / Math.max(m.r, 0.6);
}
// Boats drift in to the shore and lie along it.
function moor(m, env) {
  const W = (x, z) => env.at(x, z).W;
  let gx = 0, gz = 1;
  for (let k = 0; k < 30; k++) {
    const a = W(m.x + 1, m.z) - W(m.x - 1, m.z), b = W(m.x, m.z + 1) - W(m.x, m.z - 1), l = Math.hypot(a, b);
    if (l > 1e-4) { gx = a / l; gz = b / l; }
    if (W(m.x, m.z) > -1.7 || l <= 1e-4) break;
    m.x += gx * 0.4; m.z += gz * 0.4;
  }
  m.yaw = Math.atan2(gx, gz) + (m.v < 0.5 ? HALF : -HALF);
}

function wake(m, env) {
  const R = (m.R = rng(seedOf(m.id)));
  m.v ??= R();
  m.y = env.ground(m.x, m.z);
  if (BEAST[m.k]) {
    Object.assign(m, { state: "graze", timer: 1 + R() * 9, walk: 0, spd: 0, run: 0, graze: R() < 0.7 ? 1 : 0, gait: R() * TAU, tx: m.x, tz: m.z });
    m.home ??= [m.x, m.z];
    m.field ??= field(m.x, m.z).id;
    settle(m, env);
  } else if (m.k === "duck") paddle(m, env);
  else if (m.k === "boat" && !m.fixed) moor(m, env);
  else if (m.k === "bike") { m.col ??= BIKES[(seedOf(m.id) >>> 5) % BIKES.length]; m.basket ??= R() < 0.4; }
  return m;
}

// Each agent keeps their own spot in the yard; the estate's collie and the curio shop's bike belong to whoever's slot they name.
function agentAt(data, st, env) {
  const L = stationLayout(st), slot = data.slot ?? 0, spot = L.agents?.[slot] ?? (slot === 0 ? L.agent : null);
  if (!spot) return null;
  const look = lookOf(data), [x, z, yaw, seated = false] = spot, mine = o => o && (o[3] ?? 0) === slot;
  const a = { id: data.id, data, st, L, look, x, z, yaw, seated: !!seated, y: env.ground(x, z), pose: look.work, attend: 0, attendYaw: 0, near: Infinity };
  a.head = a.seated ? 1.55 : 2.05;
  if (mine(L.dog)) a.dog = { x: L.dog[0], z: L.dog[1], yaw: L.dog[2], y: env.ground(L.dog[0], L.dog[1]), sit: false, look: 0 };
  if (mine(L.bike)) {
    const [bx, bz, byaw, , col, basket] = L.bike;
    a.bike = { x: bx, z: bz, yaw: byaw, y: env.ground(bx, bz), col: typeof col === "string" ? C(col) : col ?? BIKES[seedOf(data.id) % BIKES.length], basket: basket ?? true };
  }
  return a;
}

// A beast grazes, looks up, wanders a few steps within its field, and the shy ones move off from a visitor who comes too close.
function roam(m, dt, t, P, env) {
  const B = BEAST[m.k], R = m.R;
  m.timer -= dt;
  if (P && B.shy) {
    const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz);
    if (d < (P.mode === "walk" ? 2.3 : 3.6) && (m.state !== "flee" || m.timer < 1.5)) {
      const away = Math.atan2(dx, dz);
      for (let k = 0; k < 7; k++) {
        const a = away + (R() - 0.5) * (0.5 + k * 0.4), s = 2.5 + R() * 2.5, x = m.x + Math.sin(a) * s, z = m.z + Math.cos(a) * s;
        if (grazeable(m, x, z, env)) { m.tx = x; m.tz = z; m.state = "flee"; m.timer = 4; break; }
      }
    }
  }
  if (m.state === "graze" && m.timer <= 0) {
    m.timer = 3 + R() * 7;
    if (R() < 0.75) for (let k = 0; k < 6; k++) {
      const a = R() * TAU, s = 1 + R() * B.reach, x = m.x + Math.sin(a) * s, z = m.z + Math.cos(a) * s;
      if (grazeable(m, x, z, env)) { m.tx = x; m.tz = z; m.state = "walk"; m.timer = 14; break; }
    }
  }
  // Speed eases up and down rather than switching: a beast leans into a walk, bolts when it flees, and slows to a stop
  // just as it reaches where it was going.
  let want = 0;
  if (m.state !== "graze") {
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (d < 0.2 || m.timer <= 0) { m.state = "graze"; m.timer = 3 + R() * 9; }
    else {
      const turn = wrap(Math.atan2(dx, dz) - m.yaw), pace = m.state === "flee" ? B.flee : B.pace;
      m.yaw += clamp(turn, -2.6 * dt, 2.6 * dt);
      want = Math.min(pace * clamp(1 - Math.abs(turn) / 1.8, 0.2, 1), Math.sqrt(2 * 1.2 * Math.max(d - 0.12, 0)));
    }
  }
  const flee = m.state === "flee", acc = flee ? 3 : 1.2;
  m.spd += clamp(want - m.spd, -1.6 * acc * dt, acc * dt);
  m.run = ease(m.run, flee ? 1 : 0, dt * (flee ? 4 : 1.5));
  if (m.spd > 1e-3) {
    const go = m.spd * dt, x = m.x + Math.sin(m.yaw) * go, z = m.z + Math.cos(m.yaw) * go;
    if (env.blocked(x, z, B.r * 0.6)) m.spd = 0;
    else {
      m.x = x; m.z = z;
      // Feet stay planted: the legs cycle once for every stride's worth of ground covered.
      m.gait += (go * TAU) / strideOf(B, m.run);
      settle(m, env, dt * 6);
    }
  } else m.spd = Math.max(m.spd, 0);
  m.walk = clamp(m.spd / (0.35 * B.pace), 0, 1);
  const moving = m.state !== "graze" || m.walk > 0.05;
  const lookUp = Math.sin(t * 0.21 + m.v * 17) > 0.55 || (P && Math.hypot(m.x - P.x, m.z - P.z) < 6);
  m.graze = ease(m.graze, moving || lookUp ? (m.k === "sheep" ? 0 : 0.15) : 1, dt * 1.6);
}
// Herd mates keep a polite distance, and stay on the ground when they shuffle apart.
function jostle(herd, env) {
  for (let i = 0; i < herd.length; i++) for (let j = i + 1; j < herd.length; j++) {
    const a = herd[i], b = herd[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = BEAST[a.k].r + BEAST[b.k].r;
    if (d > 1e-4 && d < min) {
      const k = (min - d) / d / 2;
      a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
      settle(a, env, 0.3); settle(b, env, 0.3);
    }
  }
}
function swim(m, dt) {
  if (!m.r) return;
  m.ang += m.dir * m.w * dt;
  const [hx, hz] = m.home, wob = 1 + 0.12 * Math.sin(m.ang * 3 + m.v * 9);
  const x = hx + Math.cos(m.ang) * m.r * wob, z = hz + Math.sin(m.ang) * m.r * wob;
  if (Math.hypot(x - m.x, z - m.z) > 1e-5) m.yaw = Math.atan2(x - m.x, z - m.z);
  m.x = x; m.z = z;
}
// Agents look up from their work when someone comes by; the estate's collie sits up to say hello.
function attend(a, dt, P) {
  a.near = P ? Math.hypot(P.x - a.x, P.z - a.z) : Infinity;
  if (a.near < 5.5) a.attendYaw = clamp(wrap(Math.atan2(P.x - a.x, P.z - a.z) - a.yaw), -1.1, 1.1);
  a.attend = ease(a.attend, a.near < 5.5 ? 1 : 0, dt * 3);
  const g = a.dog;
  if (g && P) {
    const d = Math.hypot(P.x - g.x, P.z - g.z);
    g.sit = d < (g.sit ? 6 : 4.5);
    g.look = clamp(wrap(Math.atan2(P.x - g.x, P.z - g.z) - g.yaw), -1, 1);
  }
}

function smoke(p, c, t) {
  const seed = (((c[0] * 0.731 + c[2] * 0.317) % 1) + 1) % 1;
  for (let k = 0; k < 5; k++) {
    const u = (t * 0.16 + k / 5 + seed) % 1, drift = u * u * 1.8 + u * 0.4;
    const s = (0.16 + 0.42 * u) * (1 - Math.max(0, (u - 0.7) / 0.3) ** 2) * Math.min(1, u * 8);
    puff(p, c[0] + WIND[0] * drift, c[1] + 0.1 + u * 3, c[2] + WIND[1] * drift, s);
  }
}

// The lighthouse's two beams turning over the loch after dark, laid as a fan of soft glows that widen and fade.
const BEAM = C("#fff1c4");
function sweep(p, b, t, night) {
  p.frame(b[0], b[1], b[2], 0, 1, 0);
  for (const a0 of [0, PI]) {
    const a = t * 0.45 + a0, sx = Math.sin(a), sz = Math.cos(a);
    for (let i = 1; i < 15; i++) {
      const d = i * 1.6;
      p.glow(sx * d, -d * 0.035, sz * d, 0.6 + 0.12 * d, BEAM, 0.5 * night * (1 - i / 15));
    }
  }
  p.glow(0, 0, 0, 2.6, BEAM, 0.7 * night);
}

// Everything that moves. The world owns the visitor; this owns everyone else, and draws them all.
export class Life {
  // env: { ground(x, z), at(x, z) -> { h, W, lane, yard }, blocked(x, z, r) }
  constructor(roster, env) {
    this.roster = roster; this.env = env;
    this.chunks = new Map(); this.loose = []; this.moved = new Set(); this.agents = [];
    this.hand = [0, 0, 0];
    this.inside = null;
  }
  // Through a door: the glen's folk wait where they are, and this house's own are found at their places inside.
  // seats[slot] = { x, z, yaw, seated, dog: [x, z, yaw], bike: [x, z, yaw] }.
  goIn(st, seats, y) {
    if (!this.inside) this.inside = { keep: this.agents };
    const list = [];
    for (const data of this.roster) {
      if (data.station !== st.id) continue;
      const a = agentAt(data, st, this.env), s = a && seats[data.slot ?? 0];
      if (!a || !s) continue;
      Object.assign(a, { x: s.x, z: s.z, yaw: s.yaw, seated: !!s.seated, y });
      a.head = a.seated ? 1.55 : 2.05;
      if (a.dog && s.dog) Object.assign(a.dog, { x: s.dog[0], z: s.dog[1], yaw: s.dog[2], y });
      else delete a.dog;
      if (a.bike && s.bike) Object.assign(a.bike, { x: s.bike[0], z: s.bike[1], yaw: s.bike[2], y });
      else delete a.bike;
      list.push(a);
    }
    this.agents = list;
  }
  comeOut() {
    if (!this.inside) return;
    this.agents = this.inside.keep;
    this.inside = null;
  }
  addChunk(s) {
    if (this.chunks.has(s.key)) return;
    const movers = [], herds = new Map(), agents = [];
    for (const src of s.movers) {
      if (this.moved.has(src.id)) continue;
      const m = wake({ ...src }, this.env);
      movers.push(m);
      if (BEAST[m.k]) { const k = m.home.join(); if (!herds.has(k)) herds.set(k, []); herds.get(k).push(m); }
    }
    for (const st of s.stations) for (const data of this.roster) {
      const a = data.station === st.id && agentAt(data, st, this.env);
      if (a) agents.push(a);
    }
    (this.inside ? this.inside.keep : this.agents).push(...agents);
    this.chunks.set(s.key, { movers, herds: [...herds.values()].filter(h => h.length > 1), agents, smoke: s.smoke, wheels: s.wheels ? s.wheels.slice() : [], sweeps: s.sweeps ? s.sweeps.map(b => b.slice()) : [] });
  }
  dropChunk(key) {
    const c = this.chunks.get(key);
    if (!c) return;
    if (c.agents.length) {
      const out = list => list.filter(a => !c.agents.includes(a));
      if (this.inside) this.inside.keep = out(this.inside.keep); else this.agents = out(this.agents);
    }
    this.chunks.delete(key);
  }
  *each() {
    if (this.inside) return;
    for (const c of this.chunks.values()) yield* c.movers;
    yield* this.loose;
  }
  // The nearest thing the visitor could borrow.
  rideNear(x, z) {
    let best = null, bd = Infinity;
    for (const m of this.each()) {
      const reach = RIDES[m.k], d = reach && Math.hypot(m.x - x, m.z - z);
      if (reach && d < reach && d < bd) { bd = d; best = m; }
    }
    return best;
  }
  take(m) {
    this.moved.add(m.id);
    for (const c of this.chunks.values()) {
      const i = c.movers.indexOf(m);
      if (i < 0) continue;
      c.movers.splice(i, 1);
      for (const h of c.herds) { const j = h.indexOf(m); if (j >= 0) h.splice(j, 1); }
    }
    const i = this.loose.indexOf(m);
    if (i >= 0) this.loose.splice(i, 1);
    return m;
  }
  leave(m, x, z, yaw) {
    Object.assign(m, { x, z, yaw, y: this.env.ground(x, z) });
    if (BEAST[m.k]) {
      Object.assign(m, { home: [x, z], field: field(x, z).id, state: "graze", timer: 2 + m.R() * 4, walk: 0, spd: 0, run: 0, tx: x, tz: z });
      settle(m, this.env);
    }
    this.loose.push(m);
  }
  // Bodies the visitor bumps into, as [x, z, r].
  bodies(x, z, reach, out = []) {
    out.length = 0;
    const add = (bx, bz, r) => { if (Math.abs(bx - x) < reach && Math.abs(bz - z) < reach) out.push([bx, bz, r]); };
    for (const m of this.each()) if (BEAST[m.k]) add(m.x, m.z, BEAST[m.k].r * 0.8); else if (m.k === "bike") add(m.x, m.z, 0.35);
    for (const a of this.agents) {
      add(a.x, a.z, a.seated ? 0.5 : 0.38);
      if (a.dog) add(a.dog.x, a.dog.z, 0.35);
      if (a.bike) add(a.bike.x, a.bike.z, 0.4);
    }
    return out;
  }
  step(dt, t, P) {
    if (dt > 0 && !this.inside) {
      for (const c of this.chunks.values()) {
        for (const m of c.movers) if (BEAST[m.k]) roam(m, dt, t, P, this.env); else if (m.k === "duck") swim(m, dt);
        for (const h of c.herds) jostle(h, this.env);
      }
      for (const m of this.loose) if (BEAST[m.k]) roam(m, dt, t, P, this.env);
    }
    for (const a of this.agents) attend(a, Math.max(dt, 1 / 60), P);
  }
  // Draw the living world into a dynamic Parts already reset at the render origin. Returns the visitor's own light, if any.
  draw(p, t, night, [cx, cz], P) {
    const seen = (x, z) => Math.abs(x - cx) < 48 && z - cz > -48 && z - cz < 30;
    if (!this.inside) for (const c of this.chunks.values()) {
      for (const s of c.smoke) if (seen(s[0], s[2])) smoke(p, s, t);
      for (const w of c.wheels) if (seen(w[0], w[2])) millWheel(p, w[0], w[1], w[2], w[3], w[4], w[5], t);
      if (night > 0.02) for (const b of c.sweeps) if (Math.abs(b[0] - cx) < 110 && Math.abs(b[2] - cz) < 110) sweep(p, b, t, night);
      for (const m of c.movers) if (seen(m.x, m.z)) this.mover(p, m, t);
    }
    if (!this.inside) for (const m of this.loose) if (seen(m.x, m.z)) this.mover(p, m, t);
    for (const a of this.agents) {
      if (!seen(a.x, a.z)) continue;
      person(p, a.x, a.y, a.z, a.yaw, a.look, { t, pose: a.pose, night, attend: a.attend, attendYaw: a.attendYaw });
      p.blob(a.x, a.y, a.z, a.seated ? 0.46 : 0.36, a.seated ? 0.5 : 0.36, a.yaw, 0.5);
      const g = a.dog;
      if (g) {
        collie(p, g.x, g.y, g.z, g.yaw, { t, pose: g.sit ? "sit" : "lie", happy: g.sit, headYaw: g.sit ? g.look : undefined });
        p.blob(g.x, g.y, g.z, 0.26, g.sit ? 0.34 : 0.55, g.yaw, 0.55);
      }
      if (a.bike) {
        bike(p, a.bike.x, a.bike.y, a.bike.z, a.bike.yaw, { col: a.bike.col, basket: a.bike.basket });
        p.blob(a.bike.x, a.bike.y, a.bike.z, 0.2, 0.78, a.bike.yaw, 0.45);
      }
    }
    return P ? this.visitor(p, t, night, P) : null;
  }
  mover(p, m, t) {
    const B = BEAST[m.k];
    if (B) {
      B.draw(p, m.x, m.y, m.z, m.yaw, { v: m.v, t, graze: m.graze, walk: m.walk, run: m.run, gait: m.gait, stride: strideOf(B, m.run), gx: m.gx, gz: m.gz, lamb: m.lamb });
      const [rx, rz, k] = B.foot, s = m.k === "sheep" ? (m.lamb ? 0.62 : 1) : 1;
      p.blob(m.x, m.y, m.z, rx * s, rz * s, m.yaw, k);
    } else if (m.k === "duck") duck(p, m.x, m.z, m.yaw, { t, v: m.v });
    else if (m.k === "boat") boat(p, m.x, m.z, m.yaw, { t, v: m.v });
    else if (m.k === "bike") {
      bike(p, m.x, m.y, m.z, m.yaw, { col: m.col, basket: m.basket });
      p.blob(m.x, m.y, m.z, 0.2, 0.78, m.yaw, 0.45);
    }
  }
  visitor(p, t, night, P) {
    const m = P.ride, lit = night > 0.04, hand = this.hand;
    if (P.mode === "walk") {
      person(p, P.x, P.y, P.z, P.yaw, PLAYER, { t, pose: "walk", gait: P.gait, amp: P.amp, run: P.run, gx: P.gx, gz: P.gz, hand, headYaw: P.headYaw });
      p.blob(P.x, P.y, P.z, 0.34 + 0.06 * P.amp, 0.34 + 0.16 * P.amp, P.yaw, 0.55);
      if (!lit) return null;
      lantern(p, hand[0], hand[1] - 0.02, hand[2], P.yaw, night);
      return [hand[0], hand[2], 5.5, 0.75 * night];
    }
    if (P.mode === "bike") {
      bike(p, P.x, P.y, P.z, P.yaw, { col: m.col, basket: m.basket, crank: P.crank, wheel: P.wheel, lean: P.lean, rider: PLAYER, t, headYaw: P.headYaw });
      p.blob(P.x, P.y, P.z, 0.24, 0.8, P.yaw, 0.5);
      if (!lit) return null;
      const [lz, ly] = m.basket ? [0.67, 0.84] : [0.44, 0.74];
      p.add(MESH.CYL, 0, ly, lz, 0.09, 0.07, 0.09, WARM, MAT.GLOW, 0, 1, 0, PI / 2);
      p.glow(0, ly, lz + 0.05, 0.9, WARM, 0.8 * night);
      const [x, z] = local(P, 0, 2.2);
      return [x, z, 6, 0.75 * night];
    }
    if (P.mode === "pony") {
      pony(p, P.x, P.y, P.z, P.yaw, { v: m.v, t, walk: P.amp, run: P.run, gait: P.gait, stride: strideOf(BEAST.pony, P.run), gx: P.gx, gz: P.gz, rider: PLAYER, headYaw: P.headYaw });
      p.blob(P.x, P.y, P.z, ...BEAST.pony.foot.slice(0, 2), P.yaw, 0.62);
      if (!lit) return null;
      const [x, z] = local(P, 0.48, 0.25);
      lantern(p, x, P.y + 1.42, z, P.yaw, night);
      return [x, z, 6, 0.72 * night];
    }
    boat(p, P.x, P.z, P.yaw, { t, v: m.v, rower: PLAYER, row: P.rowing ? P.row : undefined, headYaw: P.headYaw });
    if (!lit) return null;
    const [x, z] = local(P, 0, 0.85);
    lantern(p, x, WATER_Y + 0.72, z, P.yaw, night);
    return [x, z, 5, 0.7 * night];
  }
}
