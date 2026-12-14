// A little space for two, still in the world. The visitor walks to the right-hand spot;
// the other belongs to the resident, independent of any route their car or carpet takes.
import { MESH, MAT } from "./render.js";
import { person, PLAYER, K, C, butterfly, dallah, FLOWERS, shade } from "./models.js";
import { feteAt, laneDist } from "./land.js";
import { trackside } from "./circuit.js";

const { BALL, BOX, CYL, CONE, LUMP, TORUS } = MESH;
const { GLOW, MATTE, STONE } = MAT;
const PI = Math.PI, HALF = PI / 2;
const ease = v => { const u = Math.min(1, Math.max(0, v)); return u * u * (3 - 2 * u); };
const beat = (t, start, end, ramp) => ease((t - start) / ramp) * ease((end - t) / ramp);
const pink = C("#e99096"), berry = C("#d34038"), blue = C("#648ca7"), dusk = C("#394465");
const poses = {
  read: "sitread", note: "sitread", sky: "stargaze", nap: "stargaze", fish: "fish", skim: "skim",
  tea: "tea", music: "music", knit: "knit", birds: "birds", kite: "kite", falcon: "falcon",
  bubbles: "bubbles", juggle: "juggle", rake: "rake", dance: "dance", cairn: "cairn",
};
const tall = new Set(["birds", "kite", "falcon", "bubbles", "juggle", "rake", "dance", "skim"]);

export function findSeats(w, a) {
  const P = w.P, [kind] = a.data.visit, width = kind === "dance" ? 1.8 : 1.32;
  const moving = a.car || a.pilot || a.cycling || a.act === "play" || a.walk?.moving;
  const ground = !w.inside && feteAt(P.x, P.z, 6);
  const front = kind === "kettle" ? 2.4 : kind === "letter" && w.inside ? 2.9 : 0;
  const nearby = w.bodyList.filter(([x, z]) => x !== a.x || z !== a.z);
  const seat = (x, z, host) => {
    const y = w.footing("walk", x, z);
    if (y == null || (!w.inside && w.roomAt(x, z, 0.25, true)) || w.solids.hit(x, z, 0.38)) return null;
    if (!w.inside && (laneDist(x, z) < 2.45 || (ground?.k === "circuit" && !trackside(x - ground.x, z - ground.z)))) return null;
    for (const [bx, bz, r] of host ? nearby : w.bodyList) {
      if (Math.hypot(x - bx, z - bz) < r + 0.38) return null;
    }
    return { x, y, z };
  };
  let best = null, cost = Infinity;
  // Prefer an easy walk and a clear sightline over the visitor's shoulder. The café
  // counter and hut awning need a little more space in front than their footprints.
  for (let ring = 0; ring <= 12 && ring * 0.45 * 0.55 < cost; ring++) {
    const radius = ring * 0.45, steps = ring ? 16 : 1;
    for (let i = 0; i < steps; i++) {
      const angle = i * 2 * PI / steps;
      const guest = seat(P.x + radius * Math.cos(angle), P.z + radius * Math.sin(angle), false);
      if (!guest) continue;
      const direct = w.line(P.x, P.z, guest.x, guest.z, 0, true);
      if (!direct && best && cost < radius * 0.55 + 1.8) continue;
      for (const yaw of [0, 0.42, -0.42, 0.9, -0.9, HALF, -HALF]) {
        const host = seat(guest.x - width * Math.cos(yaw), guest.z + width * Math.sin(yaw), true);
        if (!host || Math.abs(guest.y - host.y) > 0.26 || !w.line(guest.x, guest.z, host.x, host.z)) continue;
        const x = (host.x + guest.x) / 2, z = (host.z + guest.z) / 2;
        const d = moving ? 0 : Math.hypot(host.x - a.x, host.z - a.z - front);
        const crowded = nearby.some(([bx, bz, r]) => Math.abs(bx - x) < 1.1 + r && bz > z - 1.25 && bz < z + 2.45);
        const score = radius * 0.55 + Math.abs(yaw) * 1.5 + d + 4 * Math.abs(guest.y - host.y)
          + (w.solids.hit(x, z + 1.25, 0.85) ? 4 : 0) + (crowded ? 2.6 : 0) + (direct ? 0 : 1.8);
        if (score >= cost) continue;
        if (!direct) {
          const path = { x: guest.x, z: guest.z };
          w.plan(path, 0.32, true);
          if (path.lost) continue;
        }
        cost = score;
        best = { kind, host, guest, x, y: (host.y + guest.y) / 2, z, yaw, tall: tall.has(kind) };
      }
    }
  }
  return best;
}

function cup(p, x, z, full, t) {
  p.add(CYL, x, 0.04, z, 0.17, 0.15, 0.17, K.cream, STONE);
  p.add(CYL, x, 0.1 + 0.08 * full, z, 0.14, 0.015, 0.14, K.coffee);
  if (!full) return;
  for (let i = 0; i < 6; i++) {
    const u = (t * 0.38 + i / 6) % 1;
    p.add(BALL, x + 0.045 * Math.sin(u * 6 + t), 0.2 + u * 0.45, z, 0.023, 0.049, 0.02, K.smoke, MAT.PUFF);
  }
}

export function clayLamp(p, x, z, t) {
  const flame = 0.1 + 0.013 * Math.sin(4 * t) + 0.007 * Math.sin(9 * t);
  p.add(BALL, x, 0.09, z, 0.21, 0.09, 0.15, K.pot, STONE);
  p.add(BALL, x, 0.155, z, 0.14, 0.025, 0.1, K.coffee);
  p.add(BALL, x + 0.1, 0.18 + flame, z, 0.047, flame, 0.042, K.warm, GLOW, 0, 1);
  p.glow(x + 0.1, 0.28, z, 0.85, K.coal, 0.8);
}

function strawberry(p, x, y, z, size) {
  p.push(x, y, z, 0, 0, -0.2, size);
  p.add(BALL, 0, 0, 0, 0.083, 0.094, 0.08, berry);
  for (let i = 0; i < 3; i++) p.add(BALL, 0, 0.08, 0, 0.027, 0.015, 0.09, K.leafDark, MATTE, 0, 0, i);
  p.pop();
}

// A few gestures use the same seated knees but need the hand to meet a particular object.
function seated(hand, breath = 0) {
  return { hy: 0.18 + 0.035 * breath, hz: -0.04, lean: 0.12 - 0.1 * breath, knee: [0.15, 1, 0.25],
    feet: [0.14, 0.1, 0.46, -0.14, 0.1, 0.46], hands: [...hand, -0.16, 0.43, 0.24] };
}

export function drawCompany(p, a, v, t, night, still) {
  const { kind, host, guest, yaw } = v, lie = kind === "nap" || kind === "sky";
  const s = still ? 10 : t - v.start, u = ease((s - 1) / 3.5), clock = still ? 0 : s;
  const h = { pose: poses[kind] ?? "sit", t: clock, night, dip: a.dip };
  const g = { pose: lie || kind === "dance" ? h.pose : "sit", t: clock, night, chin: lie ? -0.3 : 0.36 };
  if (lie) h.chin = -0.3;
  if (h.pose === "sit") h.chin = a.look.hat === "straw" ? 0.83 : 0.47;
  let turn = lie ? 0 : v.tall ? 0.1 : 0.56;
  const atWater = kind === "fish" || kind === "skim";
  const sip = beat(s, 1, 4.5, 1), offer = ease((s - 6) / 1.4);
  const bite = beat(s, 0.6, 2.6, 0.7) + beat(s, 3, 5, 0.7);
  if (kind === "hush") {
    const inhale = beat(s, 0.75, 3.7, 1.15);
    h.rig = seated([0.16, 0.43 + 0.24 * inhale, 0.24 + 0.04 * inhale], inhale);
    h.headYaw = 0.31 * beat(s, 1.1, 5.2, 1.4) - 0.58 * yaw;
    h.smile = ease((s - 2.5) / 1.1);
  } else if (kind === "berries") {
    h.hand = [];
    h.rig = seated([0.18 - 0.13 * bite + 0.23 * offer, 0.44 + 0.45 * bite + 0.09 * offer, 0.33 - 0.1 * bite + 0.05 * offer]);
    h.nod = 0.38 * (1 - bite - offer);
    h.headYaw = -0.4 * yaw * offer;
    h.smile = offer;
  } else if (kind === "coffee") {
    h.rig = seated([0.2, 0.44 + 0.16 * sip, 0.35 + 0.12 * sip]);
    h.hand = [];
  } else if (kind === "nap") {
    h.asleep = s > 0.65;
    g.asleep = s > 3;
  } else if (kind === "dance") {
    turn = 0.45 + 0.34 * Math.sin(clock * 0.5);
    g.t = clock - (a.id === "jitter" ? 0.38 : 0.12);
  } else if (kind === "rest" || kind === "sky") {
    h.attend = g.attend = 0.7 * beat(s, 1, 5, 1.6);
    h.attendYaw = 0.45; g.attendYaw = -0.45;
  }
  const face = atWater ? a.yaw : yaw + turn;
  person(p, host.x, host.y, host.z, face, a.look, h);
  const cloud = kind === "nap" ? ease(1 - Math.abs((s % 24) - 5) / 4) : 0;
  const coat = cloud ? shade(PLAYER.jumper, 1 - 0.35 * cloud) : PLAYER.jumper;
  person(p, guest.x, guest.y, guest.z, atWater ? face : yaw - turn, cloud ? { ...PLAYER, jumper: coat, hatCol: coat } : PLAYER, g);
  for (const o of [host, guest]) p.blob(o.x, o.y, o.z, 0.43, lie ? 0.88 : 0.48, yaw, 0.48);
  p.frame(v.x, v.y, v.z, yaw);
  if (kind === "nap") {
    for (let i = 0; i < 17; i++) {
      const x = (1.19 + 0.28 * Math.sin(i * 5)) * Math.sin(i * 2.4), z = (1.12 + 0.24 * Math.sin(i)) * Math.cos(i * 2.4);
      const wind = 0.08 + 0.05 * Math.sin(clock + x);
      for (let j = -1; j <= 1; j++) {
        const h = 0.32 + 0.14 * Math.cos(i * 4 + j * 2.5);
        p.seg(x, 0, z, x + wind + j * 0.14, h, z + 0.06 * j, 0.048, j ? K.sage : K.turf, MAT.LEAF, 0, CONE);
      }
    }
    if (cloud) p.blob(v.x + (s % 24 - 5) * 0.62, v.y, v.z, 2.35, 1.26, 0.4, 0.36 * cloud);
  } else if (kind === "berries") {
    p.add(BALL, -0.21, 0.11, 0.58, 0.23, 0.11, 0.2, K.cream);
    for (let i = 0; i < 5; i++) strawberry(p, -0.21 + 0.11 * Math.sin(i * 2.5), 0.22, 0.58 + 0.1 * Math.cos(i * 2.5), 0.8);
    const [x, y, z] = h.hand;
    p.frame(x, y, z);
    strawberry(p, 0.04, 0.09, 0, 1 + 0.36 * offer);
  } else if (kind === "coffee") {
    if (v.returning) clayLamp(p, 0.87, 0.52, clock);
    cup(p, 0.14, 0.32, ease((s - 2) / 1.8), clock);
    cup(p, -0.17, 0.6, 1, clock);
    const glass = p.world(0.14, 0.19, 0.32);
    const [x, y, z] = h.hand;
    p.frame(x, y, z);
    p.push(0.09, -0.18, 0, HALF, sip * 0.88);
    dallah(p, 0, 0, 0);
    const spout = p.world(0, 0.33, 0.27);
    p.pop();
    if (sip > 0.92) p.seg(spout[0] - x, spout[1] - y, spout[2] - z, glass[0] - x, glass[1] - y, glass[2] - z, 0.022, K.coffee);
  } else if (kind === "kettle") {
    p.add(BOX, 0, 0.025, 0.9, 1.32, 0.045, 0.59, K.oak);
    for (let i = 0; i < 10; i++) cup(p, (i % 5 - 2) * 0.24, 0.77 + Math.floor(i / 5) * 0.27, i === 4 || i < u * 10 ? 1 : 0, clock + i);
  } else if (kind === "lamp") clayLamp(p, 0, 0.42, clock);
  else if (kind === "wings") {
    const k = 1 - u;
    butterfly(p, ...p.world(0.38 - k * 0.85, 0.52 + k * 0.78, 0.39 + k * Math.sin(s)), 0.52, 0.72 + 0.42 * Math.sin(clock * 6), K.warm, 1.2);
  } else if (kind === "fireflies") {
    for (let i = 0; i < 9; i++) {
      const r = ease((s - i * 0.34) / 4), f = clock * 0.56 + i * 2.4;
      const x = -0.3 + r * (0.32 + 1.1 * Math.cos(f)), y = 0.48 + r * (0.68 + 0.43 * Math.sin(f * 1.6)), z = 0.24 + r * Math.sin(f);
      p.add(BALL, x, y, z, 0.034, 0.04, 0.034, K.bug, GLOW, 0, 1);
      p.glow(x, y, z, 0.36, K.bug, 0.55 + 0.4 * Math.sin(f * 3));
    }
  } else if (kind === "comet") {
    p.add(BOX, 0, 0.06, 0.92, 1.42, 0.036, 0.84, dusk);
    for (let i = 0; i < 19; i++) p.add(BALL, 0.62 * Math.sin(i * 8), 0.1, 0.92 + 0.34 * Math.cos(i * 3.5), 0.023, 0.014, 0.023, K.paper, GLOW, 0, 0.7);
    for (let i = 0; i < 8; i++) {
      const q = u - i * 0.052, r = 0.066 - i * 0.007;
      if (q >= 0) p.add(BALL, q - 0.5, 0.135, 1.21 - q * 0.42, r, r, r, K.warm, GLOW, 0, 1);
    }
    p.glow(u - 0.5, 0.16, 1.21 - u * 0.42, 0.32, K.warm, 0.65);
  } else if (kind === "puppet") {
    p.add(BOX, 0, 0.18, 0.73, 1.1, 0.025, 0.83, K.warm);
    p.push(-0.24 + u * 0.45, 0.2, 0.82 - 0.09 * Math.abs(Math.sin(u * 9)));
    p.add(BALL, 0, 0, 0, 0.14, 0.02, 0.13, K.ink);
    p.add(BALL, 0.12, 0, 0.018, 0.09, 0.018, 0.066, K.ink);
    for (const d of [-1, 1]) p.add(BALL, d * 0.07, 0, -0.18, 0.043, 0.018, 0.16, K.ink, MATTE, 0, 0, -d * (0.24 + 0.18 * Math.sin(clock * 2)));
    p.pop();
  } else if (kind === "note") {
    p.push(-0.31 + u * 0.55, 0.62 - u * 0.11, 0.29 + u * 0.17, 0.25, 0.25);
    p.add(BOX, 0, 0, 0, 0.39, 0.012, 0.26, K.horn);
    for (let i = 0; i < 3; i++) p.add(BOX, -0.02, 0.01, i * 0.05 - 0.06, 0.26 - 0.045 * i, 0.006, 0.012, K.ink);
    p.add(BALL, 0.12, 0.012, 0.06, 0.044, 0.01, 0.04, berry);
    p.pop();
  } else if (kind === "letter" || kind === "fold") {
    const drift = kind === "letter" ? u : 0;
    if (kind === "letter") {
      for (let i = 0; i < 3; i++) p.add(BOX, 0, 0.05, 0.64 + 0.16 * i, 1.55, 0.015, 0.18, i % 2 ? K.water : blue);
    }
    p.push((drift - 0.5) * 0.88, 0.11, 0.8, 0.04, 0, 0.06 * Math.sin(clock * 2));
    p.add(BOX, 0, 0, 0, 0.43, 0.08, 0.2, K.paper);
    for (const d of [-1, 1]) p.add(BOX, d * 0.09, 0.08, 0, 0.29, 0.02, 0.18, K.cream, MATTE, 0, 0, 0, 0, -d * (0.15 + 0.62 * u));
    p.pop();
  } else if (kind === "beacon") {
    for (const d of [-1, 1]) {
      const f = d < 0 ? 0.75 + 0.2 * Math.sin(clock * 2) : ease((s - 2) / 1.6);
      p.add(CYL, d * 0.27, 0.04, 0.62, 0.22, 0.22, 0.22, K.warm, GLOW, 0, f);
      p.add(CONE, d * 0.27, 0.26, 0.62, 0.31, 0.12, 0.31, K.copper);
      p.glow(d * 0.27, 0.18, 0.62, 0.75, K.warm, f);
    }
  } else if (kind === "paint" || kind === "pigment") {
    p.add(BOX, 0, 0.07, 0.71, 1.02, 0.023, 0.66, K.paper);
    for (let i = 0; i < 6; i++) {
      const k = ease(u * 6 - i);
      if (k > 0) p.add(LUMP, 0.11 * Math.cos(i * 4), 0.09, 0.47 + 0.093 * i, k * 0.34, 0.012, 0.065, kind === "pigment" ? [pink, K.sage, K.verdigris][i % 3] : FLOWERS[i % 5]);
    }
  } else if (kind === "apple") {
    for (const d of [-1, 1]) {
      p.add(BALL, d * (0.07 + 0.2 * u), 0.15, 0.54, 0.15, 0.13, 0.18, berry);
      p.add(BALL, d * (0.07 + 0.2 * u), 0.22, 0.54, 0.13 * u + 0.01, 0.07, 0.15, K.cream);
      p.add(BALL, d * (0.06 + 0.19 * u), 0.29, 0.54, 0.023, 0.013, 0.04, K.coffee);
    }
  } else if (kind === "roots") {
    p.add(LUMP, 0, 0.08, 0.67, 0.45, 0.12, 0.25, K.soil);
    for (const d of [-1, 1]) {
      p.push(d * 0.12, 0.14 + u * 0.31, 0.64, 0, 0, -d * 0.28);
      p.add(BALL, 0, 0, 0, 0.12, d > 0 ? 0.13 : 0.23, 0.11, d > 0 ? pink : K.cream);
      for (let i = -1; i <= 1; i++) p.add(BALL, i * 0.07, 0.21, 0, 0.05, 0.11, 0.04, K.leafDark, MAT.LEAF, 0, 0, 0, 0, -i * 0.7);
      p.pop();
    }
  } else if (kind === "watch") {
    p.add(CYL, 0, 0.05, 0.6, 0.65, 0.07, 0.65, K.brass);
    p.add(CYL, 0, 0.12, 0.6, 0.56, 0.02, 0.56, K.cream);
    for (const angle of [1.3, u * 2 * PI + 0.3]) p.seg(0, 0.15, 0.6, Math.sin(angle) * 0.22, 0.15, 0.6 - Math.cos(angle) * 0.22, 0.027, K.ink);
    p.add(TORUS, 0, 0.11, 0.24, 0.14, 0.14, 0.14, K.brass, MATTE, 0, 0, 0, HALF);
  } else if (kind === "leaves" || kind === "daisies") {
    const chain = kind === "daisies";
    for (let i = 0; i < 11; i++) {
      const angle = i * 2 * PI / 11, k = ease((s - i * 0.18) / 2);
      const x = chain ? 0.39 * k + 0.23 * Math.cos(angle) : 0.68 * Math.sin(i * 4);
      const z = 0.48 + (chain ? 0.21 : 0.35) * Math.sin(angle);
      const y = chain ? 0.08 + 0.48 * k : 0.1 + (1 - k) * (0.7 + 0.4 * Math.cos(i));
      p.add(BALL, x, y, z, 0.075, 0.023, 0.065, chain ? K.paper : FLOWERS[i % 5]);
      p.add(BALL, x, y + 0.02, z, 0.032, 0.019, 0.032, K.gorse);
    }
  } else if (kind === "crossing") {
    for (let i = 0; i < 4; i++) {
      const q = ease((s - i * 0.7 - (i === 3 ? 1.6 : 0)) / 4);
      p.push(-1.5 + q * 2.5 - 0.39 * i, 0.11 + 0.035 * Math.abs(Math.sin(q * 22)), 0.91);
      p.add(BALL, 0, 0, 0, 0.15, 0.1, 0.1, K.gorse);
      p.add(BALL, 0.09, 0.12, 0, 0.09, 0.09, 0.09, K.warm);
      p.add(BALL, 0.19, 0.11, 0, 0.061, 0.027, 0.053, K.coal);
      p.add(BALL, 0.12, 0.15, 0.072, 0.016, 0.016, 0.016, K.ink);
      p.pop();
    }
  } else if (kind === "bread" || kind === "dice") {
    p.add(CYL, 0, 0.04, 0.65, 0.73, 0.04, 0.73, kind === "dice" ? K.oak : K.cream);
    for (const d of [-1, 1]) {
      const x = d * (0.09 + 0.085 * u);
      if (kind === "bread") p.add(LUMP, x, 0.14, 0.65, 0.14, 0.09, 0.21, K.straw);
      else {
        p.push(x, 0.16 + Math.abs(Math.sin(u * 9)) * (1 - u) * 0.25, 0.65, d * u * 5, u * 2 * PI);
        p.add(BOX, 0, 0, 0, 0.18, 0.18, 0.18, K.cream);
        for (let j = -1; j <= 1; j++) p.add(BALL, 0.045 * j, 0.09, 0.045 * j, 0.018, 0.014, 0.018, K.ink);
        p.pop();
      }
    }
  }
}
