// The painted window: a small WebGL2 renderer for the endless glen.
import { CHUNK, LANE_HALF, PALETTE, VERT_FLOATS, SEA_Y, CLIFF, STATIONS, STUDY, rng } from "./land.js";

export const MESH = { BALL: 0, LUMP: 1, BOX: 2, CYL: 3, CONE: 4, ROOF: 5, TORUS: 6, HEX: 7, TUFT: 8, BLOOM: 9 };
export const MESHES = 10;
// The finest things (grass, flower heads) are many and low: they cast no shadow of their own.
const FINE = MESH.TUFT;
export const MAT = { MATTE: 0, LEAF: 1, WOOL: 2, STONE: 3, GLOW: 4, PUFF: 5, GLASS: 6 };
export const PART_FLOATS = 20;
export const GLOW_FLOATS = 8;
const OUTDOOR_SETS = ["static", "dynamic"], INDOOR_SETS = ["interior", "dynamic"];
const STUDY_AT = new Float32Array([STUDY.x, STUDY.z, 0, 0, ...STUDY.walk]);
const AREAS = new Float32Array(STATIONS.flatMap((st, i) => [st.x, st.z, i, Math.atan2(Math.sin(st.yaw), Math.abs(Math.cos(st.yaw)))]));
// How far each house's own ground runs, for the looks that set it apart: from the house towards its landmark (the
// light, the loch, the canal, the sea), and how wide around that line.
const REACH = new Float32Array(STATIONS.flatMap(st => {
  const m = st.tower ?? (st.loch && [st.loch.x, st.loch.z]) ?? (st.canal && [(st.canal.x0 + st.canal.x1) / 2, (st.canal.z0 + st.canal.z1) / 2]) ?? st.sea ?? [st.x, st.z];
  const k = st.sea ? 0.6 : 1;
  return [st.x + (m[0] - st.x) * k, st.z + (m[1] - st.z) * k, st.tower ? 16 : 19, 0];
}));
// Each house's own light, as a grade: a tint for its shadows and saturation, a tint for its lights and contrast.
const TONES = {
  garden: [0.94, 1.02, 0.93, 1.14, 1.04, 1.03, 0.93, 1.03], manor: [0.9, 0.86, 0.9, 0.94, 1.1, 1.0, 0.86, 1.1],
  lighthouse: [0.85, 0.95, 1.07, 0.86, 0.97, 1.02, 1.06, 1.12], smithy: [0.88, 0.93, 1.03, 1.04, 1.12, 0.98, 0.84, 1.1],
  press: [0.97, 0.9, 0.85, 0.9, 1.08, 1.0, 0.88, 1.05], estate: [0.98, 0.94, 0.85, 1.06, 1.1, 1.04, 0.85, 1.05],
  observatory: [0.86, 0.96, 1.1, 1.14, 1.02, 1.02, 0.99, 1.08], tearoom: [1.03, 0.95, 1.0, 0.98, 1.05, 1.0, 0.98, 0.94],
  painter: [0.96, 0.93, 1.07, 0.86, 1.02, 1.0, 1.05, 0.9], curio: [1.0, 0.93, 0.84, 1.08, 1.08, 1.03, 0.88, 1.04],
  camp: [0.98, 0.9, 0.96, 1.08, 1.1, 1.0, 0.84, 1.05],
};
const TONE = new Float32Array(STATIONS.flatMap(st => TONES[st.id] ?? [1, 1, 1, 1, 1, 1, 1, 1]));
// The looks a visitor can ask for with ?look=: the plain one paints straight onto the page; the others paint into a
// hidden sheet first and finish it in one pass.
export const LOOKS = ["paper", "diorama", "golden", "storybook"];
const FOV = (30 * Math.PI) / 180, PITCH = (48 * Math.PI) / 180, TAN = Math.tan(FOV / 2);

// ---- small vector helpers -------------------------------------------------
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function pack(pos, nrm, faces) {
  const data = new Float32Array(pos.length * 6);
  pos.forEach((p, i) => { data.set(p, i * 6); data.set(nrm[i], i * 6 + 3); });
  return { data, index: new Uint16Array(faces.flat()) };
}
function smooth(pos, faces) {
  const acc = pos.map(() => [0, 0, 0]);
  for (const [a, b, c] of faces) {
    const n = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const k of [a, b, c]) for (let j = 0; j < 3; j++) acc[k][j] += n[j];
  }
  return acc.map(norm);
}

// ---- meshes: unit-sized, +y up, +z forward ----------------------------------
function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const cache = new Map();
    const mid = (a, b) => {
      const k = Math.min(a, b) * 65536 + Math.max(a, b);
      if (!cache.has(k)) { cache.set(k, v.length); v.push(norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])); }
      return cache.get(k);
    };
    f = f.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  return { v, f };
}
function ball() { const { v, f } = icosphere(2); return pack(v, v, f); }
function lump() {
  const { v, f } = icosphere(2);
  const p = v.map(([x, y, z]) => {
    const r = 1 + 0.11 * Math.sin(3.1 * x + 1.3) * Math.sin(2.7 * y + 0.4) * Math.sin(3.3 * z + 2.1) * 2.2
      + 0.05 * Math.sin(7.1 * x + 2.2 * y) * Math.cos(6.3 * z - 1.1 * y);
    return [x * r, y * r, z * r];
  });
  return pack(p, smooth(p, f), f);
}
function box() {
  const C = [-1, -0.94, -0.8, 0, 0.8, 0.94, 1], R = 0.2, pos = [], nrm = [], faces = [], n = C.length;
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const base = pos.length;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p = [0, 0, 0];
      p[axis] = s; p[(axis + 1) % 3] = C[i]; p[(axis + 2) % 3] = C[j];
      const inner = p.map(c => Math.max(-1 + R, Math.min(1 - R, c))), d = norm(sub(p, inner));
      pos.push(inner.map((c, k) => (c + d[k] * R) * 0.5)); nrm.push(d);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = base + j * n + i, b = a + 1, c = a + n, d = c + 1;
      faces.push(s > 0 ? [a, b, d] : [a, d, b], s > 0 ? [a, d, c] : [a, c, d]);
    }
  }
  return pack(pos, nrm, faces);
}
function lathe(profile, seg = 14) { // profile: [radius, y, nr, ny]; base at y=0
  const pos = [], nrm = [], faces = [];
  for (let k = 0; k <= seg; k++) {
    const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const [r, y, nr, ny] of profile) { pos.push([c * r, y, s * r]); nrm.push(norm([c * nr, ny, s * nr])); }
  }
  const m = profile.length;
  for (let k = 0; k < seg; k++) for (let i = 0; i < m - 1; i++) {
    const a = k * m + i, b = a + 1, c = a + m, d = c + 1;
    faces.push([a, c, b], [b, c, d]);
  }
  return pack(pos, nrm, faces);
}
const cyl = () => lathe([[0, 0, 0, -1], [0.5, 0, 0, -1], [0.5, 0, 1, 0], [0.5, 1, 1, 0], [0.5, 1, 0, 1], [0, 1, 0, 1]]);
const cone = () => lathe([[0, 0, 0, -1], [0.5, 0, 0, -1], [0.5, 0, 1, 0.5], [0.001, 1, 1, 0.5]]);
function roof() {
  const L = [0.5, 0], T = [0, 1], Rr = [-0.5, 0], pos = [], nrm = [], faces = [];
  const quad = (a, b, c, d, n) => { const i = pos.length; pos.push(a, b, c, d); nrm.push(n, n, n, n); faces.push([i, i + 1, i + 2], [i, i + 2, i + 3]); };
  const sl = norm([1, 0.5, 0]), sr = norm([-1, 0.5, 0]);
  quad([L[0], L[1], -0.5], [T[0], T[1], -0.5], [T[0], T[1], 0.5], [L[0], L[1], 0.5], sl);
  quad([Rr[0], Rr[1], 0.5], [T[0], T[1], 0.5], [T[0], T[1], -0.5], [Rr[0], Rr[1], -0.5], sr);
  quad([L[0], 0, -0.5], [L[0], 0, 0.5], [Rr[0], 0, 0.5], [Rr[0], 0, -0.5], [0, -1, 0]);
  for (const z of [-0.5, 0.5]) { const i = pos.length; pos.push([L[0], 0, z], [T[0], T[1], z], [Rr[0], 0, z]); nrm.push([0, 0, z * 2], [0, 0, z * 2], [0, 0, z * 2]); faces.push([i, i + 1, i + 2]); }
  return pack(pos, nrm, faces);
}
function torus(R = 0.5, r = 0.08, seg = 18, side = 6) {
  const pos = [], nrm = [], faces = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= side; j++) {
    const a = (i / seg) * Math.PI * 2, b = (j / side) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    pos.push([ca * (R + r * Math.cos(b)), sa * (R + r * Math.cos(b)), r * Math.sin(b)]);
    nrm.push([ca * Math.cos(b), sa * Math.cos(b), Math.sin(b)]);
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < side; j++) {
    const a = i * (side + 1) + j, b = a + 1, c = a + side + 1, d = c + 1;
    faces.push([a, c, b], [b, c, d]);
  }
  return pack(pos, nrm, faces);
}
// A six-sided prism with flat faces, a unit across its corners and a unit tall: a basalt column.
function hexPrism() {
  const pos = [], nrm = [], faces = [];
  const c = k => { const a = (k / 6) * Math.PI * 2; return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; };
  for (let k = 0; k < 6; k++) {
    const [x0, z0] = c(k), [x1, z1] = c(k + 1), n = norm([x0 + x1, 0, z0 + z1]), i = pos.length;
    pos.push([x0, 0, z0], [x1, 0, z1], [x1, 1, z1], [x0, 1, z0]); nrm.push(n, n, n, n);
    faces.push([i, i + 1, i + 3], [i + 3, i + 1, i + 2]);
  }
  for (const y of [0, 1]) {
    const i = pos.length, n = [0, y ? 1 : -1, 0];
    pos.push([0, y, 0]); nrm.push(n);
    for (let k = 0; k < 6; k++) { const [x, z] = c(k); pos.push([x, y, z]); nrm.push(n); }
    for (let k = 0; k < 6; k++) faces.push(y ? [i + 1 + k, i + 1 + (k + 1) % 6, i] : [i + 1 + k, i, i + 1 + (k + 1) % 6]);
  }
  return pack(pos, nrm, faces);
}
// A tuft of grass: blades from one root, each tapering and arching outwards, a unit tall and about a unit across.
// Lit as if from above whichever side is seen, the way a painter would.
function tuft(n = 9) {
  const pos = [], nrm = [], faces = [];
  for (let b = 0; b < n; b++) {
    const a = (b / n) * Math.PI * 2 + (b % 2) * 0.45, ca = Math.cos(a), sa = Math.sin(a);
    const tall = 0.62 + (0.38 * ((b * 5) % 7)) / 6, lean = 0.2 + (0.22 * ((b * 3) % 5)) / 4, r0 = 0.04 + 0.06 * (b % 3), w0 = 0.26;
    const nb = norm([ca * 0.6, 1, sa * 0.6]), i0 = pos.length;
    for (let i = 0; i < 3; i++) {
      const t = i / 3, out = r0 + lean * t * t, y = tall * t * (1 - 0.18 * t), w = w0 * (1 - t * 0.85) * 0.5;
      pos.push([ca * out - sa * w, y, sa * out + ca * w], [ca * out + sa * w, y, sa * out - ca * w]);
      nrm.push(nb, nb);
    }
    pos.push([ca * (r0 + lean), tall * 0.82, sa * (r0 + lean)]); nrm.push(nb);
    for (let i = 0; i < 2; i++) { const a0 = i0 + i * 2; faces.push([a0, a0 + 1, a0 + 3], [a0, a0 + 3, a0 + 2]); }
    faces.push([i0 + 4, i0 + 5, i0 + 6]);
  }
  return pack(pos, nrm, faces);
}
// A flower head: six petals about a raised eye, a unit across and cupped a little; stretch it tall for a lily.
function bloom(n = 6) {
  const pos = [[0, 0.09, 0]], nrm = [[0, 1, 0]], faces = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pos.push([Math.cos(a) * 0.1, 0.04, Math.sin(a) * 0.1]); nrm.push(norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3])); }
  for (let k = 0; k < n; k++) faces.push([0, 1 + ((k + 1) % n), 1 + k]);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos, s = Math.sin, d = 0.55, i = pos.length, nb = norm([c(a) * 0.35, 1, s(a) * 0.35]);
    pos.push([c(a) * 0.05, 0.03, s(a) * 0.05], [c(a - d) * 0.3, 0.07, s(a - d) * 0.3], [c(a) * 0.5, 0.14, s(a) * 0.5], [c(a + d) * 0.3, 0.07, s(a + d) * 0.3]);
    nrm.push(nb, nb, nb, nb);
    faces.push([i, i + 1, i + 2], [i, i + 2, i + 3]);
  }
  return pack(pos, nrm, faces);
}
export const meshData = () => [ball(), lump(), box(), cyl(), cone(), roof(), torus(), hexPrism(), tuft(), bloom()];

// ---- shaders ------------------------------------------------------------------
const hex = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3));
const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n", HEAD_FS = HEAD + "#define FRAG\n";
const COMMON = `
const int OFF = 1048576;
uniform vec4 uWin;   // window centre and half size, css px, y up
uniform vec4 uView;  // css width, css height, device px per css px, css px per world unit
uniform float uWinScale, uFeather;  // the window's zoom; how deep its edge fades into the page, css px
uniform float uIndoors;
uniform mat4 uVP;
uint hash3(uint a, uint b, uint c) {
  uint h = (a * 0x27d4eb2du) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u) ^ 0x5c07u;
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  return h ^ (h >> 16u);
}
float hashf(vec2 p, uint s) { ivec2 i = ivec2(floor(p)) + OFF; return float(hash3(uint(i.x), uint(i.y), s)) * 2.3283064e-10; }
float vnoise(vec2 p, uint s) {
  vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f);
  return mix(mix(hashf(i, s), hashf(i + vec2(1, 0), s), u.x), mix(hashf(i + vec2(0, 1), s), hashf(i + vec2(1, 1), s), u.x), u.y);
}
// Signed distance to the painted window's edge in css px, negative inside.
float winSD(vec2 p) {
  vec2 h = max(uWin.zw * uWinScale, vec2(1)), d = p - uWin.xy, q = d / max(uWin.zw, vec2(1));
  float wob = (vnoise(q * 2.6 + 3.7, 91u) - .5) * .045 + (vnoise(q * 7.3 - 1.9, 92u) - .5) * .016;
  vec2 n = abs(d) / h, n4 = n * n * n * n;
  float f = n4.x * n.x + n4.y * n.y + 1e-12;
  vec2 g = vec2(n4.x / h.x, n4.y / h.y) * pow(f, -.8);
  return (pow(f, .2) - 1. - wob) / max(length(g), 1e-6);
}
// Things grow out of the paper as the window reaches them.
float grow(vec3 A) {
  // A room's floor and furniture share anchors that can be well outside a close-up.
  if (uIndoors > .5) return 1.;
  vec4 c = uVP * vec4(A, 1);
  if (c.w <= 0.) return 0.;
  vec2 p = (c.xy / c.w * .5 + .5) * uView.xy;
  float u = clamp((-winSD(p) / uView.w - .3) / 1.4, 0., 1.) - 1.;
  return 1. + 2.70158 * u * u * u + 1.70158 * u * u;
}
#ifdef FRAG
float grain() { return hashf(floor(gl_FragCoord.xy / uView.z), 5u) - .5; }
vec3 paper(vec2 p) {
  float fibre = vnoise(p * vec2(.035, .5), 7u) - .5, tooth = vnoise(p / 2.5, 8u) - .5;
  return vec3(.953, .941, .906) + fibre * .018 + tooth * .022 + grain() * .03;
}
// How much of the painting shows: all of it inside the window, thinning into the page across the feather with a
// little tooth, so the edge reads as paint soaking into paper. The CSS masks on the postcards share this falloff.
float veil(vec2 p) {
  float a = smoothstep(0., uFeather, -winSD(p));
  return clamp(a + (hashf(p, 6u) - .5) * a * (1. - a) * .3, 0., 1.);
}
vec4 onPaper(vec2 p, vec3 col, float vis) {
  col += grain() * .045;
  return vec4(vis < 1. ? mix(paper(p), col, vis) : col, 1);
}
#endif
`;
const LIGHT = `
uniform vec3 uSun, uSunCol, uAmb;
uniform float uNight, uTime, uLampK;  // uLampK: how strongly the lamps pool, night outdoors, always a little indoors
uniform sampler2D uShadow;
uniform vec3 uShadowP;   // shadow map centre (render space) and 1/size
uniform vec4 uLight[8];  // lamp pools: x, z, radius, strength
uniform sampler2D uContact;
uniform vec4 uContactP;  // contact map centre (render space), 1/size, and the height its heights are kept around
float shade(vec3 P, float bias, bool centre) {
  vec2 uv = (P.xz - uSun.xz / uSun.y * P.y - uShadowP.xy) * uShadowP.z + .5;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.;
  vec4 s = texture(uShadow, uv);
  return s.r * step(P.y + bias, (centre ? s.b : s.g) * 30. - 2.);
}
// The soft dark straight under whatever stands on the ground, on upward faces at the height it stands at only,
// so a roof or a canopy over a sheep, or the sheep's own back, stays clear.
float contact(vec3 P, vec3 N) {
  vec2 uv = (P.xz - uContactP.xy) * uContactP.z + .5;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.;
  vec4 c = texture(uContact, uv);
  float h = c.g * 24. - 12. + uContactP.w;
  return c.r * (1. - smoothstep(.2, .5, abs(P.y - h))) * smoothstep(.45, .8, N.y);
}
vec3 lamps(vec3 P) {
  float k = 0.;
  for (int i = 0; i < 8; i++) {
    vec4 l = uLight[i];
    k += l.w * pow(max(1. - distance(P.xz, l.xy) / l.z, 0.), 2.);
  }
  return vec3(1., .72, .38) * k * uLampK;
}
`;
const TERRAIN_VS = HEAD + COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aA; layout(location=3) in vec4 aB; layout(location=4) in vec3 aYS;
uniform vec2 uChunk, uOrigin;
out vec3 vP, vN, vYS; out vec2 vW; out vec4 vA, vB;
void main() {
  vP = vec3(aPos.x + uChunk.x, aPos.y, aPos.z + uChunk.y);
  vW = vP.xz + uOrigin; vN = aNrm; vA = aA; vB = aB; vYS = aYS;
  gl_Position = uVP * vec4(vP, 1);
}`;
const TERRAIN_FS = HEAD_FS + COMMON + LIGHT + `
in vec3 vP, vN, vYS; in vec2 vW; in vec4 vA, vB;
out vec4 o;
const vec3 PAL[9] = vec3[9](${PALETTE.map(h => `vec3(${hex(h)})`).join(",")});
const float LANE_HALF = ${LANE_HALF.toFixed(3)}, SEA_Y = ${SEA_Y.toFixed(3)}, CLIFF = ${CLIFF.toFixed(3)};
// Mirrors field() in land.js exactly: warped Voronoi fields with hedge, wall or open borders.
void field(vec2 w, out float border, out int type, out uint id, out vec2 dir) {
  vec2 p = vec2(w.x + 5. * sin(w.y * .07 + 2. * sin(w.x * .031)), w.y + 5. * sin(w.x * .06 - 2. * sin(w.y * .027))) / 22.;
  ivec2 ip = ivec2(floor(p)), b = ip; float best = 1e9; vec2 m = vec2(0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ip + ivec2(i, j); uint h = hash3(uint(c.x + OFF), uint(c.y + OFF), 11u);
    vec2 d = vec2(c) + vec2(float(h & 0xffffu), float(h >> 16u)) / 65535. * .8 + .1 - p;
    float dd = dot(d, d);
    if (dd < best) { best = dd; b = c; m = d; }
  }
  border = 1e9; ivec2 nb = b; dir = vec2(1, 0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (i == 0 && j == 0) continue;
    ivec2 c = b + ivec2(i, j); uint h = hash3(uint(c.x + OFF), uint(c.y + OFF), 11u);
    vec2 d = vec2(c) + vec2(float(h & 0xffffu), float(h >> 16u)) / 65535. * .8 + .1 - p, v = d - m;
    float len = length(v), dd = dot((m + d) * .5, v) / len;
    if (dd < border) { border = dd; nb = c; dir = v / len; }
  }
  id = hash3(uint(b.x + OFF), uint(b.y + OFF), 12u);
  float u = float(hash3(uint(b.x + nb.x + 2 * OFF), uint(b.y + nb.y + 2 * OFF), uint(14 + (b.x - nb.x) * (b.y - nb.y))) & 0xffffu) / 65535.;
  type = u < .68 ? 1 : u < .9 ? 2 : 0;
  border *= 22.;
}
uniform vec4 uArea[11];  // each yard: centre x, z, which yard, the house's facing
uniform vec2 uWind; uniform float uSway;
uniform vec4 uWade;  // where the visitor waded in, how strongly the pond still answers, how far the colour has spread
uniform vec4 uBeacon;  // lens x, z and the direction of the sweep
uniform vec4 uStudy[2];  // Suff's study, whose worn patch is plain grass whatever house is nearest; its path
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float dot2(vec2 p, vec2 c, float r, float px) { return 1. - smoothstep(r - px, r + px, distance(p, c)); }
// Hexagonal cells in unit spacing, flat sides to +-x: the offset from the cell's centre, and which cell it is.
vec4 hexCell(vec2 p) {
  const vec2 s = vec2(1, 1.7320508);
  vec4 c = floor(vec4(p, p - vec2(.5, .8660254)) / s.xyxy) + .5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + .5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + .5);
}
float hexEdge(vec2 h) { h = abs(h); return .5 - max(dot(h, vec2(.5, .8660254)), h.x); }
// A running bond of sz-sized units: the distance to the nearest joint, and which unit this is.
float bond(vec2 l, vec2 sz, out vec2 cell) {
  float row = floor(l.y / sz.y);
  vec2 q = vec2(l.x / sz.x + .5 * mod(row, 2.), l.y / sz.y);
  cell = floor(q) + vec2(0, 0);
  vec2 e = (.5 - abs(fract(q) - .5)) * sz;
  return min(e.x, e.y);
}
// Joints fade out as they shrink below a pixel.
float joint(float j, float jw, float px) { return (1. - smoothstep(jw, jw + px * 1.2, j)) * (1. - smoothstep(.025, .07, px)); }
// Soft red brick laid stretcher bond along q.x, each brick its own shade.
vec3 bricks(vec2 q, float px, float n) {
  vec2 cell;
  float j = bond(q, vec2(.24, .12), cell);
  vec3 b = vec3(.71, .43, .34) * (.92 + .1 * n) * (.92 + .14 * hashf(cell, 62u));
  return mix(b, vec3(.6, .56, .49), joint(j, .012, px) * .8);
}
// Each yard's own ground, in its house's frame: x along the front, z out of the door.
vec3 yardGround(int k, vec2 l, vec2 w, float px, vec3 lawn) {
  float n1 = vnoise(w * 1.6, 60u), n2 = vnoise(w * .45, 61u);
  vec3 g = lawn;
  vec2 cell;
  if (k == 0) {
    // The walled kitchen garden, a wedge narrowing east to its gate. A brick walk runs in from the gate past the
    // dipping pond to the west wall, another up to the seat on the north wall, and a brick terrace along the
    // cottage to the glasshouse door; gravel behind. Vegetables north-west, the cutting bed and drying green under
    // the terrace, an orchard in long grass in the east, and a herb bed in the corner by the glass.
    g = lawn * vec3(.97, 1.04, .95) * (.96 + .07 * step(.5, fract(l.x / 1.6)));
    if (l.x > 0. && l.y > 0.) {
      g = lawn * vec3(.86, .96, .8) * (.86 + .22 * vnoise(w * 3.2, 82u));
      vec2 fc = floor(w * 6.), fj = vec2(hashf(fc, 83u), hashf(fc, 84u));
      float fl = hashf(fc, 85u);
      g = mix(g, fl > .95 ? vec3(.97, .96, .9) : vec3(.95, .8, .28), step(.9, fl) * dot2(w * 6., fc + .2 + fj * .6, .17, px * 6.));
    }
    // The lean-to glasshouse in its own frame: x along the south-east wall, z out through its door.
    vec2 gq = mat2(.7071, -.7071, .7071, .7071) * (l - vec2(4.7, -5.25));
    float gh = rbox(gq, vec2(3.6, 1.5), 0.), apron = rbox(gq - vec2(0, 2.15), vec2(3.85, .65), 0.);
    vec3 grav = vec3(.81, .77, .67) * (.94 + .08 * n1) * (.92 + .11 * hashf(floor(w * 16.), 86u));
    g = mix(g, grav, 1. - smoothstep(-px, px, min(l.y + 5.35, apron)));
    vec3 soil = vec3(.42, .31, .22) * (.88 + .18 * n1) * (.94 + .1 * vnoise(w * 5., 87u));
    float veg = min(rbox(l - vec2(-6.1, 3.05), vec2(4.1, 1.85), .1), rbox(l - vec2(-5.7, 7.75), vec2(4.5, 2.05), .1));
    float herb = max(rbox(l - vec2(3.6, -2.1), vec2(1.6, .8), .05), (l.x - l.y - 5.9) * .7071);
    float beds = min(min(veg, rbox(l - vec2(-7.95, -2.15), vec2(2.25, .85), .1)), herb);
    vec3 bedc = soil * mix(1., .9 + .12 * smoothstep(.02, .1, abs(fract(l.y / .36) - .5) * .36), step(veg, 0.));
    bedc = mix(bedc, vec3(.5, .6, .42) * (.85 + .3 * vnoise(l * 7., 88u)), smoothstep(.36, .56, vnoise(l * 2.4, 89u)) * step(herb, 0.));
    g = mix(g, bedc, 1. - smoothstep(-px, px, beds));
    // The glasshouse floor, in red quarry tiles.
    vec2 tq = gq / .3, te = (.5 - abs(fract(tq) - .5)) * .3;
    vec3 tile = vec3(.64, .33, .25) * (.88 + .2 * hashf(floor(tq), 90u)) * (.94 + .08 * n1);
    g = mix(g, mix(tile, vec3(.52, .45, .39), joint(min(te.x, te.y), .01, px) * .7), 1. - smoothstep(-px, px, gh));
    // Brick walks: laid along their length, with a darker soldier course at the edges.
    float ew = min(abs(l.y) - .75, max(rbox(l - vec2(-3., -4.45), vec2(7.45, .9), 0.), -gh));
    float ns = max(abs(l.x) - .75, abs(l.y - 3.5) - 7.05);
    float walk = min(ew, ns);
    vec3 bc = ew < ns ? bricks(l, px, n1) : bricks(l.yx + 7., px, n1);
    bc *= 1. - .12 * smoothstep(-.14 - px, -.14 + px, walk);
    g = mix(g, bc, 1. - smoothstep(-px, px, walk));
    // The dipping pond at the crossing: bricks laid round it in rings, and a pale stone kerb.
    float r = length(l);
    g = mix(g, bricks(vec2(atan(l.y, l.x) * 1.9, r), px, n1), 1. - smoothstep(-px, px, r - 2.3));
    g = mix(g, vec3(.83, .79, .7) * (.93 + .1 * n1), 1. - smoothstep(-px, px, r - 1.5));
  } else if (k == 1) {
    // The manor: a striped lawn, a cream gravel forecourt round the fountain, the drive out to the gate between the limes,
    // and gravel walks through the parterre.
    g = lawn * vec3(.97, 1.05, .98) * (.95 + .08 * step(.5, fract(l.x / 2.6)));
    float court = min(min(rbox(l - vec2(0, 3.5), vec2(6.8, 3.3), 2.2), rbox(l - vec2(-9.5, 1.1), vec2(4.4, 1.35), .2)), rbox(l - vec2(8.6, -3.6), vec2(1.6, 3.), .1));
    court = max(court, 1.9 - length(l - vec2(0, 4.4)));
    vec3 grav = vec3(.88, .84, .74) * (.95 + .06 * n1) * (.95 + .07 * hashf(floor(w * 14.), 69u));
    g = mix(g, grav, 1. - smoothstep(-px, px, court));
    g = mix(g, vec3(.72, .7, .64), (1. - smoothstep(.07, .07 + px, abs(court))) * .7);
  } else if (k == 2) {
    // The keepers' ground: blue-green salt turf cropped by the wind, cushions of thrift, a crushed-shell path
    // wandering from the gate to the tower door with a branch to the cottage, and basalt setts round the tower foot.
    g = mix(lawn, vec3(.5, .63, .48) * (.92 + .12 * n1) * (.95 + .08 * n2), .85);
    vec2 tc = floor(w / .55);
    if (hashf(tc, 173u) < .02 + .3 * smoothstep(.5, .78, vnoise(w * .28, 192u))) {
      vec2 to = (tc + .25 + .5 * vec2(hashf(tc, 174u), hashf(tc, 175u))) * .55;
      float r = .09 + .07 * hashf(tc, 176u);
      g = mix(g, vec3(.36, .5, .34), dot2(w, to, r + .03, px) * .7);
      g = mix(g, vec3(.92, .6, .74) * (.92 + .12 * vnoise(w * 14., 177u)), dot2(w, to, r, px) * .9);
    }
    float wav = .35 * sin(l.y * .33) + .15 * sin(l.y * .9 + 1.3);
    float pa = l.y < -6.2 ? 9. : abs(l.x - wav * smoothstep(-6.2, -3., l.y)) - .6 - .08 * (n1 - .5);
    vec2 ca = vec2(.2, 2.6), cb = vec2(-4.1, 1.25), ab = cb - ca;
    float tt = clamp(dot(l - ca, ab) / dot(ab, ab), 0., 1.);
    pa = min(pa, length(l - ca - ab * tt) - .48 - .06 * (n1 - .5));
    pa = l.y > 12.8 ? 9. : pa;
    vec3 shell = vec3(.88, .86, .8) * (.93 + .08 * hashf(floor(w * 16.), 178u)) * (.96 + .05 * n2);
    shell = mix(shell, vec3(.98, .95, .9), step(.93, hashf(floor(w * 22.), 179u)) * .6);
    g = mix(g, shell, 1. - smoothstep(-px, px, pa));
    g = mix(g, vec3(.42, .52, .38), (1. - smoothstep(.02, .14 + px, abs(pa))) * .45 * step(0., pa));
    float tr = length(l - vec2(0, -8.11));
    if (tr < 3.4) {
      vec4 hc = hexCell(w / .3);
      vec3 sett = vec3(.36, .38, .4) * (.82 + .3 * hashf(hc.zw * 2., 180u));
      sett = mix(sett, vec3(.22, .23, .24), joint(hexEdge(hc.xy) * .3, .012, px) * .85);
      g = mix(g, sett, 1. - smoothstep(3.0 - px, 3.0 + px + .2 * n1, tr));
    }
  } else if (k == 3) {  } else if (k == 3) {
    // The smithy yard in its dell: dark whinstone setts with moss in the joints and creeping in from the edges,
    // black with soot round the forge, sawdust by the wheelwright's corner and the log pile, the iron tyring plate,
    // and the wheel pit churning white into the tail race that runs out under the wall.
    float j = bond(l, vec2(.34, .28), cell);
    vec3 sett = mix(vec3(.43, .44, .42), vec3(.54, .54, .5), hashf(cell, 78u)) * (.86 + .16 * hashf(cell, 79u));
    sett *= .9 + .12 * smoothstep(0., .1, j);
    float edgeMoss = smoothstep(6.5, 12., max(abs(l.x), max(l.y, -l.y - 1.)));
    g = mix(sett, mix(vec3(.3, .3, .28), vec3(.37, .45, .26), smoothstep(.55, .85, vnoise(w * .6, 160u) + .35 * edgeMoss) * .8), joint(j, .022, px) * .85);
    g = mix(g, vec3(.47, .47, .44) * (.92 + .1 * n1), smoothstep(.025, .07, px) * .5);
    g = mix(g, vec3(.43, .52, .3) * (.86 + .2 * vnoise(w * 3., 161u)), smoothstep(.62, .9, vnoise(w * .9, 162u) * .7 + .55 * edgeMoss) * .75);
    vec2 F = l - vec2(7.4, -1.4);
    g *= 1. - .6 * exp(-dot(F, F) / 5.) * (.7 + .3 * n1);
    vec2 D0 = l - vec2(-4.4, 8.4), D1 = l - vec2(-10.1, -1.6);
    float dust = exp(-dot(D0, D0) / 5.) + .8 * exp(-dot(D1, D1) / 2.5);
    g = mix(g, vec3(.84, .7, .48) * (.94 + .1 * vnoise(w * 6., 80u)), smoothstep(.35, .7, dust * (.6 + .6 * vnoise(w * 2.3, 81u))));
    float tr = length(l - vec2(-3.2, 6.6));
    g = mix(g, vec3(.31, .3, .29) * (.9 + .15 * vnoise(w * 4., 163u)), 1. - smoothstep(1.3 - px, 1.3 + px, tr));
    g = mix(g, vec3(.2, .19, .18), max(1. - smoothstep(.035, .035 + px, abs(tr - 1.3)), 1. - smoothstep(.12 - px, .12 + px, tr)));
    float pit = rbox(l - vec2(-8.3, -7.), vec2(.4, 1.7), .05);
    float race = max(abs(l.x + 8.3) - .36, max(-5.4 - l.y, l.y - 12.6));
    float ch = min(pit, race);
    g = mix(g, vec3(.5, .5, .47) * (.9 + .1 * n1) * (.9 + .1 * hashf(floor(l * vec2(1., 2.2)), 164u)), 1. - smoothstep(.24 - px, .24 + px, ch));
    float flow = vnoise(vec2(l.x * 4., l.y * .8 - uTime * 1.2), 165u);
    vec3 wv = mix(vec3(.2, .3, .31), vec3(.33, .47, .5), flow);
    float churn = step(pit, 0.) + .9 * exp(-(l.y + 5.) * (l.y + 5.) / 1.5);
    wv = mix(wv, vec3(.9, .94, .93), smoothstep(.5, .8, vnoise(vec2(l.x * 5., l.y * 2. - uTime * 2.2), 166u) * (.55 + .6 * churn)));
    wv = mix(wv, vec3(.78, .9, .93), smoothstep(.76, .92, flow) * .4 * (1. - uNight));
    g = mix(g, wv, 1. - smoothstep(-px, px, ch));
  } else if (k == 4) {
    // The coffee house terrace: red brick laid in basketweave, a stone coping along the wharf.
    vec2 q = l / .5, c = floor(q), f = fract(q);
    bool across = mod(c.x + c.y, 2.) < .5;
    float a = across ? f.y : f.x, b = fract(a * 2.);
    vec2 bid = c * 2. + (across ? vec2(0, floor(a * 2.)) : vec2(floor(a * 2.), 0));
    float j = min(min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * .5, min(b, 1. - b) * .25);
    vec3 brick = mix(vec3(.66, .36, .28), vec3(.74, .47, .35), hashf(bid, 82u)) * (.92 + .08 * n1);
    g = mix(brick, vec3(.6, .55, .48), joint(j, .012, px));
    float cope = 1. - smoothstep(-12.6 - px, -12.6 + px, l.y);
    float cj = bond(vec2(l.x, l.y + 12.6), vec2(.9, 1.2), cell);
    g = mix(g, mix(vec3(.82, .79, .72) * (.93 + .08 * hashf(cell, 83u)), vec3(.55, .52, .47), joint(cj, .02, px)), cope);
  } else if (k == 5) {
    // The estate: a court of trodden earth and straw before the office, setts at its door, a mown lawn by the
    // terrace; over the dykes, rapeseed in flower, a pasture round the fank, and a field under the plough.
    g = lawn * vec3(.95, 1.03, .93) * (.95 + .08 * n1);
    float track = l.y - .6 - .15 * sin(l.x * .3), rut = abs(abs(track) - .6);
    if (l.x > 3.4 && l.y > -3.8 && l.y < 2.6) {
      vec3 rape = mix(vec3(.93, .8, .24), vec3(.99, .9, .4), vnoise(w * 2.4, 100u)) * (.92 + .1 * n1);
      rape = mix(rape, vec3(.58, .64, .3), (1. - smoothstep(.06, .16, abs(fract(l.y / .32) - .5))) * .4);
      g = mix(rape, vec3(.5, .58, .3) * (.9 + .12 * n1), 1. - smoothstep(.07, .07 + px, rut));
    } else if (l.x > 3.4 && l.y > 2.6) {
      g = lawn * vec3(.9, 1.06, .88) * (.92 + .12 * vnoise(w * 1.1, 101u));
      vec2 tc = floor(w / .4);
      if (hashf(tc, 102u) < .22) g = mix(g, vec3(.95, .94, .88), dot2(w, (tc + .3 + .4 * vec2(hashf(tc, 103u), hashf(tc, 104u))) * .4, .05, px));
      float fank = 1. - smoothstep(1.4, 3.1, length(l - vec2(8.2, 7.6)));
      g = mix(g, vec3(.6, .55, .4) * (.9 + .15 * n1), fank * .6 * (.6 + .4 * vnoise(w * 2., 105u)));
    } else if (l.x < 3.4 && l.y > 4.6) {
      float fu = abs(fract((l.x > 1.6 || l.x < -11.2 ? l.x : l.y) / .42) - .5) * 2.;
      g = mix(vec3(.4, .29, .2), vec3(.58, .44, .31), smoothstep(.2, .8, fu)) * (.9 + .12 * n1) * (.95 + .08 * vnoise(w * 5., 106u));
    } else if (l.x > 2.3 && l.y < -3.8) {
      g = lawn * vec3(.96, 1.08, .92) * (.95 + .07 * step(.5, fract(l.x / 1.2)));
    }
    // Rough grass where the plough and the mower can't reach: under the dykes and along the edge.
    float dk = min(min(abs(l.x - 3.4) + step(l.y, -4.2) * 9., abs(l.y - 4.6) + step(3.4, l.x) * 9.), min(abs(l.y - 2.6), abs(l.y + 3.8)) + step(l.x, 3.4) * 9.);
    float rough = 1. - smoothstep(.5, .9, min(dk, 13. - max(abs(l.x), abs(l.y))) + (vnoise(w * 1.3, 107u) - .5) * .5);
    g = mix(g, vec3(.5, .6, .32) * (.86 + .2 * vnoise(w * 3., 108u)), rough * .75);
    // A gravel walk along the terrace, a flower border under the garden dyke.
    float walk = max(abs(l.y + 6.2) - .7, abs(l.x - 7.) - 4.8);
    g = mix(g, vec3(.8, .76, .66) * (.94 + .08 * n1) * (.92 + .11 * hashf(floor(w * 16.), 109u)), 1. - smoothstep(-px, px, walk));
    float bord = max(abs(l.y + 4.5) - .28, abs(l.x - 8.) - 4.4);
    vec3 bc = mix(vec3(.4, .3, .22) * (.9 + .15 * n1), vec3(.38, .52, .28), .5 * vnoise(w * 4., 110u));
    vec2 fc = floor(w * 7.);
    float fl = hashf(fc, 111u);
    bc = mix(bc, fl < .33 ? vec3(.85, .45, .6) : fl < .66 ? vec3(.62, .52, .85) : vec3(.95, .85, .4), step(.45, hashf(fc, 112u)) * dot2(w * 7., fc + .5, .3, px * 7.));
    g = mix(g, bc, 1. - smoothstep(-px, px, bord));
    // The court: trodden earth, straw blown from the barn, the track's ruts with grass between.
    float court = min(rbox(l - vec2(-4.3, .3), vec2(7.7, 4.3), 1.2) + (n2 - .5) * 1.2, rbox(l - vec2(-10.4, -4.8), vec2(2.6, 3.4), .5));
    court = max(court, max(l.x - 3.1, l.y - 4.3));
    vec3 earth = vec3(.62, .52, .38) * (.88 + .16 * n1);
    vec2 bd = l - vec2(-10.4, -2.);
    float straw = max(smoothstep(.76, .9, vnoise(vec2(dot(l, vec2(.9, .4)) * 6., dot(l, vec2(-.4, .9)) * 1.6), 113u)),
      smoothstep(.4, .7, exp(-dot(bd, bd) / 5.) * (.6 + .6 * vnoise(w * 2.5, 114u))));
    earth = mix(earth, vec3(.86, .75, .5) * (.94 + .1 * vnoise(w * 6., 115u)), straw * .5);
    earth *= 1. - .18 * (1. - smoothstep(.1, .18, rut));
    earth = mix(earth, lawn * .9, (1. - smoothstep(.15, .35, abs(track))) * .55);
    g = mix(g, earth, 1. - smoothstep(-.25, .25, court));
    // Setts before the office door.
    float ap = rbox(l - vec2(-3.5, -2.6), vec2(4.4, 1.), .3), j = bond(l, vec2(.21, .14), cell);
    vec3 sett = mix(vec3(.55, .53, .5), vec3(.66, .6, .52), hashf(cell, 116u)) * (.88 + .14 * hashf(cell, 117u));
    g = mix(g, mix(sett, vec3(.36, .34, .3), joint(j, .018, px)), 1. - smoothstep(-px, px, ap));
  } else if (k == 7) {
    // The village green: bright turf thick with daisies, and a cricket strip with its creases.
    g = lawn * vec3(.96, 1.07, .92) * (.97 + .05 * vnoise(w * .9, 86u));
    vec2 tc = floor(w / .32);
    if (hashf(tc, 87u) < .3) {
      vec2 to = (tc + .25 + .5 * vec2(hashf(tc, 88u), hashf(tc, 89u))) * .32;
      g = mix(g, vec3(.99, .98, .94), dot2(w, to, .045, px));
      g = mix(g, vec3(.98, .82, .3), dot2(w, to, .017, px));
    }
    vec2 cp = l - vec2(-2.5, 8.);
    float strip = rbox(cp, vec2(6.2, 1.15), .05);
    g = mix(g, vec3(.8, .8, .52) * (.95 + .06 * n1), 1. - smoothstep(-px, px, strip));
    float crease = min(abs(abs(cp.x) - 5.2), abs(abs(cp.x) - 6.)) ;
    g = mix(g, vec3(.98, .98, .95), (1. - smoothstep(.025, .025 + px, crease)) * step(abs(cp.y), 1.1 + step(abs(abs(cp.x) - 5.2), .1) * .6));
  } else if (k == 8) {
    // The painter's fellside: soft tussock grass, with a few drifts of autumn bracken.
    vec3 moss = mix(vec3(.58, .68, .38), vec3(.66, .68, .42), vnoise(w * .45, 92u)) * (.94 + .1 * n1);
    moss *= .96 + .06 * vnoise(w * 3.2, 93u);
    float br = smoothstep(.6, .74, vnoise(w * .22, 90u) + .14 * vnoise(w * 1.2, 91u));
    vec3 bracken = mix(vec3(.76, .6, .4), vec3(.82, .68, .46), n1);
    g = mix(moss, bracken, br * .7);
  } else if (k == 9) {
    // The Cotswold high street. Honey flags along the shop fronts with setts before the deeper ones, a buff road
    // that bends south into the ford, and the green inside the bend, thick with daisies. A chalk stream runs clear
    // over pale gravel under its two footbridges; beyond it the cycle lane, lavender in rows, and a meadow.
    vec2 rc = vec2(-5., 3.8);
    float rd = l.x >= -5. ? abs(l.y + .2) - 1.4 : l.y <= 3.8 ? abs(length(l - rc) - 4.) - 1.4 : abs(l.x + 9.) - 1.4;
    rd = max(rd, l.y - 7.6);
    bool inside = l.x >= -5. ? l.y > -.2 : l.y <= 3.8 ? length(l - rc) < 4. : l.x > -9.;
    float rv = abs(l.y - 5.5) - 1.2, ford = 1. - smoothstep(1.2, 1.5, abs(l.x + 9.));
    if (l.y < 4.3 && !inside) {
      // Flags in courses along the street; setts on the forecourts and the corner by the cycle shop.
      float fj = bond(l, vec2(.62, .44), cell);
      vec3 flag = mix(vec3(.84, .74, .55), vec3(.91, .82, .64), hashf(cell, 120u)) * (.92 + .08 * n1) * (.95 + .07 * hashf(cell, 121u));
      g = mix(flag, vec3(.62, .54, .42), joint(fj, .016, px));
      float sett = min(rbox(l - vec2(4.9, -3.9), vec2(2.5, .5), 0.), max(-1.6 - l.y, l.x + 9.6));
      vec2 sc2;
      float sj = bond(l, vec2(.21, .14), sc2);
      vec3 sc = mix(vec3(.68, .62, .53), vec3(.78, .7, .57), hashf(sc2, 122u)) * (.9 + .12 * hashf(sc2, 123u));
      g = mix(g, mix(sc, vec3(.5, .45, .38), joint(sj, .018, px)), 1. - smoothstep(-px, px, sett));
      // Behind the shops and east of the roaster, the back gardens' grass.
      float gr = min(-3.6 - l.y, max(l.x - 7.7, -8.6 - l.y));
      g = mix(g, lawn * vec3(.95, 1.04, .9) * (.92 + .12 * vnoise(w * 1.4, 124u)), smoothstep(-.1, .1, gr));
      // A kerb of grey stone along the road.
      g = mix(g, vec3(.7, .69, .65) * (.92 + .1 * hashf(floor(w * 2.4), 125u)), (1. - smoothstep(.2, .2 + px, rd)) * step(0., rd));
    } else if (l.y < 4.3) {
      // The green: bright turf and daisies, worn flagged paths out to each bridge.
      g = lawn * vec3(.96, 1.07, .92) * (.97 + .05 * vnoise(w * .9, 126u));
      vec2 tc = floor(w / .3);
      if (hashf(tc, 127u) < .28) {
        vec2 to = (tc + .25 + .5 * vec2(hashf(tc, 128u), hashf(tc, 129u))) * .3;
        g = mix(g, vec3(.99, .98, .94), dot2(w, to, .042, px));
        g = mix(g, vec3(.98, .82, .3), dot2(w, to, .016, px));
      }
      float path = min(rbox(l - vec2(0, 2.3), vec2(.62, 1.1), 0.), rbox(l - vec2(6.5, 2.3), vec2(.62, 1.1), 0.));
      vec2 pc;
      float pj = bond(l.yx, vec2(.5, .4), pc);
      vec3 pf = mix(vec3(.82, .74, .58), vec3(.88, .8, .64), hashf(pc, 130u)) * (.93 + .07 * n1);
      g = mix(g, mix(pf, lawn * .8, joint(pj, .03, px)), 1. - smoothstep(-px, px, path + (n1 - .5) * .08));
    } else if (rv < 0.) {
      // The stream: clear water over pale gravel, ribbons of weed swaying in the current, water-crowfoot in flower,
      // the light running downstream; shadow under the north bank, and shallows at the ford.
      vec3 bed = vec3(.8, .78, .68) * (.9 + .12 * vnoise(w * 4., 131u)) * (.94 + .08 * hashf(floor(w * 9.), 132u));
      float depth = smoothstep(0., 1.1, -rv) * (1. - .7 * ford);
      vec3 wc = mix(bed * vec3(.86, .97, .96), vec3(.24, .58, .6), depth * .78);
      float sway = sin(uTime * .9 + l.x * .7) * .06;
      float weed = smoothstep(.55, .7, vnoise(vec2(l.x * .35 - uTime * .05, (l.y + sway) * 3.2), 133u)) * (1. - ford);
      wc = mix(wc, vec3(.2, .42, .26), weed * .55 * (.6 + .4 * depth));
      vec2 cc = floor(w / .16);
      float clump = smoothstep(.62, .8, vnoise(w * .6, 134u)) * (1. - ford) * step(.4, -rv);
      if (hashf(cc, 135u) < .32 * clump) {
        vec2 co = (cc + .25 + .5 * vec2(hashf(cc, 136u), hashf(cc, 137u))) * .16;
        wc = mix(wc, vec3(.3, .5, .3), dot2(w, co, .07, px) * .7);
        wc = mix(wc, vec3(.98, .98, .94), dot2(w, co, .032, px));
        wc = mix(wc, vec3(.98, .85, .35), dot2(w, co, .012, px));
      }
      float glint = smoothstep(.78, .95, vnoise(vec2((l.x - uTime * .45) * .7, l.y * 5.), 138u));
      wc = mix(wc, vec3(.88, .97, .97), glint * .38 * (1. - uNight));
      wc *= 1. - .22 * (1. - smoothstep(0., .45, l.y - 4.3));
      wc = mix(wc, vec3(.95, .97, .96), (1. - smoothstep(.0, .08, -rv)) * .5);
      g = wc;
    } else {
      // South of the stream: a verge, the terracotta cycle lane, lavender rows over bare soil, the meadow.
      g = lawn * vec3(.94, 1.05, .9) * (.94 + .1 * vnoise(w * 1.3, 139u));
      float lav = max(rbox(l - vec2(-3.5, 9.55), vec2(8.8, 1.35), .3), min(min(abs(l.y - 8.6), abs(l.y - 9.55)), abs(l.y - 10.5)) - .3);
      vec3 soil = vec3(.52, .41, .31) * (.9 + .14 * n1) * (.94 + .1 * vnoise(w * 6., 140u));
      g = mix(g, soil, 1. - smoothstep(-px, px, lav));
      if (l.x > 5.6 && l.y > 8.3) {
        g = lawn * vec3(.92, 1.06, .86) * (.9 + .14 * vnoise(w * 1.1, 141u));
        vec2 mc = floor(w / .36);
        float mf = hashf(mc, 142u);
        if (mf < .3) {
          vec2 mo = (mc + .25 + .5 * vec2(hashf(mc, 143u), hashf(mc, 144u))) * .36;
          g = mix(g, mf < .12 ? vec3(.98, .85, .3) : mf < .22 ? vec3(.97, .96, .9) : vec3(.8, .5, .7), dot2(w, mo, .05, px));
        }
      }
      float lane = rbox(l - vec2(-1.2, 7.6), vec2(9.2, .55), .55);
      vec3 tar = vec3(.72, .48, .38) * (.93 + .08 * vnoise(w * 7., 145u)) * (.96 + .06 * hashf(floor(w * 20.), 146u));
      g = mix(g, tar, 1. - smoothstep(-px, px, lane));
      g = mix(g, vec3(.95, .92, .84), (1. - smoothstep(.03, .03 + px, abs(l.y - 7.6))) * step(.5, fract(l.x / .9)) * step(lane, -.2));
    }
    // The road over everything north of the lane; through the ford it lies under a skin of water.
    if (rd < px * 2.) {
      vec3 road = vec3(.67, .61, .5) * (.92 + .08 * vnoise(w * 3., 147u)) * (.94 + .08 * hashf(floor(w * 22.), 148u));
      road *= 1. - .06 * (1. - smoothstep(.3, .9, abs(rd + .7)));
      road = mix(road, road * .82, smoothstep(.55, .8, vnoise(w * .5, 149u)) * .5);
      float a = 1. - smoothstep(-px, px, rd);
      if (rv < 0.) {
        vec3 wet = mix(road * vec3(.8, .92, .92), vec3(.4, .7, .72), .35);
        wet = mix(wet, vec3(.9, .97, .97), smoothstep(.8, .95, vnoise(vec2((l.x - uTime * .3) * 2., l.y * 4.), 150u)) * .4 * (1. - uNight));
        g = mix(g, wet, a);
      } else g = mix(g, road, a);
    }
  } else if (k == 10) {
    // The camp: sand packed hard and rippled by the wind, a court of rose flags before the treasury, a green ring
    // where the pool's water has been let into the ground, and a trodden ring round the fire.
    float rip = sin(dot(l, vec2(.32, .95)) * 6.5 + n2 * 5.) * .5 + .5;
    g = vec3(.86, .74, .56) * (.93 + .08 * n1) * (.97 + .05 * rip) * (.95 + .06 * hashf(floor(w * 14.), 151u));
    vec2 pc = floor(w / .2);
    if (hashf(pc, 152u) < .12) g = mix(g, vec3(.62, .45, .36), dot2(w, (pc + .3 + .4 * vec2(hashf(pc, 153u), hashf(pc, 154u))) * .2, .035, px) * .7);
    float oas = length(l - vec2(5.2, 3.)) - 3.7 + (n2 - .5) * 1.2;
    vec3 green = mix(g, lawn * vec3(.8, .86, .66), .72) * (.9 + .16 * vnoise(w * 1.8, 155u));
    g *= 1. - .14 * (1. - smoothstep(0., 1.6, oas));
    g = mix(g, green, 1. - smoothstep(-.6, .3, oas));
    float fire = length(l - vec2(-7.2, 6.4));
    g *= 1. - .12 * (1. - smoothstep(1.6, 3.2, fire));
    g = mix(g, vec3(.28, .25, .23), (1. - smoothstep(.75, 1.05, fire)) * .6);
    float court = rbox(l - vec2(0., -4.1), vec2(4.4, 1.9), .5) + (n1 - .5) * .15;
    float fj = bond(l, vec2(.66, .48), cell);
    vec3 flag = mix(vec3(.85, .64, .5), vec3(.9, .74, .6), hashf(cell, 156u)) * (.92 + .08 * n1);
    g = mix(g, mix(flag, vec3(.62, .46, .38), joint(fj, .018, px)), 1. - smoothstep(-px, px, court));
  }
  return g;
}
void main() {
  vec2 sp = gl_FragCoord.xy / uView.z;
  float vis = veil(sp);
  if (vis <= 0.) discard;
  vec2 w = vW;
  float px = max(fwidth(w.x), fwidth(w.y)), jump = 3. * px + .05;
  // Interpolated fields jump where the nearest lane or burn changes; such texels are treated as far away.
  float lane = min(fwidth(vA.y) > jump ? 99. : abs(vA.y), fwidth(vA.z) > jump ? 99. : abs(vA.z));
  float wr = fwidth(vA.x) > jump ? 99. : abs(vA.x) - vB.x, W = min(wr, vB.y), high = vA.w;
  // The observatory's sea: S is the distance to its edge, positive on land; the coast is the short turf above it.
  float S = vYS.y, coast = 1. - smoothstep(14., 40., S), edge = 1. - smoothstep(2., 16., S);
  vec3 N = normalize(vN);
  float border; int type; uint id; vec2 dir;
  field(w, border, type, id, dir);
  int pal = int(id % 9u);
  vec3 g = PAL[pal] * (.95 + .09 * float((id >> 8u) & 255u) / 255.);
  float ang = float((id >> 16u) & 255u) / 255. * 3.1416;
  vec2 sd = vec2(cos(ang), sin(ang)), q = vec2(dot(w, sd), dot(w, vec2(-sd.y, sd.x)));
  g *= .975 + .05 * vnoise(q * vec2(.9, 2.6), 21u);
  g *= .95 + .1 * vnoise(w * .11, 22u);
  g *= .97 + .06 * vnoise(w * 1.7, 20u);
  // The wind combing the long grass: soft, paler bands rolling downwind across the fields, here and there.
  vec2 wd = normalize(uWind);
  float comb = dot(w, wd) * .22 - uTime * 1.25 + 3. * vnoise(w * .05, 201u);
  float sheen = smoothstep(.5, 1., sin(comb)) * smoothstep(.3, .65, vnoise(w * .03 - wd * uTime * .05, 202u)) * uSway;
  g = mix(g, g * vec3(1.08, 1.09, .95) + .025, sheen * .5);
  if (pal == 7) g *= .95 + .06 * smoothstep(.4, .6, abs(fract(q.y / 3.) - .5) * 2.);
  float meadow = float(id >> 24u) / 255.;
  if (pal < 6) {
    vec2 fc = floor(w / .5);
    if (hashf(fc, 23u) < .04 + .3 * meadow * meadow) {
      vec2 fo = (fc + .2 + .6 * vec2(hashf(fc, 24u), hashf(fc, 25u))) * .5;
      float fr = .055 + .035 * hashf(fc, 26u);
      vec3 fcol = hashf(fc, 27u) < .64 ? vec3(.98, .85, .3) : vec3(.98, .96, .9);
      g = mix(g, fcol, (1. - smoothstep(fr - px * .7, fr + px * .7, distance(w, fo))) * .95);
    }
  }
  vec3 moor = mix(vec3(.71, .67, .43), vec3(.63, .51, .6), smoothstep(.4, .68, vnoise(w * .07, 28u)));
  g = mix(g, moor * (.92 + .14 * vnoise(w * .8, 29u)), smoothstep(.3, .7, high));
  // The sands: gold drifting to rose, combed into ripples across the wind, sand smoking off in streaks, a dark
  // gravel bed where a burn once ran, pebbles, and grains that catch the sun by day and hold the stars by night.
  float desert = vYS.z, glint = 0.;
  if (desert > 0.) {
    vec2 wx = vec2(-wd.y, wd.x);
    vec3 dc = mix(vec3(.94, .8, .57), vec3(.93, .72, .56), smoothstep(.35, .75, vnoise(w * .011 + 7.1, 210u)));
    dc = mix(dc, vec3(.97, .88, .7), smoothstep(.5, .85, vnoise(w * .05, 211u)) * .45);
    dc *= .96 + .07 * vnoise(w * .4, 212u);
    float rp = dot(w, wd) * 6.5 + 3. * vnoise(w * .22, 213u) + .8 * vnoise(w * vec2(1.3, .5), 214u);
    float rpa = .045 * smoothstep(.3, .8, vnoise(w * .045 + 3.7, 229u));
    dc *= 1. - rpa * (.5 + .5 * sin(rp)) * (1. - smoothstep(.06, .2, px)) * smoothstep(.2, .9, N.y);
    float blow = smoothstep(.55, .92, vnoise(vec2(dot(w, wd) * .3 - uTime * 2.6, dot(w, wx) * 1.9), 215u));
    blow *= smoothstep(.35, .7, vnoise(w * .025 - wd * uTime * .09, 216u)) * uSway;
    dc = mix(dc, vec3(1., .93, .8), blow * .32);
    float ra = fwidth(vA.x) > jump ? 99. : abs(vA.x) + (vnoise(w * .3, 217u) - .5) * 1.6;
    float wadi = 1. - smoothstep(2., 4.2, ra);
    vec3 grav = mix(vec3(.66, .55, .44), vec3(.5, .43, .37), vnoise(w * 3.1, 218u)) * (.9 + .15 * vnoise(w * 7., 219u));
    dc = mix(dc, grav, wadi * .85);
    vec2 pc = floor(w / .8);
    if (hashf(pc, 220u) < .045 + .25 * wadi) {
      vec2 po = (pc + .25 + .5 * vec2(hashf(pc, 221u), hashf(pc, 222u))) * .8;
      float pr = .045 + .06 * hashf(pc, 223u);
      dc = mix(dc, vec3(.56, .43, .35) * (.8 + .4 * hashf(pc, 224u)), (1. - smoothstep(pr - px * .7, pr + px * .7, distance(w, po))) * .85);
    }
    vec2 gc = floor(w / .3);
    if (hashf(gc, 225u) > .975) {
      vec2 go = (gc + .5) * .3;
      glint = (1. - smoothstep(.015, .015 + px, distance(w, go))) * smoothstep(.55, 1., sin(uTime * 2.3 + hashf(gc, 226u) * 40.)) * (1. - smoothstep(.04, .14, px)) * desert;
    }
    g = mix(g, dc, desert);
  }
  // The smithy's dell: a birch and oak wood floor of moss and bracken, the lade coming down the back bank to the
  // sluice, and the tail race wandering off as a rill below the culvert.
  float lwide = LANE_HALF + .22 * (vnoise(w * .5, 30u) - .5) * 2.;
  vec2 sd3 = w - uArea[3].xy;
  float wood = (1. - smoothstep(20., 32., length(sd3))) * smoothstep(lwide + .6, lwide + 2.6, lane);
  if (wood > 0.) {
    vec3 dfl = mix(vec3(.47, .57, .31), vec3(.62, .5, .32), smoothstep(.52, .76, vnoise(w * .35, 167u)) * .85);
    dfl = mix(dfl, vec3(.53, .44, .3), smoothstep(.62, .8, vnoise(w * 1.6, 168u)) * .5);
    g = mix(g, dfl * (.88 + .16 * vnoise(w * 2.2, 169u)), wood * .88);
    float c3 = cos(uArea[3].w), s3 = sin(uArea[3].w);
    vec2 sl = vec2(c3 * sd3.x - s3 * sd3.y, s3 * sd3.x + c3 * sd3.y);
    float lade = max(abs(sl.x + 8.3) - .32, max(-30. - sl.y, sl.y + 16.7));
    float rx = sl.x + 8.3 + .7 * sin((sl.y - 12.6) * .3) * smoothstep(12.6, 15., sl.y);
    float rill = max(abs(rx) - .3 + .12 * smoothstep(14., 24., sl.y), max(12.5 - sl.y, sl.y - 24.));
    float chn = min(lade, rill);
    if (chn < .4) {
      g = mix(g, vec3(.48, .48, .45) * (.86 + .2 * vnoise(w * 3.5, 170u)), (1. - smoothstep(.2 - px, .2 + px, chn)) * wood);
      vec2 fq = vec2(rx, sl.y);
      vec3 rw = mix(vec3(.22, .33, .34), vec3(.36, .5, .53), vnoise(vec2(fq.x * 4., fq.y * .8 - uTime * 1.1), 171u));
      rw = mix(rw, vec3(.86, .92, .93), smoothstep(.72, .9, vnoise(vec2(fq.x * 5., fq.y * 1.6 - uTime * 1.8), 172u)) * .6);
      g = mix(g, rw, (1. - smoothstep(-px, px, chn)) * wood);
    }
  }
  vec3 turf = vec3(.6, .7, .4) * (.93 + .12 * vnoise(w * 1.1, 44u));
  g = mix(g, turf, edge * .75);
  if (S < 9.) {
    vec2 tc = floor(w / .45);
    if (hashf(tc, 45u) < .16 * (1. - smoothstep(2., 9., S))) {
      vec2 to = (tc + .25 + .5 * vec2(hashf(tc, 46u), hashf(tc, 47u))) * .45;
      g = mix(g, vec3(.93, .62, .72), (1. - smoothstep(.06 - px * .7, .06 + px * .7, distance(w, to))) * .9);
    }
  }
  float lw = LANE_HALF + .22 * (vnoise(w * .5, 30u) - .5) * 2.;
  g = mix(g, g * vec3(1.05, 1.04, .9), (1. - smoothstep(lw, lw + 1.4, lane)) * .6);
  float yd = smoothstep(.4, .6, vYS.x + (vnoise(w * .6, 31u) - .5) * .14);
  vec3 lawn = vec3(.7, .78, .38) * (.96 + .05 * vnoise(w * 1.3, 32u)) * (.985 + .03 * step(.5, fract(w.x / 2.2)) * (1. - coast));
  lawn = mix(lawn, turf * vec3(1.04, 1.02, .96), coast);
  g = mix(g, lawn, yd);
  if (yd > 0.) {
    int near = -1; float nd = 900.;
    for (int i = 0; i < 11; i++) { vec2 d = w - uArea[i].xy; float dd = dot(d, d); if (dd < nd) { nd = dd; near = i; } }
    vec4 A = uArea[near];
    if (A.z != 6. && nd < 900. && dot(w - uStudy[0].xy, w - uStudy[0].xy) > 100.) {
      vec2 d = w - A.xy; float c = cos(A.w), s = sin(A.w);
      vec2 yl = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
      // The camp's yard is laid out one way round and mirrored to keep its pool on the gate's side.
      if (A.z > 9.5 && s < 0.) yl.x = -yl.x;
      g = mix(g, yardGround(int(A.z + .5), yl, w, px, lawn), yd);
    }
  }
  // Hedges and dry-stone walls along field borders, with gaps for lanes and burns.
  float allow = smoothstep(lw + .2, lw + .8, lane) * smoothstep(.3, .9, W) * (1. - yd) * (1. - smoothstep(.45, .62, high)) * (1. - wood) * (1. - smoothstep(.05, .4, desert));
  vec2 wa = uStudy[1].xy, wu = uStudy[1].zw - wa;
  allow *= smoothstep(1.1, 1.7, length(w - wa - wu * clamp(dot(w - wa, wu) / dot(wu, wu), 0., 1.)));
  float ht = type == 1 ? .9 : type == 2 ? .5 : 0.;
  float hw = type == 1 ? .42 + .2 * (vnoise(w * .9, 33u) - .5) : .3;
  float on = ht > 0. ? allow * (1. - smoothstep(hw - px, hw + px, border)) : 0.;
  float len = ht * max(dot(dir, uSun.xz), 0.) / max(uSun.y, .2);
  float strip = ht > 0. ? allow * step(hw, border) * (1. - smoothstep(len * .5, len + .05, border - hw)) : 0.;
  if (on > 0.) {
    float t = clamp(border / hw, 0., 1.), lump = vnoise(w * 2.4, 34u);
    vec3 c = type == 1 ? mix(vec3(.27, .45, .2), vec3(.43, .62, .28), lump)
                       : mix(vec3(.6, .58, .53), vec3(.8, .78, .71), vnoise(w * 3.2, 36u)) * (.82 + .18 * smoothstep(.15, .3, vnoise(w * 5., 37u)));
    vec3 Nh = normalize(vec3(0, 1, 0) - vec3(dir.x, 0, dir.y) * t * (type == 1 ? .9 : .7) + (type == 1 ? .3 : 0.) * vec3(lump - .5, 0, vnoise(w * 2.4 + 9., 35u) - .5));
    g = mix(g, c, on); N = normalize(mix(N, Nh, on));
  }
  float onLane = 1. - smoothstep(lw - .08, lw + .08, lane);
  vec3 sand = vec3(.87, .79, .54) * (.95 + .08 * vnoise(w * 2., 38u));
  sand *= 1. - .035 * (1. - smoothstep(.05, .2, abs(lane - .5)));
  sand = mix(sand, vec3(.78, .63, .47) * (.94 + .1 * vnoise(w * 1.4, 227u)), desert * .7);
  g = mix(g, sand, onLane);
  float Wn = W + (vnoise(w * .7, 40u) - .5) * .25;
  g = mix(g, vec3(.88, .81, .58) * (.96 + .06 * vnoise(w * 3., 41u)), 1. - smoothstep(.45 - px, .45 + px, Wn));
  // Under the lighthouse the shore is basalt: columns jointed in hexagons on the tops, fluted down the faces,
  // pale with lichen where the spray doesn't reach and black at the waterline.
  float lh = 1. - smoothstep(28., 40., length(w - uArea[2].xy));
  if (lh > 0.) {
    float steep = 1. - smoothstep(.55, .8, N.y);
    float cl = lh * max(1. - smoothstep(.9, 1.7, Wn + (vnoise(w * .8, 181u) - .5) * .6), steep * (1. - smoothstep(2.5, 4., Wn)));
    if (cl > 0.) {
      vec4 hc = hexCell(w / .62);
      float id = hashf(hc.zw * 2., 182u), e = hexEdge(hc.xy) * .62;
      vec3 bas = vec3(.25, .27, .3) * (.8 + .4 * id);
      float top = smoothstep(.75, .92, N.y);
      bas = mix(bas, vec3(.43, .44, .43) * (.9 + .2 * id), top * .6);
      bas = mix(bas, vec3(.8, .68, .32), top * smoothstep(.62, .8, vnoise(w * 3.3, 183u)) * .55);
      bas = mix(bas, vec3(.12, .13, .14), joint(e, .025, px) * .8);
      bas = mix(bas, vec3(.13, .14, .13), (1. - smoothstep(.0, .35, Wn)) * .8);
      g = mix(g, bas, cl);
    }
  }
  float wet = 1. - smoothstep(-px, px, Wn), reflection = 0.;
  if (wet > 0.) {
    float depth = clamp(-Wn, 0., 8.), burn = step(wr, vB.y);
    vec3 wc = mix(vec3(.4, .72, .92), vec3(.19, .5, .82), smoothstep(.15, 3.5, depth));
    vec2 fl = normalize(vB.zw + 1e-4), qf = vec2(dot(w, fl), dot(w, vec2(-fl.y, fl.x)));
    wc = mix(wc, vec3(.72, .88, .98), smoothstep(.72, .9, vnoise(vec2(qf.x * .45 - uTime * .7, qf.y * 2.6), 42u)) * .45 * burn);
    // The painter's lake lies still and silver, with mist drifting over it.
    vec2 pd = w - uArea[8].xy;
    float still = 1. - smoothstep(34., 44., length(pd));
    wc = mix(wc, vec3(.96, .97, .97), smoothstep(.86, .95, vnoise(w * vec2(.9, 3.2) + uTime * vec2(.08, .21), 43u)) * (1. - burn) * .5 * (1. - uNight) * (1. - .8 * still));
    wc = mix(wc, mix(vec3(.7, .78, .8), vec3(.46, .57, .62), smoothstep(.3, 4., depth)), .88 * still);
    wc = mix(wc, vec3(.6, .82, .93), (1. - smoothstep(0., .35, depth)) * .6 * (1. - .5 * still));
    if (still > 0.) {
      float ca = cos(uArea[8].w), sa = sin(uArea[8].w);
      vec2 q = vec2(ca * pd.x - sa * pd.y, sa * pd.x + ca * pd.y);
      float mist = smoothstep(.35, .75, vnoise(vec2(q.x * .1 - uTime * .04, q.y * .3), 96u) + .25 * vnoise(q * .6 + uTime * .03, 97u) - .1);
      wc = mix(wc, vec3(.9, .92, .92), mist * .62 * still * (1. - .6 * uNight));
    }
    // The lighthouse loch is open water: steel grey, a swell running in, foam on the basalt and haar on the move.
    float lh2 = (1. - smoothstep(30., 46., length(w - uArea[2].xy))) * (1. - burn);
    if (lh2 > 0.) {
      vec3 lc = mix(vec3(.47, .56, .6), vec3(.22, .3, .37), smoothstep(.3, 5., depth));
      lc *= .96 + .07 * vnoise(w * .35 + uTime * vec2(.03, .05), 184u);
      float crest = sin(depth * 1.3 - uTime * 1.2 + vnoise(w * .07, 185u) * 5.);
      lc = mix(lc, vec3(.74, .8, .82), smoothstep(.93, .995, crest) * smoothstep(.35, .7, vnoise(w * vec2(.2, .35) - uTime * .05, 186u)) * .45);
      float surge = .5 + .5 * sin(uTime * 1.3 + vnoise(w * .25, 187u) * 6.);
      float lace = smoothstep(.45, .75, vnoise(w * 1.8 + vec2(uTime * .15, -uTime * .1), 188u) * .6 + vnoise(w * vec2(4.1, 2.3) - uTime * .2, 189u) * .4);
      float foam = (1. - smoothstep(.04, .3, depth)) * .85 + (1. - smoothstep(.2, .7 + 1.1 * surge, depth)) * lace * .6;
      lc = mix(lc, vec3(.95, .96, .95), clamp(foam, 0., 1.) * .85 * (1. - .5 * uNight));
      float haar = smoothstep(.3, 1.05, vnoise(w * vec2(.08, .13) + uTime * vec2(.05, .02), 190u) + .3 * vnoise(w * .4 - uTime * .04, 191u) - .1);
      lc = mix(lc, vec3(.84, .87, .88), haar * .38 * (1. - .6 * uNight));
      wc = mix(wc, lc, lh2);
      // Broken horizontal strokes, confined to the ripples under the turning light.
      if (dot(uBeacon.zw, uBeacon.zw) > .5) {
        vec2 d = w - uBeacon.xy;
        float reach = length(d), across = abs(dot(d, vec2(-uBeacon.w, uBeacon.z)));
        float cone = (1. - smoothstep(.2, .7 + reach * .22, across)) * (1. - smoothstep(11., 23., reach));
        vec2 q = vec2(w.x, w.y * 3.6 + .14 * sin(w.x * 2.3) - uSway * uTime * .44);
        float dash = smoothstep(.48, .79, vnoise(q * vec2(1.05, 1.), 277u));
        float edge = 1. - smoothstep(.035, .11 + px * 2., abs(fract(q.y) - .5));
        reflection = wet * lh2 * uNight * cone * (.075 + dash * (.15 + .94 * edge));
      }
    }
    // A pond answers whoever wades in: colour blooms out from their feet in slow rings, and lingers after they go.
    if (uWade.z > 0.) {
      float d = length(w - uWade.xy), ragged = (vnoise(w * .45 + uTime * .05, 193u) - .5) * 2.2;
      float bloom = uWade.z * (1. - smoothstep(uWade.w * .45, uWade.w, d + ragged));
      if (bloom > 0.) {
        float hue = fract(dot(uWade.xy, vec2(.013, .007)) + uTime * .025 - d * .055 + vnoise(w * .2 - uTime * .03, 194u) * .3);
        vec3 tint = .58 + .38 * cos(6.2832 * (hue + vec3(0., .33, .67)));
        float ring = smoothstep(.8, 1., sin(d * 2.2 - uTime * 2.)) * (1. - smoothstep(1.5, uWade.w, d)) * uSway;
        wc = mix(wc, tint, bloom * .74 * (1. - .35 * uNight));
        wc = mix(wc, vec3(.97, .97, .95), ring * bloom * .45);
        wc += tint * bloom * uNight * .2;
      }
    }
    wc = mix(wc, mix(vec3(.36, .82, .8), vec3(.1, .52, .6), smoothstep(.2, 3., depth)), desert * .8);
    g = mix(g, wc, wet); N = normalize(mix(N, vec3(0, 1, 0), wet));
  }
  float sea = 0.;
  if (S < 1.) {
    // Banded sandstone cliffs under a ragged turf lip, darkening to a wet foot.
    float hy = vP.y - SEA_Y, lip = 1. - smoothstep(-.2, .5, S + (vnoise(w * 1.3, 48u) - .5) * .7);
    // Strata dip gently and wander; joints run down the face; weed blackens the tide line.
    float bh = hy + dot(w, vec2(.05, -.03)) + (vnoise(w * .18, 49u) - .5) * 1.6;
    float band = fract(bh / 1.25), soft = smoothstep(.0, .12, band) * (1. - smoothstep(.55, .7, band));
    vec3 rock = mix(vec3(.7, .57, .47), vec3(.82, .71, .58), smoothstep(.3, .7, vnoise(vec2(bh * .9, dot(w, vec2(.6, .8)) * .25), 50u)));
    rock *= .93 + .07 * soft;
    float joint = smoothstep(.78, .9, vnoise(vec2(dot(w, vec2(.8, -.6)) * 1.1, bh * .15), 56u));
    rock *= 1. - .14 * joint * smoothstep(.6, 2., hy);
    rock = mix(rock, vec3(.36, .35, .3), (1. - smoothstep(.3, 1.6, hy)) * .85);
    g = mix(g, rock, lip);
    // The sea: turquoise under the cliffs, deep further out, swell rolling in and foam at the foot.
    // The waterline follows the smooth shore distance, not the stepped mesh.
    sea = 1. - smoothstep(-CLIFF - .2, -CLIFF + .2, S + (vnoise(w * .9, 57u) - .5) * .35);
    if (sea > 0.) {
      float d = max(-S - CLIFF, 0.);
      vec3 sc = mix(vec3(.4, .76, .76), vec3(.15, .42, .58), smoothstep(1., 24., d));
      sc *= .97 + .06 * vnoise(w * .3 + uTime * vec2(.02, .05), 51u);
      float crest = sin(d * 1.1 - uTime * 1.1 + vnoise(w * .05, 52u) * 5.);
      float brk = smoothstep(.4, .7, vnoise(w * vec2(.16, .3) - uTime * .04, 53u)) * (1. - smoothstep(5., 22., d));
      sc = mix(sc, vec3(.78, .92, .91), smoothstep(.94, .995, crest) * brk * .4);
      // Foam: a thin bright line at the rocks and lace drawn back off it with each surge.
      float surge = .5 + .5 * sin(uTime * 1.2 + vnoise(w * .2, 54u) * 6.);
      float lace = smoothstep(.45, .75, vnoise(w * 1.7 + vec2(uTime * .15, -uTime * .1), 55u) * .6 + vnoise(w * vec2(4.1, 2.3) - uTime * .2, 58u) * .4);
      float foam = (1. - smoothstep(.05, .45, d)) * .8 + (1. - smoothstep(.3, .9 + 1.4 * surge, d)) * lace * .6;
      sc = mix(sc, vec3(.96, .97, .94), clamp(foam, 0., 1.) * .85 * (1. - .5 * uNight));
      g = mix(g, sc, sea); N = normalize(mix(N, vec3(0, 1, 0), sea));
    }
  }
  float sh = max(shade(vP, .3, false), strip * .8 * (1. - max(wet, sea)));
  float diff = clamp((dot(N, uSun) + .25) / 1.25, 0., 1.);
  vec3 col = g * (uAmb + uSunCol * diff * (1. - .65 * sh)) * mix(vec3(1), vec3(.88, .94, 1.06), sh * .6);
  col += g * lamps(vP);
  col += vec3(1., .8, .46) * reflection;
  col *= 1. - .55 * contact(vP, N);
  col += mix(vec3(1., .96, .86) * .35, vec3(.75, .85, 1.) * .9, uNight) * glint;
  // Mist lies low by the water in places: faint by day, gathering at dawn and dusk and on still nights, drifting.
  float hush = max(max((1. - smoothstep(.3, .6, uSun.y)) * (1. - uNight), uNight * .8), .3);
  float mist = smoothstep(.48, .7, vnoise(w * .012 + 3.7, 198u)) * mix(.4, 1., 1. - smoothstep(1., 16., W)) * hush;
  mist *= smoothstep(.3, .85, vnoise(w * vec2(.09, .14) + uTime * vec2(.05, .02), 199u) * .7 + vnoise(w * .3 - uTime * .035, 200u) * .45) * (1. - .85 * desert);
  // By night only a thin silver veil, lit by the moon, never a wash of colour over the fields.
  vec3 mc = mix(mix(vec3(.96, .95, .97), uSunCol * .5 + .5, .3 * (1. - smoothstep(.3, .6, uSun.y))), max(col * 1.35, vec3(.34, .37, .42)), uNight);
  col = mix(col, mc, mist * mix(.6, .45, uNight));
  o = onPaper(sp, col, vis);
}`;
const PART_IN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 iA; layout(location=3) in vec4 iB; layout(location=4) in vec4 iQ;
layout(location=5) in vec4 iC; layout(location=6) in vec4 iD;
uniform float uSway; uniform vec2 uWind, uOrigin; uniform float uClock;
uniform vec4 uCut[2];  // the room the visitor stands in: centre, yaw, how far open; half size, floor, wall stub
vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
// Inside a room its lid melts away and the walls nearer the eye drop to a stub, so the visitor can be seen.
vec3 place(out vec3 A, out float lid) {
  A = vec3(iD.x, iD.w, iD.y);
  vec3 p = iA.xyz + qrot(iQ, aPos * iB.xyz);
  float h = max(p.y - A.y, 0.);
  // The wind runs over the land in waves, and in slower gusts: whatever stands in the same place moves together, so a
  // meadow ripples downwind rather than every blade nodding to itself.
  vec2 wA = A.xz + uOrigin;
  float run = dot(wA, uWind), gust = .55 + .45 * sin(run * .09 - uClock * 1.1);
  p.xz += uWind * (sin(uClock * 1.7 + iD.z + run * .35) + .3) * gust * iB.w * h * h * .02 * uSway;
  p = A + (p - A) * grow(A);
  lid = 0.;
  int tag = int(iA.w + .5) >> 3;
  if (tag > 0 && uCut[0].w > 0.) {
    vec2 d = iA.xz - uCut[0].xy;
    float c = cos(uCut[0].z), s = sin(uCut[0].z), lx = c * d.x - s * d.y, lz = s * d.x + c * d.y;
    // The lid reaches a little further than the walls, to take eaves and porch hoods with it.
    float m = (tag & 1) != 0 ? 1.05 : .8;
    if (abs(lx) < uCut[1].x + m && abs(lz) < uCut[1].y + m) {
      // The eye looks from +z, so the front wall and whichever side wall turns towards it come down.
      bool eye = lz > uCut[1].y - .7 || (abs(s) > .05 && -sign(s) * lx > uCut[1].x - .7);
      if ((tag & 1) != 0) lid = uCut[0].w;
      else if (eye) p.y = min(p.y, mix(p.y, uCut[1].z + uCut[1].w, uCut[0].w));
    }
  }
  return p;
}`;
const PART_VS = HEAD + COMMON + PART_IN + `
out vec3 vP, vN, vL; out vec4 vC; flat out int vMat; out float vH, vLid;
void main() {
  vec3 A; vP = place(A, vLid);
  vN = normalize(qrot(iQ, aNrm / iB.xyz)); vL = aPos * 1.7 + iD.z * 3.1; vC = iC; vMat = int(iA.w + .5) & 7; vH = vP.y - A.y;
  gl_Position = uVP * vec4(vP, 1);
}`;
const PART_FS = HEAD_FS + COMMON + LIGHT + `
in vec3 vP, vN, vL; in vec4 vC; flat in int vMat; in float vH, vLid;
uniform vec3 uEye;
uniform vec4 uCoals;
out vec4 o;
void main() {
  vec2 sp = gl_FragCoord.xy / uView.z;
  float vis = veil(sp);
  if (vis <= 0. || vLid > .9 * vnoise(vP.xz * 3. + vP.y, 55u) + .05) discard;
  vec3 N = normalize(vN), c = vC.rgb;
  if (vMat == 1) {
    float n = vnoise(vL.xz * 1.6 + vL.y, 50u), m = vnoise(vL.xy * 1.6 - vL.z, 51u);
    N = normalize(N + .8 * vec3(n - .5, (m - .5) * .5, m - .5)); c *= .88 + .24 * n;
    // Grass catches the light at its tips.
    c *= 1. + vC.a * smoothstep(.02, .55, vH);
  } else if (vMat == 2) {
    float n = vnoise(vL.xz * 6. + vL.y * 4., 52u);
    N = normalize(N + .5 * vec3(n - .5, 0, vnoise(vL.xy * 6., 53u) - .5)); c *= .94 + .1 * n;
  } else if (vMat == 3) c *= .86 + .22 * vnoise(vL.xz * 2.5 + vL.y * 2., 54u);
  // Lift the lookup off the surface so a wall the sun grazes doesn't shadow itself in steps.
  float sh = shade(vP + normalize(vN) * .18, .25, true);
  float diff = smoothstep(-.25, .7, dot(N, uSun)) * (1. - .65 * sh);
  float ao = mix(.6, 1., smoothstep(0., 1.4, vH));
  float rim = pow(1. - max(dot(N, normalize(uEye - vP)), 0.), 3.) * .16;
  vec3 col = c * (uAmb * ao + uSunCol * (diff + rim)) + c * lamps(vP) * .6;
  // Low, warm light on the hands and sleeves as they come close to the skewers.
  if (uCoals.w > 0.) {
    vec3 d = uCoals.xyz - vP;
    float heat = uCoals.w * (1. - smoothstep(.12, .72, length(d)));
    col += (.18 + c) * vec3(.72, .32, .095) * heat * (.36 + .64 * max(0., dot(N, d) / max(length(d), .01)));
  }
  col *= 1. - .5 * contact(vP, normalize(vN));
  if (vMat == 4) col = mix(col, vec3(1., .8, .48) * 1.15, uLampK * vC.a);
  if (vMat == 5) col = mix(c, col, .45);
  if (vMat == 6) {
    // Glass: clear, but for pairs of diagonal glints that catch the sky, the way glass is drawn in a picture
    // book. Their edges break up in the paper grain; seen edge-on the pane mists over a little.
    float fr = pow(1. - abs(dot(N, normalize(uEye - vP))), 2.);
    col = mix(col, mix(vec3(1., .99, .95), vec3(.5, .56, .7), uNight), .55 + fr * .3);
    float g = fract(dot(vP, vec3(.42, .3, .42)) * .55 + vC.a * 7.31);
    float glint = max(1. - abs(g - .2) / .05, 0.) + .8 * max(1. - abs(g - .29) / .018, 0.);
    if (min(glint * 1.4, 1.) + .1 * fr < hashf(gl_FragCoord.xy, 57u) + .04) discard;
  }
  o = onPaper(sp, col, vis);
}`;
const SHADOW_VS = HEAD + COMMON + PART_IN + `
uniform vec3 uSun; uniform vec3 uShadowP;
out float vH;
void main() {
  vec3 A; float lid; vec3 p = place(A, lid);
  vH = (int(iA.w + .5) & 7) > 3 || lid > .5 ? -1. : (p.y + 2.) / 30.;
  gl_Position = vec4((p.xz - uSun.xz / uSun.y * p.y - uShadowP.xy) * uShadowP.z * 2., 0, 1);
}`;
const SHADOW_FS = HEAD + `in float vH; out vec4 o; void main() { if (vH < 0.) discard; o = vec4(1, vH, vH, 1); }`;
// Contact blobs, seen from straight above: x, y, z, strength; half width, half length, heading, kind (0 a soft
// oval, 1 a ring). The red is how dark, the green the height the thing stands at.
const BLOB_VS = HEAD + `
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iP; layout(location=2) in vec4 iS;
uniform vec4 uContactP;
out vec2 vUV; out vec3 vK;
void main() {
  vUV = aCorner * 1.15;
  vec2 l = vUV * iS.xy;
  float c = cos(iS.z), s = sin(iS.z);
  vec2 xz = iP.xz + vec2(c * l.x + s * l.y, c * l.y - s * l.x);
  vK = vec3(iP.w, iS.w, clamp((iP.y - uContactP.w + 12.) / 24., 0., 1.));
  gl_Position = vec4((xz - uContactP.xy) * uContactP.z * 2., 0, 1);
}`;
const BLOB_FS = HEAD + `
in vec2 vUV; in vec3 vK; out vec4 o;
void main() {
  float d = length(vUV);
  if (d > 1.05) discard;
  float a = vK.y > .5 ? 1. - smoothstep(.05, .2, abs(d - .74)) : pow(1. - smoothstep(.15, 1., d), 1.5);
  o = vec4(a * vK.x, vK.z, 0, 1);
}`;
const FULL_VS = HEAD + `void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0, 1); }`;
const BLUR_FS = HEAD + `
uniform sampler2D uSrc; uniform vec2 uDir; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy * abs(uDir.x + uDir.y);
  float r = 0., g = 0., ws = 0.;
  for (int i = -4; i <= 4; i++) {
    vec4 s = texture(uSrc, uv + uDir * float(i));
    float k = exp(-float(i * i) / 7.); r += s.r * k; ws += k; g = max(g, s.g);
  }
  o = vec4(r / ws, g, texture(uSrc, uv).b, 1);
}`;
const PAPER_FS = HEAD_FS + COMMON + `
out vec4 o;
void main() { o = vec4(paper(gl_FragCoord.xy / uView.z), 1); }`;
const GLOW_VS = HEAD + COMMON + `
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC;
uniform vec3 uRight, uUp; uniform vec4 uCut[2];
out vec2 vUV; out vec4 vC;
void main() {
  vUV = aCorner; vC = iC;
  vec2 d = iP.xz - uCut[0].xy;
  float c = cos(uCut[0].z), s = sin(uCut[0].z), lx = c * d.x - s * d.y, lz = s * d.x + c * d.y;
  // Lamps inside stay lit; the glow of the near windows and the floor above goes with the walls.
  if (abs(lx) < uCut[1].x + .8 && abs(lz) < uCut[1].y + .8) {
    bool eye = lz > uCut[1].y - .7 || (abs(s) > .05 && -sign(s) * lx > uCut[1].x - .7);
    if (iP.y > uCut[1].z + 2.3 || (eye && iP.y > uCut[1].z + uCut[1].w)) vC.a *= 1. - uCut[0].w;
  }
  gl_Position = uVP * vec4(iP.xyz + (uRight * aCorner.x + uUp * aCorner.y) * iP.w * grow(iP.xyz), 1);
}`;
const GLOW_FS = HEAD_FS + COMMON + `
in vec2 vUV; in vec4 vC; out vec4 o;
void main() {
  float r = dot(vUV, vUV), edge = veil(gl_FragCoord.xy / uView.z);
  o = vec4(vC.rgb * vC.a * exp(-r * 4.5) * (1. - smoothstep(.7, 1., r)) * edge, 1);
}`;
// Two thin banks of cloud below the carpet. Their quads lie flat in the world, so the tower
// and the whale break through the wash and the nearby bank passes faster than the fields.
const SCUD_VS = HEAD + COMMON + `
uniform vec2 uOrigin, uDrift;
uniform vec3 uTarget;
out vec2 vUV;
flat out vec2 vShape;
void main() {
  int i = gl_InstanceID / 2;
  float layer = float(gl_InstanceID & 1);
  vec2 drift = uDrift * (.55 + layer * .75) + layer * vec2(11., 8.);
  vec2 cell = floor((uTarget.xz - drift) / 16.) + vec2(i % 9 - 4, i / 9 - 4);
  vec2 key = cell + layer * 219.;
  vec2 jitter = vec2(hashf(key, 311u), hashf(key, 312u));
  vec2 centre = (cell + .13 + jitter * .74) * 16. + drift;
  float h = 4.2 + 3.1 * layer + jitter.y * 1.5, seed = hashf(key, 313u);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec2 offset = corner * vec2(3.2 + seed * 3.8, 1.5 + jitter.x * 1.5) * step(.42, hashf(key, 315u));
  offset.y += offset.x * (jitter.y - .5) * .36;
  vUV = corner * vec2(2.6, 1.45);
  vShape = vec2(seed, smoothstep(1., 4., uTarget.y - h) * (.47 + .22 * layer));
  vec2 p = centre + offset - uOrigin;
  gl_Position = uVP * vec4(p.x, h, p.y, 1.);
}`;
const SCUD_FS = HEAD_FS + COMMON + `
uniform float uNight, uClimb;
in vec2 vUV;
flat in vec2 vShape;
out vec4 o;
void main() {
  vec2 p = vUV;
  float seed = vShape.x;
  p.x *= seed < .5 ? -1. : 1.;
  float d = length((p - vec2(0., .26)) * vec2(.48, 2.2)) - 1.;
  d = min(d, length(p - vec2(-.95, .02)) - (.46 + .34 * seed));
  d = min(d, length(p - vec2(.85 - 1.35 * seed, -.04)) - (.58 + seed * .52));
  d = min(d, length(p - vec2(1.08, .16)) - (.75 - .32 * seed));
  float tooth = vnoise(p * 6. + seed * 30., 314u) - .5;
  d += .19 * tooth + .055 * grain();
  float fill = 1. - smoothstep(-.17, .08, d);
  float edge = (1. - smoothstep(.01, .085, abs(d + .065))) * smoothstep(-.32, .25, tooth);
  float a = (fill + edge * .26) * vShape.y * uClimb * veil(gl_FragCoord.xy / uView.z);
  vec3 colour = mix(vec3(1., .975, .9), vec3(.51, .56, .71), uNight);
  colour -= vec3(.15, .12, .07) * (smoothstep(-.25, .7, p.y) + 1.8 * edge) - .08 * tooth;
  o = vec4(colour * a, a);
}`;
const CLOUD_VS = HEAD + `
uniform vec4 uView, uBox;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  gl_Position = vec4(mix(uBox.xy, uBox.zw, c) / uView.xy * 2. - 1., 0, 1);
}`;
// A fair-weather cloud over the glen: overlapping puffs, softly joined, lit by the same sky as the land. Its shadow
// lies on the land below, smaller for being further off, and the cloud thins away where it drifts out over the page.
const CLOUD_FS = HEAD_FS + COMMON + `
uniform vec4 uPuff[12];  // centre (css px, y up), radius, and how far it stands out towards the eye
uniform vec4 uShade;     // where its shadow falls (css px from the cloud), how dark, and the cloud's own opacity
uniform vec4 uMid;       // the cloud's centre and size (css px, y up), and its shadow's scale beside it
uniform vec3 uSun, uSunCol, uAmb, uUp, uBack;
uniform float uSoft, uNight;
out vec4 o;
vec2 rel(vec2 p, vec4 b) { vec2 d = p - b.xy; d.y *= d.y < 0. ? 1.35 : 1.; return d; }
void main() {
  vec2 p = gl_FragCoord.xy / uView.z;
  float top = -1e9, cover = -1e9, dusk = 0.;
  for (int i = 0; i < 12; i++) {
    vec4 b = uPuff[i];
    if (b.z <= 0.) continue;
    vec2 d = rel(p, b), q = (p - uMid.xy - (b.xy - uMid.xy) * uMid.w - uShade.xy) / (b.z * uMid.w * vec2(1.4, .5));
    float d2 = dot(d, d);
    cover = max(cover, b.z - sqrt(d2));
    if (d2 < b.z * b.z) top = max(top, b.w + sqrt(b.z * b.z - d2));
    dusk += exp(-dot(q, q) * 1.5);
  }
  vec3 n = vec3(0); float ws = 0.;
  for (int i = 0; i < 12; i++) {
    vec4 b = uPuff[i];
    vec2 d = rel(p, b);
    float d2 = dot(d, d);
    if (b.z <= 0. || d2 >= b.z * b.z) continue;
    float h = sqrt(b.z * b.z - d2), w = exp((b.w + h - top) * uSoft);
    n += w * vec3(d, h) / b.z; ws += w;
  }
  float a = smoothstep(0., 1.2, cover) * uShade.w * (1. - smoothstep(-1., .5, winSD(p) / uMid.z));
  vec3 col = vec3(0);
  if (ws > 0.) {
    n /= ws;
    vec3 N = normalize(n.x * vec3(1, 0, 0) + n.y * uUp + n.z * uBack);
    float diff = smoothstep(-.3, .85, dot(N, uSun)), above = .5 + .5 * N.y;
    float under = 1. - smoothstep(-.85, .3, clamp((p.y - uMid.y) / uMid.z, -1., 1.) * .7 + n.y * .6);
    vec3 base = vec3(.985, .978, .962), lit = base * (uAmb * (.7 + .3 * above) + uSunCol * diff);
    col = mix(base, lit, .5) * mix(vec3(1), vec3(.8, .8, .93), under) * mix(vec3(1), vec3(.76, .77, .82), uNight) + grain() * .035;
  }
  float sa = uShade.z * (1. - exp(-dusk * 1.3)) * (1. - a) * veil(p);
  o = vec4(col * a + vec3(.28, .3, .42) * sa, a + sa);
}`;

// ---- finishing the looks -----------------------------------------------------------
// A half-size copy of the painted sheet, then a gaussian along one axis, for the soft and wide blurs a look uses.
const DOWN_FS = HEAD + `uniform sampler2D uSrc; uniform vec2 uRes; out vec4 o;
void main() { o = vec4(texture(uSrc, gl_FragCoord.xy / uRes).rgb, 1); }`;
const SOFT_FS = HEAD + `
uniform sampler2D uSrc; uniform vec2 uRes, uDir; out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec3 c = vec3(0); float ws = 0.;
  for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 16.); c += texture(uSrc, uv + uDir * float(i)).rgb * k; ws += k; }
  o = vec4(c / ws, 1);
}`;
// The finishing pass. It knows where on the land each pixel lies (from the depth), so it can shade the crevices, give
// each house its own grade, and set the house the visitor is at apart from the rest in the manner of its look:
// the diorama cuts each house's ground out of the page as a little block; golden hour holds the house in warm light
// while the land beyond softens into haze; the storybook paints the house in gouache and leaves the rest a pencil
// sketch on the paper.
const POST_FS = HEAD_FS + COMMON + `
uniform sampler2D uScene, uDepth, uSoft, uWide;
uniform mat4 uInv;
uniform vec2 uOrigin, uNF;  // where render space sits in the world; the near and far planes
uniform vec4 uArea[11], uReach[11], uTone[22];
uniform vec4 uFocus;        // the visitor's ground (x, z), how far round them the picture holds, the depth in focus
uniform vec3 uSun, uSunCol, uAmb;
uniform float uNight, uLook, uGrow;  // uGrow: how much wider (or, below 0, tighter) the look draws each house's ground
// The ground the visitor has been over (see Trail in map.js): 1 where it is painted for good, falling to 0 across the
// fringe ahead of it. uSeenBox maps the land onto it; uSeenK is how much the look heeds it, and how many of the eleven
// houses the visitor has found (0 to 1).
uniform sampler2D uSeen;
uniform vec4 uSeenBox;
uniform vec2 uSeenK;
out vec4 o;
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
float seen(vec2 w) {
  vec2 uv = (w - uSeenBox.xy) * uSeenBox.zw;
  if (uSeenK.x <= 0. || any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1)))) return 0.;
  return texture(uSeen, uv).r * uSeenK.x;
}
float lin(float d) { return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (d * 2. - 1.) * (uNF.y - uNF.x)); }
float depthAt(vec2 fc) { return texelFetch(uDepth, clamp(ivec2(fc), ivec2(0), textureSize(uDepth, 0) - 1), 0).r; }
vec3 posAt(vec2 fc, float d) {
  vec4 p = uInv * vec4(fc / vec2(textureSize(uDepth, 0)) * 2. - 1., d * 2. - 1., 1);
  return p.xyz / p.w;
}
float reach(vec2 w, int i) {
  vec2 a = uArea[i].xy, pa = w - a, ba = uReach[i].xy - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-3), 0., 1.)) - uReach[i].z - uReach[i].w - uGrow;
}
// How far a point of the land lies beyond the nearest house's ground, the visitor's, or the way they've come, in world
// units; with a ragged, hand-cut edge that stays put on the land.
float apart(vec2 w) {
  float d = length(w - uFocus.xy) - uFocus.z, s = seen(w);
  if (s > 0.) {
    float e = (.72 - s) * 34., h = max(8. - abs(d - e), 0.) / 8.;
    d = min(d, e) - h * h * 2.;
  }
  for (int i = 0; i < 11; i++) {
    float e = reach(w, i), h = max(8. - abs(d - e), 0.) / 8.;
    d = min(d, e) - h * h * 2.;
  }
  return d + (vnoise(w * .09, 70u) - .5) * 7. + (vnoise(w * .4, 71u) - .5) * 1.6;
}
float apartAt(vec2 fc) {
  float d = depthAt(fc);
  return d >= 1. ? 99. : apart(posAt(fc, d).xz + uOrigin);
}
// Each house's grade, blended by nearness so the light changes as the visitor walks from one to the next.
void tone(vec2 w, out vec4 lo, out vec4 hi) {
  lo = vec4(.4); hi = vec4(.4); float ws = .4;
  for (int i = 0; i < 11; i++) {
    float k = 1. - smoothstep(-4., 36., reach(w, i));
    lo += uTone[i * 2] * k; hi += uTone[i * 2 + 1] * k; ws += k;
  }
  lo /= ws; hi /= ws;
}
vec3 grade(vec3 c, vec4 lo, vec4 hi, float k) {
  float l = lum(c);
  vec3 g = mix(vec3(l), c, lo.w);
  g = (g - .45) * hi.w + .45;
  g *= mix(lo.rgb, hi.rgb, smoothstep(.05, .85, l));
  return max(mix(c, g, k), 0.);
}
vec3 normalAt(vec2 fc, vec3 P) {
  vec2 x = vec2(1, 0), y = vec2(0, 1);
  vec3 l = posAt(fc - x, depthAt(fc - x)), r = posAt(fc + x, depthAt(fc + x));
  vec3 b = posAt(fc - y, depthAt(fc - y)), t = posAt(fc + y, depthAt(fc + y));
  vec3 dx = distance(l, P) < distance(r, P) ? P - l : r - P, dy = distance(b, P) < distance(t, P) ? P - b : t - P;
  return normalize(cross(dx, dy));
}
// Shade in the crevices: how much of the hemisphere above a point the land around it hides, within R world units.
float occlusion(vec2 fc, vec3 P, vec3 N, float R) {
  float px = R * uView.w * uView.z * .8, occ = 0., j = hashf(fc, 61u) * 6.2832;
  for (int i = 0; i < 10; i++) {
    float t = (float(i) + .5) / 10., a = float(i) * 2.39996 + j;
    vec2 q = fc + vec2(cos(a), sin(a)) * px * sqrt(t);
    float dq = depthAt(q);
    if (dq >= 1.) continue;
    vec3 v = posAt(q, dq) - P;
    float l = length(v);
    occ += max(dot(v, N) / max(l, 1e-3) - .12, 0.) * (1. - smoothstep(R * .6, R * 1.6, l));
  }
  return clamp(occ * .18, 0., 1.);
}
// Ink where the depth folds: the outline of anything standing in front of something else.
float inkAt(vec2 fc, float z0) {
  float s = max(uView.z, 1.);
  float l = lin(depthAt(fc - vec2(s, 0))), r = lin(depthAt(fc + vec2(s, 0))), b = lin(depthAt(fc - vec2(0, s))), t = lin(depthAt(fc + vec2(0, s)));
  return smoothstep(.006, .03, abs(l + r + b + t - 4. * z0) / z0);
}
// A painter's flattening of the picture into strokes: each pixel takes the calmest of the four squares around it.
vec3 strokes(vec2 fc) {
  ivec2 sz = textureSize(uScene, 0) - 1;
  float s = max(floor(uView.z + .5), 1.);
  vec3 m0 = vec3(0), m1 = vec3(0), m2 = vec3(0), m3 = vec3(0), v0 = vec3(0), v1 = vec3(0), v2 = vec3(0), v3 = vec3(0);
  for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
    vec3 c = texelFetch(uScene, clamp(ivec2(fc + vec2(i, j) * s), ivec2(0), sz), 0).rgb, c2 = c * c;
    if (i <= 0 && j <= 0) { m0 += c; v0 += c2; }
    if (i >= 0 && j <= 0) { m1 += c; v1 += c2; }
    if (i <= 0 && j >= 0) { m2 += c; v2 += c2; }
    if (i >= 0 && j >= 0) { m3 += c; v3 += c2; }
  }
  m0 /= 16.; m1 /= 16.; m2 /= 16.; m3 /= 16.;
  float s0 = dot(v0 / 16. - m0 * m0, vec3(1)), s1 = dot(v1 / 16. - m1 * m1, vec3(1));
  float s2 = dot(v2 / 16. - m2 * m2, vec3(1)), s3 = dot(v3 / 16. - m3 * m3, vec3(1));
  vec3 c = m0; float best = s0;
  if (s1 < best) { best = s1; c = m1; }
  if (s2 < best) { best = s2; c = m2; }
  if (s3 < best) c = m3;
  return c;
}
void main() {
  vec2 fc = gl_FragCoord.xy, sp = fc / uView.z, uv = fc / vec2(textureSize(uScene, 0));
  vec3 base = texelFetch(uScene, ivec2(fc), 0).rgb;
  float vis = veil(sp), d0 = texelFetch(uDepth, ivec2(fc), 0).r;
  if (vis <= 0. || d0 >= 1.) { o = vec4(base, 1); return; }
  vec3 P = posAt(fc, d0), pg = paper(sp);
  vec2 w = P.xz + uOrigin;
  float z0 = lin(d0), d = apart(w);
  vec4 lo, hi; tone(w, lo, hi);
  vec3 N = normalAt(fc, P), col;
  float occ = occlusion(fc, P, N, 1.3), day = 1. - uNight;
  if (uLook < 1.5) {
    // The diorama: each house's ground is a little block cut out of the land and set down on the page.
    float aa = min(fwidth(d), .6) + 1e-3, m = 1. - smoothstep(-aa, aa, d);
    vec3 c = base;
    if (m > 0.) {
      // A tilt-shift lens: sharp at the visitor's depth, softening nearer and further, as in a photograph of a model.
      float f = uFocus.w, coc = clamp((abs(z0 - f) - .05 * f) / (.2 * f), 0., 1.);
      c = mix(mix(c, texture(uSoft, uv).rgb, smoothstep(0., .5, coc)), texture(uWide, uv).rgb, smoothstep(.5, 1., coc));
      c *= 1. - .55 * occ;
      c = grade(c, lo, hi, 1.);
      c = mix(vec3(lum(c)), c, 1.12) * mix(vec3(1), vec3(1.04, 1.01, .95), day);
      // The cut catches the light along its rim, like the edge of a card.
      c = mix(c, vec3(1, .98, .93), (1. - smoothstep(0., 2.4 / uView.w, -d)) * .5);
    }
    if (m < 1.) {
      // Beneath the block's front edge, its side: turf at the lip, then banded earth. Only what lies in front of the
      // block shows its side; a tree standing up past the block's far edge has none beneath it. Ground further from
      // every block than the side and shadow can reach is plain page, and skips the search.
      vec3 under = pg;
      if (d < 2.5 + 40. / uView.w) {
        float T = 1.7 * uView.w * uView.z * .67, side = 0., zh = posAt(fc, depthAt(fc)).z;
        for (int j = 1; j <= 8; j++) {
          vec2 q = fc + vec2(0, T * float(j) / 8.);
          float dq = depthAt(q);
          if (dq >= 1.) continue;
          vec3 wq = posAt(q, dq);
          if (wq.z < zh - .3 && apart(wq.xz + uOrigin) < 0.) { side = float(j) / 8.; break; }
        }
        if (side > 0.) {
          vec3 earth = mix(vec3(.6, .47, .34), vec3(.38, .29, .22), side);
          earth *= .93 + .07 * sin(side * 26. + vnoise(sp * vec2(.06, .4), 72u) * 4.);
          earth = mix(earth, vec3(.45, .55, .3), 1. - smoothstep(.06, .16, side));
          under = earth * (uAmb + uSunCol * (.45 + .4 * max(uSun.z, 0.))) * 1.25;
        } else {
          // The block's shadow on the page, down and to the right.
          float sh = 0.;
          for (int j = 0; j < 6; j++) {
            float a = float(j) * 1.047 + .5;
            vec2 q = fc - vec2(9, -15) * uView.z + vec2(cos(a), sin(a)) * 8. * uView.z + vec2(0, T * .6);
            sh += apartAt(q) < 0. ? 1. : 0.;
          }
          under = pg * (1. - .3 * sh / 6.);
        }
      }
      c = mix(under, c, m);
    }
    col = c;
  } else if (uLook < 2.5) {
    // Golden hour: the house held in a warm low light, the land beyond it softening into a cool mist.
    float far = smoothstep(-2., 20., d), near = 1. - far;
    vec3 soft = texture(uSoft, uv).rgb, wide = texture(uWide, uv).rgb;
    vec3 c = mix(base, mix(soft, wide, far), far * .85);
    c *= 1. - .5 * occ * (1. - .6 * far);
    c = grade(c, lo, hi, near);
    float l = lum(c);
    c *= mix(vec3(1), mix(vec3(.92, .96, 1.05), vec3(1.08, 1., .88), smoothstep(.2, .8, l)), day * near);
    // Only what is truly bright blooms: the sunlit tops, and the lamps at night.
    // The blurs carry the cream page in from the window's edge, so the glow is held back from that edge.
    float held = near * smoothstep(.7, 1., vis);
    vec3 glow = max(soft - .8, 0.) * 1.4 + max(wide - .74, 0.) * .9;
    c += glow * mix(vec3(1, .86, .62), vec3(1, .72, .42), uNight) * held * (1. + 2. * uNight);
    c = 1. - (1. - c) * (1. - soft * .1 * held);
    c = mix(c, c * c * (3. - 2. * c), .25 * near);
    // Past the house's ground the land goes grey and soft in a mist.
    c = mix(c, mix(vec3(lum(c)), c, .3), far * .8);
    c = mix(c, mix(vec3(.87, .88, .87), vec3(.19, .21, .3), uNight), far * .5);
    // Low sun spilling in over the window's top corner on the sun's side.
    vec2 q = (sp - uWin.xy) / max(uWin.zw, vec2(1)) - vec2(uSun.x < 0. ? -1.1 : 1.1, 1.2);
    c += vec3(1, .74, .45) * exp(-length(q * vec2(.8, 1.)) * 1.8) * .12 * day;
    col = c;
  } else {
    // The storybook: the house painted in gouache and inked; past its ground the paint runs out into a pencil sketch.
    // Rotated octaves, so the wash's ragged edge never shows the square grid its noise is built on.
    mat2 R = mat2(.8, -.6, .6, .8);
    vec2 bp = R * sp * .045;
    float bleed = (vnoise(bp, 77u) - .5) * 3.2 + (vnoise(R * bp * 2.3 + 5.1, 78u) - .5) * 1.4 + (vnoise(R * R * bp * 5.7 - 2.3, 80u) - .5) * .6;
    float e = d + bleed, m = 1. - smoothstep(-1.3, 1.3, e);
    float rim = smoothstep(-4., -.8, e) * m;
    float ink = inkAt(fc, z0);
    vec3 c = pg;
    if (m > 0.) {
      vec2 wob = (vec2(vnoise(sp * .045, 73u), vnoise(sp * .045 + 9., 74u)) - .5) * 4. * uView.z;
      c = grade(strokes(fc + wob), lo, hi, 1.) * (1. - .4 * occ);
      c = mix(vec3(lum(c)), c, 1.1);
      float l = lum(c), tooth = vnoise(sp / 2.2, 8u) + .5 * vnoise(sp / .9, 75u) - .75;
      c *= 1. + tooth * .22 * (1. - l);
      // Pigment pools where the wash dried, a darker tide line at its edge.
      c *= 1. - .16 * rim * rim;
      c = mix(c, vec3(.27, .2, .16), ink * .85);
    }
    float t = clamp(1. - lum(base) * 1.2, 0., 1.);
    vec2 hp = sp + (vnoise(sp * .02, 76u) - .5) * 10.;
    float h1 = abs(fract((hp.x + hp.y * .6) / 8.) - .5) * 2., h2 = abs(fract((hp.x - hp.y * .8) / 10.) - .5) * 2.;
    float g = (1. - smoothstep(.12, .3, h1)) * smoothstep(.18, .45, t) + (1. - smoothstep(.1, .26, h2)) * smoothstep(.5, .75, t);
    g *= .6 + .4 * vnoise(sp * .05, 79u);
    // The pencil grows surer with every house found, and a thin wash of the land's own colour runs out ahead of the
    // paint wherever the visitor has been close by.
    float ahead = smoothstep(.02, .6, seen(w)), sure = uSeenK.y;
    vec3 sketch = mix(pg, vec3(.36, .36, .4), clamp(g * (.3 + .14 * sure + .08 * ahead) + ink * (.6 + .15 * sure), 0., .85));
    sketch = mix(sketch, sketch * mix(vec3(1), base / max(lum(base), .05), .35 + .25 * ahead), .3 + .3 * ahead + .12 * sure);
    col = mix(sketch, c, m);
  }
  o = vec4(mix(pg, col, sqrt(vis)), 1);
}`;

// ---- light through the day --------------------------------------------------------
const KEYS = [
  [0, [0.2, 0.25, 0.42], [0.17, 0.2, 0.36]], [4.5, [0.2, 0.25, 0.42], [0.2, 0.22, 0.38]], [6, [0.55, 0.4, 0.33], [0.55, 0.55, 0.66]],
  [8, [0.5, 0.46, 0.4], [0.55, 0.56, 0.6]], [13, [0.46, 0.45, 0.42], [0.57, 0.59, 0.6]], [18, [0.55, 0.43, 0.3], [0.55, 0.54, 0.57]],
  [20.5, [0.38, 0.27, 0.33], [0.4, 0.4, 0.55]], [22, [0.2, 0.25, 0.42], [0.2, 0.23, 0.4]], [24, [0.2, 0.25, 0.42], [0.17, 0.2, 0.36]],
];
const ss = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
export function sky(hour) {
  const h = ((hour % 24) + 24) % 24;
  let k = 0;
  while (KEYS[k + 1][0] < h) k++;
  const [h0, s0, a0] = KEYS[k], [h1, s1, a1] = KEYS[k + 1], t = ss(h0, h1, h);
  const night = h < 12 ? 1 - ss(5, 6.5, h) : ss(19.5, 21.5, h);
  const a = (Math.PI * (Math.min(Math.max(h, 6), 20) - 6)) / 14;
  const day = norm([Math.cos(a), Math.max(Math.sin(a), 0) * 0.95 + 0.28, 0.55]), moon = norm([-0.45, 0.85, 0.35]);
  return {
    sun: norm(day.map((v, i) => v + (moon[i] - v) * night)), night,
    sunCol: s0.map((v, i) => v + (s1[i] - v) * t), amb: a0.map((v, i) => v + (a1[i] - v) * t),
  };
}

// ---- clouds ---------------------------------------------------------------------
// Fair-weather clouds over the glen: a flat-bottomed row of puffs with bigger ones heaped on top and a few standing
// forward. Puffs are [x, y, radius, forwardness] in units of the cloud's size.
function cloudShape(R) {
  const puffs = [], heap = R();
  const row = (n, span, y, r, z) => {
    for (let i = 0; i < n; i++) puffs.push([(n > 1 ? i / (n - 1) - 0.5 : 0) * span + (R() - 0.5) * 0.16, y + (R() - 0.5) * 0.08, r[0] + R() * (r[1] - r[0]), z]);
  };
  const long = 1 - heap;
  row(4 + (R() < 0.5 ? 1 : 0), 2.2 + long * 1.1, -0.2, [0.34, 0.44], 0);
  row(3 + (R() < 0.4 ? 1 : 0), 1.4 + long * 0.7, 0.14, [0.42, 0.52], 0.08);
  row(1 + (heap > 0.45 ? 1 : 0), 0.4 + heap * 0.4, 0.4 + heap * 0.12, [0.42, 0.56], 0.12);
  row(1 + (R() < 0.5 ? 1 : 0), 1 + R() * 0.5, -0.14, [0.3, 0.38], 0.36);
  return puffs.slice(0, 12);
}
// The sky over the glen is a loose grid of cells carried along on the wind. Each cell grows a cloud somewhere inside
// itself, lets it drift and billow a while on a heading and pace slightly its own, then lets it thin away puff by
// puff; the next one it grows has a new shape, height and spot, and now and then the cell stays clear for a spell.
const SKY = { cell: 30, speed: 0.34, clear: 0.3 };
export function makeClouds(R) {
  return { seed: (R() * 4294967296) >>> 0, cache: new Map() };
}
function cloudAt(sky, i, j, t) {
  const C = SKY.cell, s = sky.seed;
  const cell = rng((s ^ Math.imul(i + 4099, 0x27d4eb2d) ^ Math.imul(j + 4099, 0x165667b1)) >>> 0);
  const life = 110 + cell() * 130, at = t / life + cell(), gen = Math.floor(at), key = `${i},${j},${gen}`;
  let c = sky.cache.get(key);
  if (!c) {
    const R = rng((s ^ Math.imul(i + 4099, 0x9e3779b1) ^ Math.imul(j + 4099, 0x85ebca6b) ^ Math.imul(gen + 7, 0xc2b2ae35)) >>> 0);
    const turn = (R() - 0.5) * 0.7, pace = (R() - 0.5) * 0.5, puffs = cloudShape(R);
    c = {
      gone: R() < SKY.clear, x: (i + 0.15 + R() * 0.7) * C, z: (j + 0.15 + R() * 0.7) * C, y: 9 + R() * 3.5, k: 0.85 + R() * 0.5,
      turn, pace, ph: R() * 6.28, puffs, th: puffs.map(() => R() * 0.3),
    };
    if (sky.cache.size > 120) sky.cache.clear();
    sky.cache.set(key, c);
  }
  return { c, u: at - gen, age: (at - gen) * life };
}

// ---- the renderer -------------------------------------------------------------
function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`agent(fleet) shader: ${gl.getShaderInfoLog(s)}`);
  return s;
}
function link(gl, vs, fs) {
  const p = gl.createProgram(), a = compile(gl, gl.VERTEX_SHADER, vs), b = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`agent(fleet) program: ${gl.getProgramInfoLog(p)}`);
  gl.deleteShader(a); gl.deleteShader(b);
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const name = gl.getActiveUniform(p, i).name;
    u[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}
// The inverse of a column-major 4x4 matrix.
function invert(m, out) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06, k = det ? 1 / det : 0;
  out.set([
    (a11 * b11 - a12 * b10 + a13 * b09) * k, (a02 * b10 - a01 * b11 - a03 * b09) * k, (a31 * b05 - a32 * b04 + a33 * b03) * k, (a22 * b04 - a21 * b05 - a23 * b03) * k,
    (a12 * b08 - a10 * b11 - a13 * b07) * k, (a00 * b11 - a02 * b08 + a03 * b07) * k, (a32 * b02 - a30 * b05 - a33 * b01) * k, (a20 * b05 - a22 * b02 + a23 * b01) * k,
    (a10 * b10 - a11 * b08 + a13 * b06) * k, (a01 * b08 - a00 * b10 - a03 * b06) * k, (a30 * b04 - a31 * b02 + a33 * b00) * k, (a21 * b02 - a20 * b04 - a23 * b00) * k,
    (a11 * b07 - a10 * b09 - a12 * b06) * k, (a00 * b09 - a01 * b07 + a02 * b06) * k, (a31 * b01 - a30 * b03 - a32 * b00) * k, (a20 * b03 - a21 * b01 + a22 * b00) * k,
  ]);
  return out;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: true, depth: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.chunks = new Map();
    this.sets = { static: null, dynamic: null, interior: null };
    // Inside a house: its own room is drawn instead of the glen, and the land and sky are left out.
    this.indoors = false;
    this.glows = { data: new Float32Array(0), count: 0 };
    this.blobs = { count: 0 };
    this.lights = new Float32Array(32); this.cut = new Float32Array(8); this.wade = new Float32Array(4);
    this.clouds = null; this.puffs = new Float32Array(48); this.cloudA = {}; this.cloudB = {};
    this.origin = [0, 0];
    this.size = { W: 1, H: 1, dpr: 1 };
    this.scale = 1; this.slow = 0; this.fast = 0;
    this.win = { x: 0, y: 0, w: 1, h: 1, soft: 72, bleed: 0 };
    this.zoom = 1;
    // How far above and to the left of the window's middle the camera's target is drawn, in css px.
    this.lift = 0; this.slide = 0;
    this.vp = new Float32Array(16); this.inv = new Float32Array(16);
    this.look = 0; this.post = null;
    this.trail = null; this.seenTex = null; this.reachK = REACH.slice(); this.found = null; this.reduced = false;
    this.lost = false;
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.build(); this.lost = false; });
    this.build();
  }

  build() {
    const gl = this.gl;
    this.prog = {
      terrain: link(gl, TERRAIN_VS, TERRAIN_FS), part: link(gl, PART_VS, PART_FS), shadow: link(gl, SHADOW_VS, SHADOW_FS),
      blur: link(gl, FULL_VS, BLUR_FS), paper: link(gl, FULL_VS, PAPER_FS), glow: link(gl, GLOW_VS, GLOW_FS),
      cloud: link(gl, CLOUD_VS, CLOUD_FS), scud: link(gl, SCUD_VS, SCUD_FS),
      down: link(gl, FULL_VS, DOWN_FS), soft: link(gl, FULL_VS, SOFT_FS),
      post: link(gl, FULL_VS, POST_FS), blob: link(gl, BLOB_VS, BLOB_FS),
    };
    this.post = null;
    this.seenTex = null;
    if (this.trail) this.trail.dirty = true;
    this.empty = gl.createVertexArray();
    const grid = new Uint16Array(CHUNK * CHUNK * 6), N = CHUNK + 1;
    for (let j = 0, k = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++, k += 6) {
      const a = j * N + i;
      grid.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], k);
    }
    this.gridIndex = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gridIndex);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid, gl.STATIC_DRAW);
    this.meshes = meshData().map(m => {
      const vbo = gl.createBuffer(), ibo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
      const out = { count: m.index.length, sets: {} };
      for (const kind of ["static", "dynamic", "interior"]) {
        const vao = gl.createVertexArray(), inst = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        gl.bindBuffer(gl.ARRAY_BUFFER, inst);
        for (let a = 0; a < 5; a++) {
          gl.enableVertexAttribArray(2 + a); gl.vertexAttribPointer(2 + a, 4, gl.FLOAT, false, PART_FLOATS * 4, a * 16); gl.vertexAttribDivisor(2 + a, 1);
        }
        if (!ibo.bound) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW); ibo.bound = true; }
        else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        out.sets[kind] = { vao, inst, count: 0 };
      }
      return out;
    });
    this.glowVao = gl.createVertexArray(); this.glowBuf = gl.createBuffer();
    gl.bindVertexArray(this.glowVao);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
    this.blobVao = gl.createVertexArray(); this.blobBuf = gl.createBuffer();
    gl.bindVertexArray(this.blobVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.blobBuf);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    this.shadowSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 1024);
    this.targets = [0, 1, 2].map(() => {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.shadowSize, this.shadowSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const c of this.chunks.values()) this.uploadChunk(c);
    for (const kind of ["static", "dynamic", "interior"]) if (this.sets[kind]) this.upload(kind, this.sets[kind]);
  }

  uploadChunk(c) {
    const gl = this.gl;
    c.vao = gl.createVertexArray(); c.buf = gl.createBuffer();
    gl.bindVertexArray(c.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf); gl.bufferData(gl.ARRAY_BUFFER, c.verts, gl.STATIC_DRAW);
    const S = VERT_FLOATS * 4;
    [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40], [4, 3, 56]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, S, off); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gridIndex);
    gl.bindVertexArray(null);
  }
  addChunk(chunk) {
    const key = `${chunk.cx},${chunk.cz}`;
    if (this.chunks.has(key)) return;
    const c = { ox: chunk.ox, oz: chunk.oz, verts: chunk.verts };
    this.uploadChunk(c);
    this.chunks.set(key, c);
  }
  dropChunk(key) {
    const c = this.chunks.get(key);
    if (!c) return;
    this.gl.deleteBuffer(c.buf); this.gl.deleteVertexArray(c.vao);
    this.chunks.delete(key);
  }
  // A part set is { arrays: Float32Array[MESHES], counts: number[MESHES] } in render space.
  upload(kind, set) {
    const gl = this.gl;
    this.sets[kind] = set;
    this.meshes.forEach((m, i) => {
      const s = m.sets[kind];
      s.count = set.counts[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, s.inst);
      gl.bufferData(gl.ARRAY_BUFFER, set.arrays[i].subarray(0, Math.max(s.count, 1) * PART_FLOATS), kind === "dynamic" ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    });
  }
  uploadGlows(data, count) {
    const gl = this.gl;
    this.glows.count = count;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, Math.max(count, 1) * GLOW_FLOATS), gl.DYNAMIC_DRAW);
  }
  // Contact blobs, 8 floats each (see BLOB_VS), in render space.
  uploadBlobs(data, count) {
    const gl = this.gl;
    this.blobs.count = count;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.blobBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, Math.max(count, 1) * 8), gl.DYNAMIC_DRAW);
  }

  // Which look finishes the picture (one of LOOKS); anything unknown is the plain one.
  setLook(name) {
    this.look = Math.max(LOOKS.indexOf(name), 0);
    if (!this.look) this.dropPost();
  }
  get lookName() { return LOOKS[this.look]; }
  // How much tighter than its full reach the look draws each house's ground (the diorama cuts a smaller block).
  get grow() { return this.look === 1 ? -5 : 0; }
  // The middle of the house ground that (x, z) stands on, and how surely it stands there (1 inside, 0 well clear).
  hold(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < STATIONS.length; i++) {
      const ax = AREAS[i * 4], az = AREAS[i * 4 + 1], bx = REACH[i * 4] - ax, bz = REACH[i * 4 + 1] - az;
      const t = Math.min(Math.max(((x - ax) * bx + (z - az) * bz) / Math.max(bx * bx + bz * bz, 1e-3), 0), 1);
      const d = Math.hypot(x - ax - bx * t, z - az - bz * t) - REACH[i * 4 + 2] - this.grow;
      if (d < bd) { bd = d; best = i; }
    }
    const k = Math.min(Math.max(1 - bd / 10, 0), 1);
    return [(AREAS[best * 4] + REACH[best * 4]) / 2, (AREAS[best * 4 + 1] + REACH[best * 4 + 1]) / 2, k * k * (3 - 2 * k)];
  }
  // The ground the visitor has been over (a Trail from map.js), which the storybook paints in for good; and the
  // houses they have found, whose grounds open out wider than the rest.
  setSeen(trail) {
    this.trail = trail;
    if (trail) trail.dirty = true;
  }
  setFound(ids) {
    this.found = STATIONS.map(s => (ids.has(s.id) ? 1 : 0));
  }
  seenTexture() {
    const gl = this.gl, T = this.trail;
    if (!T || (this.seenTex && !T.dirty)) return this.seenTex;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (!this.seenTex) {
      this.seenTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.seenTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, T.w, T.h, 0, gl.RED, gl.UNSIGNED_BYTE, T.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this.seenTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, T.w, T.h, gl.RED, gl.UNSIGNED_BYTE, T.data);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    T.dirty = false;
    return this.seenTex;
  }
  // A found house's ground opens out over a second or so rather than all at once.
  bloom() {
    const now = performance.now(), dt = Math.min((now - (this.bloomAt || now)) / 1000, 0.1), R = this.reachK;
    this.bloomAt = now;
    let found = 0;
    for (let i = 0; i < STATIONS.length; i++) {
      const to = this.found?.[i] ? 10 : 0;
      found += this.found?.[i] || 0;
      R[i * 4 + 3] = this.reduced ? to : R[i * 4 + 3] + Math.sign(to - R[i * 4 + 3]) * Math.min(Math.abs(to - R[i * 4 + 3]), dt * 8);
    }
    return found / STATIONS.length;
  }
  dropPost() {
    const gl = this.gl, P = this.post;
    if (!P) return;
    for (const f of P.fbos) gl.deleteFramebuffer(f);
    for (const t of P.texs) gl.deleteTexture(t);
    for (const r of P.rbs) gl.deleteRenderbuffer(r);
    this.post = null;
  }
  // The hidden sheets a look paints into: a multisampled one, its resolved colour and depth, and three half-size ones
  // for the blurs.
  postTargets(w, h) {
    const gl = this.gl, P = { w, h, fbos: [], texs: [], rbs: [] };
    const tex = (iw, ih, fmt, type, base, filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, iw, ih, 0, base, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      P.texs.push(t);
      return t;
    };
    const fbo = (color, depth) => {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      P.fbos.push(f);
      P.ok = (P.ok ?? true) && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      return f;
    };
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
    const rb = fmt => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      P.rbs.push(r);
      return r;
    };
    const ms = gl.createFramebuffer(), msColor = rb(gl.RGBA8), msDepth = rb(gl.DEPTH_COMPONENT24);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msDepth);
    P.fbos.push(ms); P.ms = ms;
    P.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    P.color = tex(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, gl.RGBA, gl.LINEAR);
    P.depth = tex(w, h, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT, gl.DEPTH_COMPONENT, gl.NEAREST);
    P.scene = fbo(P.color, P.depth);
    P.hw = Math.max(1, Math.ceil(w / 2)); P.hh = Math.max(1, Math.ceil(h / 2));
    P.half = [0, 1, 2].map(() => { const t = tex(P.hw, P.hh, gl.RGBA8, gl.UNSIGNED_BYTE, gl.RGBA, gl.LINEAR); return { tex: t, fbo: fbo(t) }; });
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.post = P;
    if (!P.ok) { this.dropPost(); this.look = 0; }
    return this.post;
  }
  // Resolve the hidden sheet, blur it twice at half size, and finish the picture onto the canvas in the look's manner.
  finish(common, L, target) {
    const gl = this.gl, P = this.post, { w, h, hw, hh } = P, [A, B, C] = P.half;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.scene);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE1);
    gl.viewport(0, 0, hw, hh);
    const pass = (pr, src, dst, vals) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.useProgram(pr.p);
      gl.uniform1i(pr.u.uSrc, 1);
      this.uni(pr, { uRes: [hw, hh], ...vals });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const soft = this.prog.soft;
    pass(this.prog.down, P.color, A, {});
    pass(soft, A.tex, B, { uDir: [1.2 / hw, 0] }); pass(soft, B.tex, A, { uDir: [0, 1.2 / hh] });
    pass(soft, A.tex, B, { uDir: [3.5 / hw, 0] }); pass(soft, B.tex, C, { uDir: [0, 3.5 / hh] });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    const pr = this.prog.post;
    gl.useProgram(pr.p);
    const book = this.look === 3, T = book ? this.trail : null;
    gl.activeTexture(gl.TEXTURE5);
    const seen = T ? this.seenTexture() : null;
    [[P.color, "uScene"], [P.depth, "uDepth"], [A.tex, "uSoft"], [C.tex, "uWide"], [seen, "uSeen"]].forEach(([t, name], i) => {
      gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u[name], 1 + i);
    });
    const sure = book ? this.bloom() : 0;
    this.uni(pr, {
      ...common, uInv: this.inv, uOrigin: this.origin, uNF: this.nf, uArea: AREAS, uStudy: STUDY_AT, uReach: book ? this.reachK : REACH, uTone: TONE,
      uFocus: [target[0], target[2], this.indoors ? 60 : this.look === 1 ? 8 : book ? 18 : 12, this.D], uGrow: this.grow,
      uSun: L.sun, uSunCol: L.sunCol, uAmb: L.amb, uNight: L.night, uLook: this.look,
      uSeenBox: T ? [T.x0, T.z0, 1 / (T.w * T.cell), 1 / (T.h * T.cell)] : [0, 0, 1, 1], uSeenK: [seen ? 1 : 0, sure],
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (let i = 5; i >= 1; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.activeTexture(gl.TEXTURE0);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }

  resize(W, H, dpr) {
    const was = this.size;
    this.size = { W: Math.max(W, 1), H: Math.max(H, 1), dpr: Math.min(dpr || 1, 1.5) };
    if (this.size.W !== was.W || this.size.H !== was.H || this.size.dpr !== was.dpr) {
      // A new size is judged afresh: the frames around it (full screen's own animation among them) don't count against it,
      // and it starts at the sharpest scale that paints fewer pixels than the last size that ran slow.
      this.born = undefined; this.slow = 0; this.fast = 0;
      if (this.slowPx) {
        let s = 1;
        while (s > 0.6 && this.px(s) > this.slowPx * 0.76) s *= 0.85;
        this.scale = Math.max(0.6, s);
      }
    }
    this.applySize();
  }
  px(s) { const { W, H, dpr } = this.size; return W * H * (dpr * s) ** 2; }
  applySize() {
    const { W, H, dpr } = this.size, s = dpr * this.scale;
    const w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  // The painted window, in css px from the top left of the canvas.
  // The window is what the visitor sees; bleed pushes its painted edge that much further out (as a share of its size),
  // so full screen is all glen, its corners and fade past the screen's edge.
  setWindow(x, y, w, h, soft = 72, bleed = 0) { this.win = { x, y, w: Math.max(w, 1), h: Math.max(h, 1), soft, bleed }; }
  setOrigin(x, z) { this.origin = [x, z]; }
  // The room the visitor is inside, in world coordinates, and how far it has opened (0 shut, 1 open).
  setCut(room, k) {
    const c = this.cut;
    if (!room || k <= 0) { c.fill(0); return; }
    c[0] = room.x - this.origin[0]; c[1] = room.z - this.origin[1]; c[2] = room.yaw; c[3] = k;
    c[4] = room.hw; c[5] = room.hd; c[6] = room.y; c[7] = room.stub;
  }
  setLights(list) {
    this.lights.fill(0);
    list.slice(0, 8).forEach((l, i) => this.lights.set(l, i * 4));
  }
  get ppu() { return Math.min(Math.max(Math.sqrt(this.win.w * this.win.h) / 36, 18), 34) * this.zoom; }
  // How far from its target, along either axis, the window sees across level ground at a given zoom.
  reach(zoom) {
    const { W, H } = this.size, w = this.win, s = Math.sin(PITCH), c = Math.cos(PITCH);
    const D = H / (2 * (this.ppu / this.zoom) * zoom * TAN), shift = [((w.x + w.w / 2) / W) * 2 - 1, 1 - ((w.y + w.h / 2) / H) * 2];
    let far = 0;
    for (const [sx, sy] of [[w.x, w.y], [w.x + w.w, w.y], [w.x, w.y + w.h], [w.x + w.w, w.y + w.h]]) {
      const d = this.ray(sx, sy, shift), t = (-D * s) / Math.min(d[1], -1e-3);
      far = Math.max(far, Math.abs(t * d[0]), Math.abs(D * c + t * d[2]));
    }
    return far;
  }

  camera(target) {
    const { W, H } = this.size, win = this.win, ppu = this.ppu;
    const D = H / (2 * ppu * TAN), s = Math.sin(PITCH), c = Math.cos(PITCH);
    const T = [target[0] - this.origin[0], target[1], target[2] - this.origin[1]];
    const E = [T[0], T[1] + D * s, T[2] + D * c];
    const V = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, -E[0], -(c * E[1] - s * E[2]), -(s * E[1] + c * E[2]), 1];
    const wx = ((win.x + win.w / 2 - this.slide) / W) * 2 - 1, wy = 1 - ((win.y + win.h / 2 - this.lift) / H) * 2;
    const f = 1 / TAN, n = 5, far = Math.max(220, D * 3);
    const P = [f / (W / H), 0, 0, 0, 0, f, 0, 0, -wx, -wy, (far + n) / (n - far), -1, 0, 0, (2 * far * n) / (n - far), 0];
    for (let col = 0; col < 4; col++) for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += P[k * 4 + r] * V[col * 4 + k];
      this.vp[col * 4 + r] = v;
    }
    if (this.look) invert(this.vp, this.inv);
    Object.assign(this, { T, E, D, nf: [n, far], shift: [wx, wy], ppuNow: ppu, up: [0, c, -s] });
  }
  // World position to css px (top left origin). w <= 0 means behind the eye.
  project(x, y, z, out = {}) {
    const m = this.vp, { W, H } = this.size, px = x - this.origin[0], pz = z - this.origin[1];
    const cx = m[0] * px + m[4] * y + m[8] * pz + m[12], cy = m[1] * px + m[5] * y + m[9] * pz + m[13];
    const cw = m[3] * px + m[7] * y + m[11] * pz + m[15];
    out.x = (cx / cw * 0.5 + 0.5) * W; out.y = (0.5 - (cy / cw) * 0.5) * H; out.w = cw;
    return out;
  }
  // The eye's ray through a css px, for a window centred by the given projection shift.
  ray(sx, sy, shift = this.shift) {
    const { W, H } = this.size, s = Math.sin(PITCH), c = Math.cos(PITCH);
    const dx = ((sx / W) * 2 - 1 - shift[0]) * (W / H) * TAN, dy = (1 - (sy / H) * 2 - shift[1]) * TAN;
    return [dx, c * dy - s, -s * dy - c];
  }
  // Css px to the world point on the ground beneath it.
  unproject(sx, sy, heightAt = () => 0) {
    if (!this.E) return null;
    const dir = this.ray(sx, sy), E = this.E;
    let h = 0, x = 0, z = 0;
    for (let k = 0; k < 4; k++) {
      const t = (h - E[1]) / dir[1];
      x = E[0] + t * dir[0]; z = E[2] + t * dir[2];
      h = heightAt(x + this.origin[0], z + this.origin[1]);
    }
    return [x + this.origin[0], z + this.origin[1]];
  }

  adapt(now, busy) {
    const dt = now - (this.last ?? now);
    this.last = now;
    if (busy || dt <= 0 || dt > 120 || now - (this.born ??= now) < 2500) return;
    if (dt > 24) {
      this.fast = 0;
      if (++this.slow > 24 && this.scale > 0.6) {
        this.slowPx = this.px(this.scale); this.scale = Math.max(0.6, this.scale * 0.85); this.slow = 0; this.applySize();
      }
    } else {
      this.slow = Math.max(0, this.slow - 1);
      const next = Math.min(1, this.scale / 0.85);
      // It climbs back a step after a long easy run, but never to as many pixels as last ran slow.
      if (dt < 18 && ++this.fast > 240 && next > this.scale && !(this.px(next) > (this.slowPx ?? Infinity) * 0.95)) { this.scale = next; this.fast = 0; this.applySize(); }
    }
  }
  uni(pr, vals) {
    const gl = this.gl;
    for (const k in vals) {
      const loc = pr.u[k], v = vals[k];
      if (loc == null) continue;
      if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2fv(loc, v);
      else if (v.length === 3) gl.uniform3fv(loc, v);
      else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
      else gl.uniform4fv(loc, v);
    }
    if (pr.u.uShadow) gl.uniform1i(pr.u.uShadow, 0);
    if (pr.u.uContact) gl.uniform1i(pr.u.uContact, 1);
  }
  // Meshes from..to-1; the fine ones (grass, petals) start at FINE.
  drawParts(from = 0, to = MESHES) {
    const gl = this.gl;
    const kinds = this.indoors ? INDOOR_SETS : OUTDOOR_SETS;
    for (const [i, m] of this.meshes.entries()) for (const kind of kinds) {
      if (i < from || i >= to) continue;
      const s = m.sets[kind];
      if (!s.count) continue;
      gl.bindVertexArray(s.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, s.count);
    }
  }

  // One painted frame. target is the world point the window centres on.
  frame({ target, hour, time, now = performance.now(), winScale = 1, wind = [1, 0.35], sway = 1, busy = false, lift = 0, beacon, coals }) {
    if (this.lost) return;
    this.adapt(now, busy);
    const gl = this.gl, { W, H } = this.size, cw = this.canvas.width, ch = this.canvas.height;
    this.camera(target);
    const L = sky(hour), sun = L.sun, T = this.T, size = this.shadowSize, clock = time % 3600;
    const ext = Math.hypot(this.win.w, this.win.h) / this.ppuNow, S = Math.min(Math.max(ext + 50, 90), 170);
    const shadowP = [T[0] - (sun[0] / sun[1]) * T[1], T[2] - (sun[2] / sun[1]) * T[1], 1 / S];
    const contactP = [T[0], T[2], 1 / Math.min(Math.max(ext * 1.05 + 10, 40), 140), T[1]];
    const common = {
      uVP: this.vp, uWin: [this.win.x + this.win.w / 2, H - (this.win.y + this.win.h / 2), (this.win.w / 2) * (1 + this.win.bleed), (this.win.h / 2) * (1 + this.win.bleed)],
      uView: [W, H, cw / W, this.ppuNow], uWinScale: winScale, uFeather: Math.max(this.win.soft, 1), uIndoors: this.indoors ? 1 : 0,
    };
    // Indoors after dark the rooms are lamplit, warm and close, rather than blue with the moon through the windows.
    const warm = (c, to, k) => c.map((v, i) => v + (to[i] - v) * k), inK = this.indoors ? L.night : 0;
    const light = {
      uSun: sun, uSunCol: warm(L.sunCol, [0.32, 0.25, 0.18], 0.7 * inK), uAmb: warm(L.amb, [0.46, 0.38, 0.3], 0.75 * inK), uNight: L.night,
      uLampK: this.indoors ? Math.max(L.night, 0.45) : L.night, uTime: clock, uShadowP: shadowP, uLight: this.lights, uContactP: contactP,
    };
    const motion = { uWind: wind, uSway: sway, uClock: clock, uCut: this.cut };
    this.light = L;

    // Shadows: highest occluder along each sun ray, then a soft blur.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[0].fbo);
    gl.viewport(0, 0, size, size);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
    gl.useProgram(this.prog.shadow.p);
    this.uni(this.prog.shadow, { ...common, ...motion, uOrigin: this.origin, uSun: sun, uShadowP: shadowP });
    this.drawParts(0, FINE);
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    gl.useProgram(this.prog.blur.p);
    gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.prog.blur.u.uSrc, 0);
    [[1, [1 / size, 0]], [0, [0, 1 / size]]].forEach(([to, dir]) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[to].fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.targets[1 - to].tex);
      gl.uniform2fv(this.prog.blur.u.uDir, dir);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    // Contact: a soft dark under each foot and hoof, straight down.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[2].fbo);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.blobs.count) {
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
      gl.useProgram(this.prog.blob.p);
      this.uni(this.prog.blob, { uContactP: contactP });
      gl.bindVertexArray(this.blobVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.blobs.count);
      gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    }

    // The page, then the land inside the window, then everything standing on it; into a hidden sheet when a look
    // finishes the picture.
    if (this.look && (!this.post || this.post.w !== cw || this.post.h !== ch)) { this.dropPost(); this.postTargets(cw, ch); }
    const P = this.look ? this.post : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, P ? P.ms : null);
    gl.viewport(0, 0, cw, ch);
    gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog.paper.p);
    this.uni(this.prog.paper, common);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, this.targets[0].tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.targets[2].tex); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const tp = this.prog.terrain;
    gl.useProgram(tp.p);
    this.uni(tp, { ...common, ...light, ...motion, uOrigin: this.origin, uArea: AREAS, uStudy: STUDY_AT, uWade: this.wade, uBeacon: beacon });
    if (!this.indoors) for (const c of this.chunks.values()) {
      gl.uniform2f(tp.u.uChunk, c.ox - this.origin[0], c.oz - this.origin[1]);
      gl.bindVertexArray(c.vao);
      gl.drawElements(gl.TRIANGLES, CHUNK * CHUNK * 6, gl.UNSIGNED_SHORT, 0);
    }
    gl.useProgram(this.prog.part.p);
    this.uni(this.prog.part, { ...common, ...light, ...motion, uOrigin: this.origin, uEye: this.E, uCoals: coals });
    this.drawParts(0, FINE);
    // Grass and petals are painted after the depth the ink reads is taken, so they take the wash but no outline:
    // a meadow inked blade by blade reads as scribble.
    if (P) {
      const { w, h } = P;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, P.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.scene);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, P.ms);
    }
    this.drawParts(FINE);
    const climb = ss(6, 11, lift);
    if (climb > 0) {
      const pr = this.prog.scud;
      gl.useProgram(pr.p);
      this.uni(pr, { ...common, uOrigin: this.origin, uTarget: target, uDrift: [wind[0] * time * sway, wind[1] * time * sway],
        uClimb: climb, uNight: L.night });
      gl.bindVertexArray(this.empty);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 9 * 9 * 2);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    if (this.glows.count) {
      gl.useProgram(this.prog.glow.p);
      this.uni(this.prog.glow, { ...common, uRight: [1, 0, 0], uUp: this.up, uCut: this.cut });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.bindVertexArray(this.glowVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.glows.count);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    if (P) this.finish(common, L, target);
    this.drawClouds(common, L, sway ? time : 0, winScale, wind, 1 - climb);
    gl.bindVertexArray(null);
  }
  // The clouds belong to the glen's sky, not the window. Each hangs at its own height over the land, carried on the wind,
  // so as the visitor walks they pass overhead a little faster than the ground beneath (being nearer the eye), and
  // their shadows slide across the fields below them. They come and go at the frame's edges, and form and thin away
  // in open sky.
  drawClouds(common, L, t, winScale, wind, overhead) {
    const sky = this.clouds, k = this.indoors ? 0 : ss(0.85, 1, winScale) * (1 - this.cut[3]) * overhead;
    if (!sky || k <= 0 || !this.T) return;
    const gl = this.gl, pr = this.prog.cloud, { W, H } = this.size, w = this.win, P = this.puffs, sun = L.sun, o = this.origin;
    const A = this.cloudA, B = this.cloudB, C = SKY.cell, D = this.D, ground = this.groundAt ?? (() => this.T[1]);
    // The whole sky drifts downwind, its course wandering a little over the minutes.
    const wl = Math.hypot(wind[0], wind[1]) || 1, ux = wind[0] / wl, uz = wind[1] / wl;
    const veer = Math.sin(t / 97) * 9 + Math.sin(t / 43 + 1.3) * 3;
    const ox = ux * SKY.speed * t - uz * veer, oz = uz * SKY.speed * t + ux * veer;
    const tx = this.T[0] + o[0], tz = this.T[2] + o[1], reach = (Math.hypot(w.w, w.h) / this.ppuNow) * 0.7 + 16;
    const i0 = Math.floor((tx - reach - ox) / C) - 1, i1 = Math.floor((tx + reach - ox) / C) + 1;
    const j0 = Math.floor((tz - reach - oz) / C) - 1, j1 = Math.floor((tz + reach - oz) / C) + 1;
    const sy = Math.max(sun[1], 0.25), s = Math.sin(PITCH), c = Math.cos(PITCH), px = H / (2 * TAN);
    let drawn = 0;
    gl.useProgram(pr.p);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (drawn >= 6) break;
      const { c: cl, u, age } = cloudAt(sky, i, j, t);
      const form = ss(0, 0.22, u), life = Math.min(form, ss(0, 0.3, 1 - u));
      if (cl.gone || life < 0.01) continue;
      // Its own heading and pace, relative to the sky around it.
      const v = SKY.speed * (1 + cl.pace), hx = ux * Math.cos(cl.turn) - uz * Math.sin(cl.turn), hz = uz * Math.cos(cl.turn) + ux * Math.sin(cl.turn);
      const x = cl.x + ox + (hx * v - ux * SKY.speed) * age, z = cl.z + oz + (hz * v - uz * SKY.speed) * age, y = cl.y;
      this.project(x, y, z, A);
      if (A.w < D * 0.3) continue;
      const size = cl.k * (px / A.w) * (0.7 + 0.3 * form), cx = A.x, cy = H - A.y;
      if (cx < w.x - 4 * size || cx > w.x + w.w + 4 * size || cy < H - w.y - w.h - 3 * size || cy > H - w.y + 12 * size) continue;
      // The shadow lies where the sun's ray through the cloud meets the ground.
      let g = ground(x, z), gx = x, gz = z;
      for (let n = 0; n < 2; n++) {
        const lift = Math.max(y - Math.max(g, SEA_Y), 1), dx = (-sun[0] / sy) * lift, dz = (-sun[2] / sy) * lift;
        const f = Math.min(1, lift / (Math.hypot(dx, dz) || 1));
        gx = x + dx * f; gz = z + dz * f; g = ground(gx, gz);
      }
      this.project(gx, Math.max(g, SEA_Y), gz, B);
      const far = B.w > 0 ? A.w / B.w : 0, sdx = B.x - A.x, sdy = A.y - B.y;
      const fade = k * ss(0.4, 0.58, A.w / D) * ss(0, 0.45, life);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      P.fill(0);
      cl.puffs.forEach(([qx, qy, qr, qz], n) => {
        const r = qr * size * (1 + 0.03 * Math.sin(t * 0.35 + n * 1.7 + cl.ph)) * (0.4 + 0.6 * ss(cl.th[n], cl.th[n] + 0.6, life));
        // The puffs shift about one another as it drifts, so it slowly changes shape.
        const mx = qx + 0.07 * Math.sin(t * 0.05 + n * 2.1 + cl.ph), my = qy + 0.04 * Math.sin(t * 0.04 + n * 1.3 - cl.ph);
        const px2 = cx + mx * size, py = cy + my * size, sx = cx + mx * size * far + sdx, sy2 = cy + my * size * far + sdy;
        P.set([px2, py, r, qz * size], n * 4);
        x0 = Math.min(x0, px2 - r, sx - 2.2 * r * far); x1 = Math.max(x1, px2 + r, sx + 2.2 * r * far);
        y0 = Math.min(y0, py - r * 1.4, sy2 - r * far); y1 = Math.max(y1, py + r, sy2 + r * far);
      });
      if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) continue;
      this.uni(pr, {
        ...common, uBox: [x0 - 2, y0 - 2, x1 + 2, y1 + 2], uPuff: P, uSoft: 5 / size, uMid: [cx, cy, size, far], uNight: L.night,
        uShade: [sdx, sdy, 0.4 * fade * (1 - 0.7 * L.night), fade], uSun: sun, uSunCol: L.sunCol, uAmb: L.amb, uUp: this.up, uBack: [0, s, c],
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      drawn++;
    }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }
  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.chunks.clear();
  }
}
