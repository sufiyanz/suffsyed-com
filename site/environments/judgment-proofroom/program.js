// The selection chain, drawn as a construction diagram: every token is one pick from 50,257 and nearly
// everything a model could say is turned away. Misses go back to the person, who changes the inputs.

const INK = "#0b1a1f", PEN = "#1c2f9e", BG = "#7ad4e5", LENS = "rgba(179,234,243,.55)", FILL = "#97dfec", CORE = "#e0704a";
// Vocabulary; sweep, choice and token ms; lens squareness; drawn layers.
const VOCAB = 50257, SW = 820, CHOOSE = 1340, STEP = 1640, K = 2.4, C = 12;
const SLOP = [
  "Unlock|Elevate/Transform/Boost seamless|effortless/limitless/true collaboration|productivity/creativity/synergy with|through/using AI.|today./tools./magic.",
  "In|At/For today's|this/our fast-paced|ever-changing/digital/modern world,|era,/landscape,/age, content|data/attention/speed is|remains/becomes king.|everything./currency./power.",
  "Elevate|Unlock/Transform/Supercharge your|every/the workflow|process/team/game to|into new|unprecedented/greater heights.|levels./possibilities.",
  "Let's|We/Now delve|dive/explore/unpack into|through a|the rich|vibrant/vast tapestry|landscape/world of|for ideas.|insights./innovation.",
  "Harness|Unleash/Unlock/Leverage the|your power|potential/magic of|behind AI|innovation/data to|and transform|revolutionize/reimagine everything.|work./growth.",
  "Discover|Explore/Experience a|the game-changing|revolutionary/seamless/powerful way|approach/solution to|for create.|innovate./scale./grow.",
];
// A near miss, then the line worth keeping.
const PAIRS = [
  ["Every new medium begins with a flood.", "The flood comes first. Then the filters."],
  ["AI is a tool for creative people.", "AI is a new kind of brush."],
  ["Good outputs need good prompts.", "Slop is an input problem."],
  ["Taste helps you get better results.", "Depth requires direction."],
  ["The art is in the details.", "That gap is where the art lives."],
];
const CLICHE = ["seamless", "powerful", "innovative", "true", "real", "great", "limitless", "bold"];
const POOL = ["the", "a", "new", "more", "every", "that", "and", "with", "to", "of", "for", "in"];
const LEVERS = [["Instructions", "a tagline"], ["Context", "none"], ["Constraints", "none"], ["Model", "default"],
  ["Weighting", "even"], ["Temperature", "0.9"], ["Recursion", "1 pass"], ["Taste", "yours"]];
// After each miss the person changes two inputs.
const EDITS = [[[0, "one idea"], [1, "the essay"]], [[2, "no clichés"], [3, "chosen"]], [[4, "voice ×1.6"], [5, "0.6"]]];
const NOTES = ["› not quite. try again", "› not quite. less generic", "› closer. not quite"];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const out = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3;
const fmt = n => Math.round(n).toLocaleString("en-US");
// A stable coin per element, so nothing flickers.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab | 0, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f | 0, 0x165667b1);
  h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
const parse = line => line.split(" ").map(t => { const [w, ...alt] = t.split(/[|/]/); return {w, alt}; });
// Even samples along a polyline: x, y, normal, distance.
function resample(points, step = 4) {
  const res = [];
  let d = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
    if (!len) continue;
    const n = Math.max(1, Math.ceil(len / step)), nx = (y0 - y1) / len, ny = (x1 - x0) / len;
    for (let k = 0; k < n; k++) res.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, nx, ny, d + len * k / n]);
    d += len;
  }
  const end = points.at(-1), p = res.at(-1) || [0, 0, 0, 1];
  res.push([end[0], end[1], p[2], p[3], d]);
  return res;
}
// Corner cutting: a few passes turn waypoints into a smooth, hand-drawn curve.
const smooth = (P, n = 4) => n ? smooth([P[0], ...P.slice(1).flatMap((q, i) => [.25, .75].map(f => [lerp(P[i][0], q[0], f), lerp(P[i][1], q[1], f)])), P.at(-1)], n - 1) : P;
// A ballpoint line up to fraction f: a slight wander and a faint second pass.
function pen(g, pts, f, seed, width, alpha, u) {
  if (f <= 0 || pts.length < 2) return;
  const end = pts.at(-1)[4] * Math.min(1, f);
  for (const [o, a, k] of [[0, alpha, 1], [.6 * u, alpha * .24, .7]]) {
    g.beginPath();
    for (const [x, y, nx, ny, d] of pts) {
      if (d > end) break;
      const m = .9 * u * (Math.sin(d * .045 + seed * 6.3) * .6 + Math.sin(d * .11 + seed * 2.1) * .4) + o;
      d ? g.lineTo(x + nx * m, y + ny * m) : g.moveTo(x + nx * m, y + ny * m);
    }
    g.globalAlpha = a; g.lineWidth = width * k; g.stroke();
  }
}

export default function selectionChain(s) {
  const canvas = s.el("canvas", "live-canvas"), g = canvas.getContext("2d");
  canvas.setAttribute("aria-hidden", "true");
  if (!g) { canvas.remove(); throw new Error("The selection chain needs a 2D canvas."); }
  const base = document.createElement("canvas"), bc = base.getContext("2d"), probe = document.createElement("canvas").getContext("2d");
  const live = !s.reduced, css = getComputedStyle(document.documentElement);
  const face = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const SANS = face("--font-body", "sans-serif"), SERIF = face("--font-reading", "serif"), MONO = face("--font-technical", "monospace");
  const HEAVY = /Altera/.test(SANS) ? 800 : 400;
  const F = {serif: (px, w = 400) => `${w} ${px}px ${SERIF}`, sans: px => `${HEAVY} ${px}px ${SANS}`, mono: px => `400 ${px}px ${MONO}`};
  const passes = [], lists = [], drafts = [], arcs = [], bumps = [], prompts = [], widths = new Map();
  let levers = [], L = null, key = "", dirty = true, gone = false, fontsV = 0, frozen = null, fade = null, number = 0;
  let scale = 1, slow = 0, fast = 0, prev = 0, last = 0, drew = false, scroll = null;

  function measure(text, font) {
    const id = `${font}\n${text}`;
    let w = widths.get(id);
    if (w == null) { if (widths.size > 3000) widths.clear(); probe.font = font; w = probe.measureText(text).width; widths.set(id, w); }
    return w;
  }
  if (document.fonts?.load) {
    Promise.all([F.serif(16), F.serif(16, 800), F.sans(16), F.mono(16)].map(f => document.fonts.load(f).catch(() => null))).then(() => {
      if (gone) return;
      fontsV++; widths.clear(); dirty = true;
      if (!live && L) paint(s.now);
    });
  }
  const settledNow = () => { const sheets = s.geometry()?.sheets || []; return sheets.length > 0 && sheets.every(q => q.resting); };

  // Inputs left of the resting papers; the choice and the drafts to their right.
  function plan() {
    const {width: W, height: H} = s.size(), sheets = s.geometry()?.sheets || [];
    let lx = Infinity, rx = -Infinity, ty = Infinity, by = -Infinity;
    for (const q of sheets) {
      const c = Math.cos(q.angle), n = Math.sin(q.angle);
      for (const [a, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const du = a * q.width / 2, dv = z * q.height / 2, x = q.x + c * du - n * dv, y = q.y + n * du + c * dv;
        lx = Math.min(lx, x); rx = Math.max(rx, x); ty = Math.min(ty, y); by = Math.max(by, y);
      }
    }
    if (!(rx > lx)) { lx = W * .3; rx = W * .7; ty = H * .2; by = H * .85; }
    // A tidy stack still claims a sheet's width either side of its centre, so the chain keeps its proportions.
    const sw = Math.max(0, ...sheets.map(q => q.width)), mid = (lx + rx) / 2;
    lx = Math.min(lx, mid - sw); rx = Math.max(rx, mid + sw);
    const wide = W > 700 && Math.min(lx, W - rx) >= 190;
    const u = wide ? clamp(Math.min(lx, W - rx) / 330, .8, 1.15) : clamp(W / 480, .62, 1);
    const pad = wide ? clamp(W * .03, 20, 56) : clamp(W * .05, 14, 40);
    const P = {W, H, u, pad, wide, by, v: (L?.v ?? 0) + 1, settled: settledNow()};
    if (wide) {
      const cy = H / 2, xIn = pad + 128 * u, xD = rx + 24 * u, xR = W - pad, gap = Math.min(34 * u, (H - 160 * u) / 7);
      Object.assign(P, {cy, xIn, xD, xR, xV: xD + clamp((xR - xD) * .3, 44 * u, 80 * u), m0: xIn + 34 * u, m1: xD, c: cy,
        hb: cy - Math.max(64 * u, ty * .5), D: [xD, cy], yT: 66 * u, tally: true, names: true,
        dx0: rx + 20 * u, dTop: cy + 110 * u, dBot: Math.min(by - 4 * u, H - 64 * u), fl: 30 * u});
      P.ins = LEVERS.map((_, k) => [xIn, cy + (k - 3.5) * gap]);
    } else {
      const yIn = ty - clamp(ty * .25, 12 * u, 30 * u), yD = by + clamp((H - by) * .3, 14 * u, 40 * u), gap = Math.min(70 * u, (W - 2 * pad) / 8);
      Object.assign(P, {xR: W - pad, m0: yIn + 26 * u, m1: yD, c: W / 2, hb: W / 2 - pad, D: [W / 2, yD], yT: Math.min(66 * u, yIn - 40 * u),
        tally: yIn - 34 * u > 82 * u, row: H - by >= 100 * u, yRow: yD + 30 * u, names: gap >= 70 * u, dx0: pad, dBot: H - 14 * u});
      if (!P.row) P.dBot += 11 * u;
      P.dTop = P.row ? P.yRow + 24 * u : yD + 10 * u; P.fl = Math.min(30 * u, (P.dBot - P.dTop) / 3);
      P.ins = LEVERS.map((_, k) => [W / 2 + (k - 3.5) * gap, yIn]);
    }
    // A superellipse lens, pinched at the inputs and the single output.
    const half = t => P.hb * Math.max(0, 1 - Math.abs(2 * t - 1) ** K) ** (1 / K);
    P.at = (t, a) => { const m = lerp(P.m0, P.m1, t), q = P.c + a * half(t); return wide ? [m, q] : [q, m]; };
    P.cols = [];
    for (let i = 0; i < C; i++) {
      const m = lerp(P.m0 + 42 * u, P.m1 - 58 * u, i / (C - 1)), t = (m - P.m0) / (P.m1 - P.m0);
      const n = clamp(Math.round(2 * half(t) * .9 / (24 * u)) + 1, 5, 26);
      P.cols.push(Array.from({length: n}, (_, j) => P.at(t, lerp(-.9, .9, j / (n - 1)))));
    }
    L = P; dirty = true;
  }

  function tag(x, text, px, py, align, alpha) {
    const u = L.u, font = F.mono(8.5 * u), w = measure(text, font), left = align === "right" ? px - w - 8 * u : px;
    x.font = font; x.textAlign = "left"; x.lineWidth = .6 * u; x.strokeStyle = x.fillStyle = INK;
    x.globalAlpha = alpha * .7; x.strokeRect(left, py - 9 * u, w + 8 * u, 12.5 * u);
    x.globalAlpha = alpha; x.fillText(text, left + 4 * u, py);
  }
  function stroke(x, pts, alpha, width, dash = []) {
    x.setLineDash(dash.map(v => v * L.u)); x.globalAlpha = alpha; x.lineWidth = width * L.u;
    x.beginPath(); for (const p of pts) x.lineTo(...p); x.stroke(); x.setLineDash([]);
  }
  function ring(x, [px, py], r, fill, alpha, width = .7, colour = INK) {
    x.beginPath(); x.arc(px, py, r * L.u, 0, 6.2832);
    if (fill) { x.globalAlpha = 1; x.fillStyle = fill; x.fill(); }
    x.globalAlpha = alpha; x.lineWidth = width * L.u; x.strokeStyle = colour; x.stroke();
  }

  // The still drawing: grain, lens, every faint connection, construction and labels.
  function build(w, h, R) {
    base.width = w; base.height = h;
    const x = bc, u = L.u, {W, H} = L, T = Math.max(32, Math.round(96 * R)), tile = document.createElement("canvas");
    tile.width = tile.height = T;
    const tx = tile.getContext("2d"), img = tx.createImageData(T, T);
    for (let i = 0, r; i < T * T; i++) if ((r = hash(i, 11)) < .16 || r > .965) img.data.set(r < .5 ? [11, 26, 31, 10 + 200 * r] : [236, 252, 255, 1700 * r - 1610], i * 4);
    tx.putImageData(img, 0, 0);
    x.fillStyle = x.createPattern(tile, "repeat"); x.fillRect(0, 0, w, h);
    const ramp = x.createLinearGradient(0, 0, 0, h);
    [[0, 1], [48 * R / h, 0], [1 - 40 * R / h, 0], [1, 1]].forEach(([o, a]) => ramp.addColorStop(clamp(o, 0, 1), `rgba(0,0,0,${a})`));
    x.globalCompositeOperation = "destination-out"; x.fillStyle = ramp; x.fillRect(0, 0, w, h); x.globalCompositeOperation = "source-over";
    x.setTransform(R, 0, 0, R, 0, 0); x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = INK;
    x.beginPath();
    for (let i = 0; i <= 96; i++) x.lineTo(...L.at((1 - Math.cos(Math.PI * i / 48)) / 2, i <= 48 ? -1 : 1));
    x.closePath(); x.globalAlpha = 1; x.fillStyle = LENS; x.fill();
    x.globalAlpha = .5; x.lineWidth = .8 * u; x.stroke();
    const buckets = [[], [], [], []], link = (a, z, r) => buckets[r < .5 ? 0 : r < .76 ? 1 : r < .91 ? 2 : 3].push(a, z);
    L.ins.forEach((a, k) => L.cols[0].forEach((z, j) => link(a, z, hash(k, j, 99))));
    for (let i = 0; i < C - 1; i++) L.cols[i].forEach((a, j) => L.cols[i + 1].forEach((z, k) => link(a, z, hash(i, j, k))));
    L.cols[C - 1].forEach((a, j) => link(a, L.D, hash(j, 77, 5)));
    x.lineWidth = .5 * u;
    buckets.forEach((list, k) => {
      x.beginPath();
      for (let i = 0; i < list.length; i += 2) { x.moveTo(...list[i]); x.lineTo(...list[i + 1]); }
      x.globalAlpha = [.035, .07, .13, .22][k]; x.stroke();
    });
    const dash = [14, 3, 1.5, 3], cross = (cx, cy) => {
      stroke(x, [[cx - 4 * u, cy], [cx + 4 * u, cy]], .5, .6); stroke(x, [[cx, cy - 4 * u], [cx, cy + 4 * u]], .5, .6);
    };
    x.setLineDash([4 * u, 4 * u]); x.globalAlpha = .35; x.lineWidth = .6 * u; x.beginPath();
    x.ellipse(...L.at(.5, 0), ...(L.wide ? [(L.m1 - L.m0) / 2, L.hb] : [L.hb, (L.m1 - L.m0) / 2]), 0, 0, 6.2832);
    x.stroke(); x.setLineDash([]);
    if (L.wide) {
      const top = 20 * u, bot = H - 14 * u, x0 = L.pad * .4, x1 = W - L.pad * .4;
      stroke(x, [[x0, top], [x1, top]], .32, .6); stroke(x, [[x0, bot], [x1, bot]], .32, .6);
      for (const xv of [L.xIn, L.xD, L.xV]) { stroke(x, [[xv, top], [xv, bot]], .16, .6, dash); cross(xv, top); cross(xv, bot); }
      stroke(x, [[L.pad, L.cy], [L.xR, L.cy]], .18, .6, dash);
      stroke(x, [L.ins[0], L.D], .3, .6, [5, 4]); stroke(x, [L.ins[7], L.D], .3, .6, [5, 4]);
    } else stroke(x, [[L.c, L.m0 - 30 * u], [L.c, L.m1 + 20 * u]], .18, .6, dash);
    for (const p of [L.at(0, 0), L.at(.5, -1), L.at(.5, 1)]) ring(x, p, 4, BG, .6, .6);
    for (const col of L.cols) for (const p of col) ring(x, p, 2.3, FILL, .7);
    L.ins.forEach((p, k) => ring(x, p, 3.4, k === 7 ? PEN : BG, .9, .8, k === 7 ? PEN : INK));
    ring(x, L.D, 10, null, .5, .6);
    x.globalAlpha = 1; x.fillStyle = INK; x.beginPath(); x.arc(...L.D, 5 * u, 0, 6.2832); x.fill();
    x.textBaseline = "alphabetic";
    if (L.names) L.ins.forEach(([px, py], k) => {
      x.globalAlpha = 1; x.fillStyle = k === 7 ? PEN : INK;
      if (L.wide) { x.font = F.serif(13 * u); x.textAlign = "right"; x.fillText(LEVERS[k][0], px - 12 * u, py + 4.2 * u); }
      else { x.font = F.serif(11 * u); x.textAlign = "center"; x.fillText(LEVERS[k][0], px, py - 10 * u); }
    });
    x.font = F.mono(8.5 * u); x.fillStyle = INK; x.globalAlpha = .75;
    [0, 1, 2, 9, 10, 11].forEach(i => {
      const [px, py] = L.cols[i][0], text = `L${String(i < 3 ? i + 1 : 85 + i).padStart(2, "0")}`;
      if (L.wide) { x.textAlign = "center"; x.fillText(text, px, py - 8 * u); }
      else { x.textAlign = "right"; x.fillText(text, px - 8 * u, py + 3 * u); }
    });
    if (L.wide) {
      const y = L.cy - L.hb - 16 * u, a = L.cols[0][0][0], z = L.cols[C - 1][0][0], label = "96 layers", m = (a + z) / 2;
      const lw = measure(label, F.mono(8.5 * u)) / 2 + 6 * u;
      for (const pts of [[[a, y], [m - lw, y]], [[m + lw, y], [z, y]], [[a, y - 4 * u], [a, y + 4 * u]], [[z, y - 4 * u], [z, y + 4 * u]]]) stroke(x, pts, .5, .6);
      x.globalAlpha = .8; x.textAlign = "center"; x.fillText(label, m, y + 3 * u);
      tag(x, "next token · 1 of 50,257", L.xV + 8 * u, L.cy - 96 * u, "left", .9);
      tag(x, "drafts", L.dx0, L.dTop - 12 * u, "left", .9);
    }
    x.globalAlpha = 1;
  }

  // Slow frames lower the resolution; all state is a function of the clock.
  function paint(now) {
    if (gone) return;
    const time = performance.now(), gap = time - prev;
    prev = time;
    if (drew) {
      if (gap > 50) { fast = 0; if (++slow >= 6) { scale = Math.max(.5, scale * .85); slow = 0; } }
      else if (gap < 40) { slow = 0; if (++fast >= 600 && scale < 1) { scale = Math.min(1, scale / .85); fast = 0; } }
    }
    drew = false;
    if (live && !dirty && time - last < 31) return;
    const {width: W, height: H, ratio} = s.size();
    if (!L || L.W !== W || L.H !== H || !L.settled && settledNow()) plan();
    const w = Math.max(1, Math.round(W * ratio * scale)), h = Math.max(1, Math.round(H * ratio * scale)), R = w / Math.max(1, W);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const id = `${w}x${h}:${fontsV}:${L.v}`;
    if (id !== key) { build(w, h, R); key = id; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.drawImage(base, 0, 0);
    g.setTransform(R, 0, 0, R, 0, 0); g.lineCap = g.lineJoin = "round"; g.textBaseline = "alphabetic";
    const t = live ? now : frozen ?? now, A = fade == null ? 1 : 1 - ease((t - fade) / 1300);
    if (A > 0) {
      drawPasses(t, A);
      if (L.wide) drawLevers(t, A);
      drawLists(t, A);
      if (L.tally) drawTallies(t, A);
      drawDrafts(t, A);
      if (L.wide) drawArcs(t, A);
    }
    dirty = false; last = time; drew = true;
  }

  function chosen(c, p) {
    const N = L.cols[c].length, i = Math.round(p.r * (N - 1));
    return (p.n === 2 ? [i, i < N - 1 ? i + 1 : i - 1] : [i - 1, i, i + 1]).filter(j => j >= 0 && j < N);
  }
  // One forward pass: a front sweeps the layers and near rivals fall away.
  function drawPasses(t, A) {
    const u = L.u, seg = (a, z, f) => { g.moveTo(...a); g.lineTo(lerp(a[0], z[0], f), lerp(a[1], z[1], f)); };
    for (const p of passes) {
      const age = t - p.t0, a = A * (age < 2000 ? 1 : age < 6000 ? lerp(1, .18, (age - 2000) / 4000) : lerp(.18, 0, (age - 6000) / 3000));
      if (age < 0 || a <= 0) continue;
      const front = age / SW * (C + 1);
      let from = null;
      for (let st = 0; st <= C && front > st; st++) {
        const f = Math.min(1, front - st), keep = st < C ? chosen(st, p.cols[st]) : [], to = st < C ? keep.map(j => L.cols[st][j]) : [L.D];
        g.lineWidth = .9 * u;
        if (!st) for (const k of p.ins) {
          const blue = k === 7 || levers[k].some(e => e.pen && e.t <= p.t0);
          g.strokeStyle = blue ? PEN : INK; g.globalAlpha = a * (blue ? .95 : .6); g.beginPath();
          for (const z of to) seg(L.ins[k], z, f);
          g.stroke();
        } else {
          g.strokeStyle = INK; g.globalAlpha = a * .85; g.beginPath();
          for (const q of from) for (const z of to) seg(q, z, f);
          g.stroke();
          if (st < C) {
            const col = L.cols[st], rej = p.cols[st].rej.map(r => Math.round(r * (col.length - 1))).filter(j => !keep.includes(j));
            g.setLineDash([2 * u, 3 * u]); g.globalAlpha = a * .4; g.beginPath();
            for (const j of rej) seg(from[0], col[j], f);
            g.stroke(); g.setLineDash([]);
            if (f >= 1) for (const j of rej) {
              const [x, y] = col[j];
              g.globalAlpha = a * .8; g.lineWidth = .7 * u; g.beginPath(); g.arc(x, y, 3.2 * u, 0, 6.2832);
              g.moveTo(x - 4.5 * u, y + 4.5 * u); g.lineTo(x + 4.5 * u, y - 4.5 * u); g.stroke();
            }
          }
        }
        if (f >= 1 && st < C) { g.fillStyle = INK; g.globalAlpha = a; for (const [x, y] of to) { g.beginPath(); g.arc(x, y, 2.6 * u, 0, 6.2832); g.fill(); } }
        from = to;
      }
    }
  }
  // A changed input: the old value struck and slid aside, the new one written in.
  function drawLevers(t, A) {
    const u = L.u, right = L.xIn - 12 * u, font = F.mono(9.5 * u);
    g.font = font; g.textAlign = "right";
    levers.forEach((list, k) => {
      const y = L.ins[k][1] + 16 * u, hue = e => k === 7 || e.pen ? PEN : INK;
      let ci = 0;
      for (let j = 1; j < list.length; j++) if (list[j].t <= t) ci = j;
      const cur = list[ci];
      g.fillStyle = hue(cur); g.globalAlpha = A * (ci || k === 7 ? 1 : .72);
      g.fillText(ci ? cur.v.slice(0, clamp(Math.floor((t - cur.t - 400) / 45), 0, cur.v.length)) : cur.v, right, y);
      if (!ci) return;
      const old = list[ci - 1], ow = measure(old.v, font), x1 = right - (measure(cur.v, font) + 8 * u) * ease((t - cur.t - 260) / 300);
      if (ci > 1) { g.fillStyle = hue(list[ci - 2]); g.globalAlpha = A * .5 * (1 - ease((t - cur.t) / 300)); g.fillText(list[ci - 2].v, right - ow - 8 * u, y); }
      g.fillStyle = hue(old); g.globalAlpha = A * .5; g.fillText(old.v, x1, y);
      g.strokeStyle = hue(cur); stroke(g, [[x1 - ow - 2 * u, y - 3.2 * u], [x1 - ow - 2 * u + (ow + 4 * u) * clamp((t - cur.t) / 260, 0, 1), y - 3.6 * u]], A * .9, 1);
    });
  }
  function curve(p0, p1, p2, p3, f) {
    g.beginPath(); g.moveTo(...p0);
    for (let i = 1; i <= 18; i++) {
      const v = f * i / 18, r = 1 - v, a = r * r * r, b = 3 * r * r * v, c = 3 * r * v * v, d = v * v * v;
      g.lineTo(a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]);
    }
    g.stroke();
  }
  const prob = p => p < .01 ? "<.01" : p.toFixed(2).slice(1);
  function drawLists(t, A) {
    const shown = lists.filter(l => t >= l.t0 + SW);
    if (!shown.length || !L.wide && !L.row) return;
    const cur = shown.at(-1), k = clamp((t - cur.t0 - SW) / 200, 0, 1), f = l => A * (1 - .6 * ease((t - l.t0 - CHOOSE - 2600) / 800));
    if (shown.length > 1 && k < 1) drawList(shown.at(-2), t, f(shown.at(-2)) * (1 - k));
    drawList(cur, t, f(cur));
  }
  // The next token: rivals sized by probability, the top-p cut, the unsaid tail.
  function drawList(l, t, a) {
    const u = L.u, wide = L.wide, [dx, dy] = L.D, grow = out((t - l.t0 - SW) / 260), fi = ease((t - l.t0 - SW - 260) / 160), q = ease((t - l.t0 - CHOOSE) / 220);
    const n = l.rows.length, pf = F.mono(9.5 * u), slot = (L.W - 2 * L.pad) / (n + 1), lx = L.xV + 12 * u;
    const sizes = l.rows.map(r => wide ? (12 + 15 * Math.sqrt(r.p)) * u : 12 * u), hs = sizes.map(z => Math.max(20 * u, z + 8 * u));
    let y = wide ? L.cy - (hs.reduce((m, h) => m + h, 0) + 20 * u) / 2 : 0;
    l.rows.forEach((r, j) => {
      const px = wide ? L.xV : L.pad + slot * (j + .5), py = wide ? y + hs[j] / 2 : L.yRow, pick = r.chosen && q > 0;
      let ra = a * (r.ghost ? .38 : 1) * (r.chosen ? 1 : lerp(1, .45, q)), weight = wide && r.p >= .25 ? 800 : 400;
      if (wide && j && r.ghost && !l.rows[j - 1].ghost) {
        g.strokeStyle = g.fillStyle = INK; stroke(g, [[px - 8 * u, y], [L.xR, y]], a * .45 * grow, .6, [3, 3]);
        g.font = F.mono(7.5 * u); g.textAlign = "right"; g.fillText("top-p .80", px - 12 * u, y + 2.5 * u);
      }
      y += hs[j];
      g.strokeStyle = INK; g.globalAlpha = ra; g.lineWidth = (pick ? lerp(.7, 1.6, q) : .7) * u;
      if (wide) curve([dx + 5 * u, dy], [lerp(dx, px, .55), dy], [lerp(dx, px, .45), py], [px, py], grow);
      else curve([dx, dy + 5 * u], [dx, lerp(dy, py, .6)], [px, lerp(dy, py, .4)], [px, py], grow);
      if (grow < 1) return;
      g.globalAlpha = ra *= fi;
      g.beginPath(); g.arc(px, py, 2.4 * u, 0, 6.2832); g.fillStyle = pick ? INK : BG; g.fill(); g.lineWidth = .8 * u; g.stroke();
      if (pick) { g.beginPath(); g.arc(px, py, 5.5 * u * q, 0, 6.2832); g.stroke(); }
      const room = wide ? L.xR - measure(prob(r.p), pf) - 10 * u - lx : slot - 6 * u;
      let size = sizes[j], font = F.serif(size, weight), tw = measure(r.w, font);
      if (tw > room) { size *= room / tw; font = F.serif(size, weight); tw = room; }
      const x0 = wide ? lx : px - tw / 2, yb = wide ? py + size * .3 : py + 16 * u;
      g.font = font; g.textAlign = "left"; g.fillStyle = INK; g.fillText(r.w, x0, yb);
      if (wide) { g.font = pf; g.textAlign = "right"; g.globalAlpha = ra * .8; g.fillText(prob(r.p), L.xR, py + 3.5 * u); }
      if (!r.chosen && q > 0) stroke(g, [[x0 - 2 * u, yb - size * .26], [x0 - 2 * u + (tw + 4 * u) * q, yb - size * .26]], ra, .7);
    });
    g.fillStyle = INK; g.globalAlpha = a * .55 * grow; g.font = F.mono((wide ? 9 : 8) * u);
    g.textAlign = wide ? "left" : "center";
    if (wide) g.fillText(`… ${fmt(VOCAB - n)} more`, lx, y + 13 * u);
    else g.fillText(`+${fmt(VOCAB - n)}`, L.pad + slot * (n + .5), L.yRow + 4 * u);
  }
  function drawTallies(t, A) {
    const u = L.u, y = L.yT, pf = F.sans(30 * u);
    g.textAlign = "right"; g.fillStyle = INK; g.globalAlpha = A; g.font = F.sans(40 * u);
    g.fillText(fmt(bumps.reduce((m, b) => m + 50256 * out((t - b) / 450), 0)), L.xR, y);
    tag(g, "rejected by the model", L.xR, y + 18 * u, "right", A * .9);
    let x = L.pad;
    for (const p of prompts) {
      const text = String(p.n), w = measure(text, pf), f = ease((t - p.t) / 300), s0 = p.struck <= t;
      g.font = pf; g.textAlign = "left"; g.fillStyle = INK; g.globalAlpha = A * f * (s0 ? .45 : 1); g.fillText(text, x, y);
      g.strokeStyle = PEN; g.lineWidth = 1.4 * u; g.globalAlpha = A; g.beginPath();
      if (s0) { g.moveTo(x - 2 * u, y - 8 * u); g.lineTo(x - 2 * u + (w + 4 * u) * clamp((t - p.struck) / 260, 0, 1), y - 12 * u); }
      if (p.kept <= t) { g.moveTo(x, y + 6 * u); g.lineTo(x + w * clamp((t - p.kept) / 400, 0, 1), y + 5 * u); }
      g.stroke(); x += w + 14 * u;
    }
    tag(g, "prompt", L.pad, y + 18 * u, "left", A * .9);
  }
  function wrap(d, font, width) {
    const id = `${d.words.length}:${font}:${width}:${fontsV}`;
    if (d.id !== id) {
      let x = 0;
      d.id = id; d.lines = [[]];
      for (const w of d.words) {
        const ww = measure(w.w, font);
        if (x && x + ww > width) { d.lines.push([]); x = 0; }
        d.lines.at(-1).push({...w, x, ww}); x += ww + measure(" ", font);
      }
    }
    return d.lines;
  }
  function core(d, t, cx, cy, rx, ry, a) {
    if (!(d.keptAt <= t)) return;
    const e = out((t - d.keptAt) / 500);
    g.beginPath(); g.ellipse(cx, cy, rx * e, ry * e, -.04, 0, 6.2832);
    g.fillStyle = CORE; g.globalAlpha = a * .92; g.fill(); g.strokeStyle = INK; g.lineWidth = .7 * L.u; g.globalAlpha = a; g.stroke();
    const u = L.u, ox = cx + rx * .8, oy = cy - ry * .85;
    g.strokeStyle = PEN; pen(g, resample([[ox - 7 * u, oy], [ox - 2 * u, oy + 6 * u], [ox + 10 * u, oy - 10 * u]], 2), (t - d.keptAt - 500) / 400, .3, 1.6 * u, a, u);
  }
  // Drafts stay on the page, struck or kept, scrolling like paper through a carriage.
  function drawDrafts(t, A) {
    const u = L.u, lh = 19 * u, width = L.xR - L.dx0 - 4 * u, nf = F.mono(10 * u), nt = L.wide || L.row;
    const blocks = drafts.map(d => {
      const font = F.serif(14 * u, d.keptAt <= t ? 800 : 400), lines = wrap(d, font, width);
      return {d, font, lines, h: lines.length * lh + (d.note && nt ? 16 * u : 0) + 14 * u};
    }), total = blocks.reduce((m, b) => m + b.h, 0), at = q => lerp(q.from, q.to, ease((t - q.t) / 420));
    if (live && (!scroll || scroll.to !== total)) scroll = {from: scroll ? at(scroll) : total, to: total, t};
    let y = L.dBot - (live ? at(scroll) : total);
    for (const {d, font, lines, h} of blocks) {
      const x0 = L.dx0, alpha = yb => A * clamp((yb - L.dTop - 4 * u) / L.fl, 0, 1), last = y + lines.length * lh - 4 * u;
      const mw = Math.max(...lines.map(l => l.length ? l.at(-1).x + l.at(-1).ww : 0));
      core(d, t, x0 + mw / 2, y + lines.length * lh / 2 + 2 * u, mw / 2 + 16 * u, lines.length * lh / 2 + 10 * u, alpha(last));
      lines.forEach((line, k) => {
        const yb = y + (k + 1) * lh - 4 * u, a = alpha(yb);
        if (a <= 0 || !line.length) return;
        g.font = font; g.textAlign = "left"; g.fillStyle = INK;
        for (const w of line) { g.globalAlpha = a * ease((t - w.t) / 180); g.fillText(w.w, x0 + w.x, yb); }
        const f = clamp((t - d.rejectAt - k * 260) / 260, 0, 1), lw = line.at(-1).x + line.at(-1).ww + 4 * u;
        if (f > 0) { g.strokeStyle = PEN; stroke(g, [[x0 - 2 * u, yb - 4 * u], [x0 - 2 * u + lw * f, yb - 4.5 * u - u * f]], a, 1.1); }
      });
      if (d.note && nt) {
        const n = clamp(Math.floor((t - d.noteAt) / 38), 0, d.note.length), yb = last + 16 * u;
        g.font = nf; g.textAlign = "left"; g.fillStyle = PEN; g.globalAlpha = alpha(yb); g.fillText(d.note.slice(0, n), x0, yb);
        d.noteEnd = [x0 + measure(d.note, nf) + 6 * u, yb - 3.5 * u];
      }
      y += h;
    }
  }
  // Each miss goes back to the person, around the papers, to the inputs they change.
  function drawArcs(t, A) {
    const {u, W, H, pad} = L;
    for (const a of arcs) {
      const S = a.d.noteEnd, id = `${L.v}:${Math.round(S?.[1])}`;
      if (!S || t < a.t) continue;
      if (a.id !== id) {
        const xr = W - pad * .5, xl = pad * .45, yA = Math.min(Math.max(L.by + 14 * u, S[1] + 24 * u), H - 24 * u);
        const T = [xl + 16 * u, EDITS[a.i].reduce((m, [k]) => m + L.ins[k][1] / 2, 10 * u)];
        a.id = id; a.pts = resample(smooth([S, [xr, S[1] + 12 * u], [xr - 24 * u, yA], [W / 2, yA + 4 * u], [xl + 40 * u, yA - 6 * u], [xl, (yA + T[1]) / 2], [xl, T[1] + 6 * u], T]
          .map((p, j) => j % 7 ? p.map((v, e) => v + (hash(a.i, j, e + 3) - .5) * 16 * u) : p)));
      }
      const al = A * (a.dim == null ? 1 : lerp(1, .25, ease((t - a.dim) / 800))), h = clamp((t - a.t - 1500) / 160, 0, 1);
      g.strokeStyle = PEN; pen(g, a.pts, (t - a.t) / 1500, a.seed, 1.2 * u, al, u);
      if (h > 0) {
        const [x, y] = a.pts.at(-1), [px, py] = a.pts.at(-6), r = Math.atan2(y - py, x - px);
        g.globalAlpha = al; g.lineWidth = 1.2 * u; g.beginPath();
        for (const q of [-.45, .45]) { g.moveTo(x, y); g.lineTo(x - Math.cos(r + q) * 9 * u * h, y - Math.sin(r + q) * 9 * u * h); }
        g.stroke();
      }
    }
  }

  function candidates(token, kind) {
    const words = [token.w, ...token.alt], p = kind < 2 ? s.between(.46, .72) : kind < 3 ? s.between(.3, .5) : s.between(.2, .38);
    while (words.length < 5) { const w = s.pick(kind < 2 ? CLICHE : POOL); if (!words.includes(w)) words.push(w); }
    const rest = (1 - p) * s.between(.55, .8), rows = words.slice(0, 5).map((w, j) => ({w, p: j ? rest * .44 * .56 ** (j - 1) / .9 : p, chosen: !j}));
    if (kind > 2 && s.random() < .5) rows[1].p = p + s.between(.03, .1);
    const sum = rows.reduce((m, r) => m + r.p, 0);
    let c = 0;
    if (sum > .97) for (const r of rows) r.p *= .97 / sum;
    rows.sort((a, b) => b.p - a.p);
    for (const r of rows) { r.ghost = c >= .8 && !r.chosen; c += r.p; }
    return {t0: s.now, rows};
  }
  function route() {
    const e = s.random(), edge = e < .7 ? s.between(0, .12) : e < .85 ? s.between(.88, 1) : s.between(.4, .6), start = s.random();
    const cols = Array.from({length: C}, (_, c) => {
      const r = clamp(lerp(c < C - 1 ? start : .45, edge, Math.sin(Math.PI * (c + .5) / C) ** .6) + s.between(-.04, .04), 0, 1);
      return {r, n: s.random() < .5 ? 2 : 3, rej: [r + s.between(.12, .3), r - s.between(.12, .3)].map(v => clamp(v, 0, 1))};
    });
    return {t0: s.now, cols, ins: LEVERS.map((_, k) => k).filter(k => k > 6 || levers[k].length > 1 || s.random() < .4)};
  }
  function* step(d, token, kind) {
    passes.push(route()); lists.push(candidates(token, kind));
    if (passes.length > 8) passes.shift();
    if (lists.length > 2) lists.shift();
    yield CHOOSE;
    if (!d.words.length) for (const a of arcs) a.dim ??= s.now;
    d.words.push({w: token.w, t: s.now}); bumps.push(s.now);
    yield STEP - CHOOSE;
  }
  function* reject(d, i) {
    yield 500; d.rejectAt = s.now; yield 700;
    d.note = NOTES[i]; d.noteAt = s.now; yield d.note.length * 38 + 300;
    arcs.push({d, i, t: s.now, seed: s.random()}); yield 1700;
    EDITS[i].forEach(([k, v], j) => levers[k].push({v, t: s.now + j * 220, pen: true})); yield 1100;
    levers[6].push({v: `${i + 2} passes`, t: s.now}); prompts.at(-1).struck = s.now; yield 260;
    prompts.push({n: ++number, t: s.now}); yield 900;
  }
  function* keep(d) {
    yield 400; d.keptAt = s.now; prompts.at(-1).kept = s.now + 500; yield 1400;
    if (!live) { frozen = s.now; s.rest(); }
    yield 9000; fade = s.now; yield 1400;
  }
  // Each prompt: two drafts of slop, a near miss, then a line worth keeping.
  function* chain() {
    let k = Math.floor(s.random() * PAIRS.length), a = 2 * k;
    number = 45 + Math.floor(s.random() * 3);
    for (;;) {
      reset(); prompts.push({n: ++number, t: s.now});
      const texts = [SLOP[a++ % SLOP.length], SLOP[a++ % SLOP.length], ...PAIRS[k++ % PAIRS.length]].map(parse);
      for (let i = 0; i < 4; i++) {
        const d = {i, words: []};
        drafts.push(d);
        for (const token of texts[i]) yield* step(d, token, i);
        yield* i < 3 ? reject(d, i) : keep(d);
      }
    }
  }
  function reset() {
    for (const list of [passes, lists, drafts, arcs, bumps, prompts]) list.length = 0;
    levers = LEVERS.map(([, v]) => [{v, t: -1e9}]); fade = scroll = null;
  }

  reset(); plan(); s.spawn(chain); s.frame(paint); s.on("resize", () => { dirty = true; });
  return {prefill: 20000, snapshot: 120000, dispose() { gone = true; canvas.remove(); }};
}
