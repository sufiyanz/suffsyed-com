// A studio of one beneath "How future designers will win": a clean, retro typewriter, raymarched in a single pass.
// The essay's papers rise out of its platen; then it types a letter from the essay, key by key, line by line.
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 uV, uC, uCar, uP, uK[3], uB[3];
uniform vec2 uS;
uniform sampler2D uT, uL;
out vec4 o;
// One broad softbox overhead and a little in front; the coloured sweep beneath bounces its own hue back.
const vec3 FW = vec3(0, -.40674, -.91355), UP = vec3(0, .91355, -.40674), CAM = vec3(0, 3.397, 6.395),
  LD = vec3(-.34, .88, .33), PN = vec3(0, .2604, .9655), PT = vec3(0, .9655, -.2604),
  BG = vec3(.799, .451, .305), BD = mix(BG, vec3(dot(BG, vec3(.3, .59, .11))), .6);
// Beyond BT a part answers with its bounding volume; shadows and occlusion widen BT so no invisible bound darkens the machine.
float M, BT = .05;
vec4 KQ;
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float cyl(float l, float a, float r, float h) { vec2 d = vec2(l - r, abs(a) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float seg(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float smax(float a, float b, float k) { float h = clamp(.5 + .5 * (a - b) / k, 0., 1.); return mix(b, a, h) + k * h * (1. - h); }
void U(inout float d, float e, float m) { if (e < d) { d = e; M = m; } }
float map(vec3 p) {
  M = 1.;
  vec2 w = p.xz - vec2(0, -.32);
  float r = length(w), b, d = smax(box(p - vec3(0, .33, .135), vec3(.98, .33, .885), .08), (p.y - .56 + .4 * p.z) * .928, .05);
  // The segment: a shallow felt well where the typebars sleep.
  d = smax(d, -max(max(r - .5, -w.y), (.5 - .1756 * max(r - .13, 0.) - p.y) * .985), .02);
  b = box(p - vec3(0, .38, .62), vec3(.95, .2, .37), 0.);
  if (b < BT) {
    float f = clamp(floor((.78 - p.z) / .15), 0., 2.);
    for (int i = 0; i < 2; i++) {
      float row = f + float(i), col = clamp(floor((p.x - .06 + row * .04) / .16 + 5.5), 0., 10.);
      vec3 q = p - vec3((col - 5.) * .16 + .06 - row * .04, .36 + .06 * row, .78 - .15 * row);
      for (int j = 0; j < 3; j++) if (uK[j].x == row && uK[j].y == col) q.y += uK[j].z;
      float l = length(q.xz), e = cyl(l, q.y, .046, .009) - .006;
      if (e < d) { d = e; M = 2.; KQ = vec4(q, row * 11. + col); }
      U(d, length(vec2(l - .058, q.y + .004)) - .007, 3.);
      U(d, cyl(l, q.y + .065, .011, .05), 7.);
    }
    vec3 q = p - vec3(0, .3 - uP.w, .93);
    U(d, box(q, vec3(.4, .008, .032), .012), 2.5);
    U(d, cyl(length(vec2(abs(q.x) - .3, q.z)), q.y + .06, .008, .05), 7.);
  } else d = min(d, b);
  vec3 c = p - vec3(uCar.xy, 0), a = c - vec3(0, .8, -.45), q;
  b = box(a, vec3(1.12, .18, .17), 0.);
  if (b < BT) {
    float l = length(a.yz), x = abs(a.x);
    U(d, cyl(l, a.x, .13, .85), 4.);
    U(d, cyl(l, x - .97, .13, .05) - .01, 5.);
    U(d, cyl(l, x - 1.06, .045, .03), 3.);
    U(d, cyl(l, x - .875, .155, .012), 1.);
    U(d, cyl(l, a.x, .03, 1.), 8.);
    q = c - vec3(0, .954, -.338); l = length(q.yz);
    U(d, cyl(l, q.x, .016, .75), 3.);
    U(d, cyl(l, abs(q.x) - .3, .024, .03), 4.5);
    U(d, seg(vec3(abs(c.x), c.yz), vec3(.75, .954, -.338), vec3(.86, .87, -.42), .01), 3.);
  } else d = min(d, b);
  q = c - vec3(-.9, .9, -.35);
  b = length(q) - .53;
  if (b < BT) {
    float co = cos(uCar.w), si = sin(uCar.w);
    q.xz = mat2(co, si, -si, co) * q.xz;
    U(d, min(seg(q, vec3(0), vec3(-.12, .02, .2), .018), seg(q, vec3(-.12, .02, .2), vec3(-.3, .05, .38), .018)), 3.);
    U(d, length(q - vec3(-.3, .05, .38)) - .032, 5.);
  } else d = min(d, b);
  b = box(p - vec3(0, .74, -.45), vec3(1, .1, .18), 0.);
  if (b < BT) {
    U(d, cyl(length(p.yz - vec2(.68, -.6)), p.x, .02, .95), 3.);
    U(d, box(p - vec3(0, .798 + uP.z, -.305), vec3(.075, .012, .0015), .001), 6.);
    U(d, box(p - vec3(0, .772, -.298), vec3(.025, .018, .003), .002), 3.);
  } else d = min(d, b);
  for (int i = 0; i < 3; i++) if (uB[i].w >= 0.) {
    float th = -1.3963 + uB[i].w * .064946;
    U(d, min(seg(p, vec3(0, .5, -.32) + .13 * vec3(sin(th), 0, cos(th)), uB[i].xyz, .006), length(p - uB[i].xyz) - .014), 7.);
  }
  return d;
}
// The sheet in the machine is a plane tangent to the platen at the strike line: x across, y down the page from its top.
vec3 sheet(vec3 ro, vec3 rd, out float t) {
  vec3 P0 = vec3(uCar.x, .834 + uCar.y, -.3245);
  t = dot(P0 - ro, PN) / dot(rd, PN);
  vec3 q = ro + rd * t - P0;
  float v = dot(q, PT);
  return vec3(q.x, uP.x - v, v);
}
float inside(vec3 q, float pw) { return clamp(min(.42 - abs(q.x), min(q.y, 1.086 - q.y)) / pw + .5, 0., 1.) * step(0., q.z); }
vec3 page(vec3 q, float pw) {
  vec2 i = textureLod(uT, vec2(q.x / .84 + .5, q.y / 1.086), log2(610. * pw)).rg;
  return mix(mix(vec3(.93, .87, .74), vec3(.0123, .0116, .0103), i.r), vec3(.366, .0176, .0232), i.g);
}
vec3 env(vec3 r, float ro) {
  return mix(BD * .25, mix(vec3(.05), vec3(.45, .45, .44), smoothstep(.15 - .2 * ro, 1., r.y)), smoothstep(-.05 - ro, .05 + ro, r.y));
}
vec3 tone(vec3 x) { return pow(clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.), vec3(.4545)); }
vec3 nrm(vec3 p) {
  const vec2 e = vec2(5e-4, -5e-4);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
float ao(vec3 p, vec3 n) {
  float o = 0., w = 1.;
  BT = .16;
  for (int i = 0; i < 4; i++) { float h = .012 + .045 * float(i); o += (h - map(p + n * h)) * w; w *= .65; }
  BT = .05;
  return clamp(1. - 2.2 * o, 0., 1.);
}
float shadow(vec3 p, float w) {
  float t, s = 1.;
  vec3 q = sheet(p, LD, t);
  if (t > .002) s -= uP.y * inside(q, .08);
  // The ray may pass through what it meets, so a thin rod under the softbox casts only a faint, blurred shadow.
  t = .015;
  for (int i = 0; i < 24; i++) {
    BT = max(.05, w * t);
    float h = map(p + LD * t);
    s = min(s, h / (w * t));
    t += clamp(h, .008, .1);
    if (s < -1. || p.y + .88 * t > 1.1) break;
  }
  BT = .05;
  s = max(s, -1.);
  return .25 * (1. + s) * (1. + s) * (2. - s);
}
vec2 aabb(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 i = 1. / rd, t0 = (a - ro) * i, t1 = (b - ro) * i, n = min(t0, t1), f = max(t0, t1);
  return vec2(max(max(n.x, n.y), n.z), min(min(f.x, f.y), f.z));
}
vec3 shade(vec3 p, vec3 rd, float t, float m, vec4 kq) {
  vec3 n = nrm(p), al = vec3(.017, .019, .023), a = p - vec3(uCar.xy, 0) - vec3(0, .8, -.45);
  float ro = .5, me = 0., pw = t / uC.w, ph = atan(a.y, a.z);
  if (m < 1.5) {
    vec2 w = p.xz - vec2(0, -.32);
    float r = length(w);
    if (r < .5 && w.y > -.005 && p.y < .515) {
      float sl = (atan(w.x, w.y) + 1.3963) / .064946, k = floor(sl + .5),
        bar = k >= 0. && k < 43.5 && k != uB[0].w && k != uB[1].w && k != uB[2].w && r > .13 && r < .48
          ? clamp(((r > .45 ? .012 : .005) - abs(sl - k) * .064946 * r) / pw + .5, 0., 1.) : 0.;
      al = mix(vec3(.012), vec3(.26, .26, .27), bar); me = bar; ro = mix(.8, .45, bar);
    }
  } else if (m < 2.7) {
    al = vec3(.009, .0093, .0097); ro = .36;
    if (m < 2.2 && n.y > .9) {
      float row = floor(kq.w / 11.);
      al = mix(al, vec3(.26, .25, .22), textureLod(uL, vec2((kq.w - row * 11. + .5 + .5 * kq.x / .052) / 11., (row + .5 + .5 * kq.z / .052) / 4.), log2(700. * pw)).r);
    }
  } else if (m < 3.5) { al = vec3(.3, .3, .31); ro = .36; me = 1.; }
  else if (m < 4.7) {
    al = vec3(.022); ro = .7;
    if (m < 4.2 && ph < .2646 && ph > -1.6) {
      vec3 q = vec3(a.x, uP.x + (.2646 - ph) * .13, 1);
      float v = uP.y * inside(q, pw);
      al = mix(al, page(q, pw), v); ro = mix(ro, .9, v);
    }
  } else if (m < 5.5) {
    al = vec3(.015, .013, .012); ro = .38;
    if (abs(abs(a.x) - .97) < .055 && length(a.yz) > .13) n = normalize(n + vec3(0, cos(ph), -sin(ph)) * .35 * sin((ph - uCar.z) * 28.));
  } else if (m < 6.5) { al = p.y > .798 + uP.z ? vec3(.008) : vec3(.33, .015, .02); ro = .7; }
  else { al = vec3(.14); ro = .45; me = 1.; }
  float oc = ao(p, n), sh = shadow(p + n * .002, .22), w = .2 + .6 * ro;
  vec3 r = reflect(rd, n), F0 = mix(vec3(.04), al, me), F = F0 + (max(vec3(1. - ro), F0) - F0) * pow(1. - max(dot(n, -rd), 0.), 5.);
  // Wrapped diffuse and a broad, dim highlight: the softbox has no hard terminator and leaves no glints.
  return al * (1. - me) * (max(dot(n, LD) + .15, 0.) / 1.15 * sh * vec3(1.8, 1.76, 1.68) + oc * mix(BD * .2, vec3(.3, .31, .33), n.y * .5 + .5))
    + F * (env(r, ro) * oc + vec3(1, .98, .93) * (1. - .5 * ro) * smoothstep(1. - w, 1., dot(r, LD)) * sh);
}
void main() {
  vec2 h = vec2(uV.x + gl_FragCoord.x * uV.z, uV.y - gl_FragCoord.y * uV.w);
  vec3 rd = normalize(FW * uC.z + vec3(h.x - uC.x, 0, 0) + UP * (uC.y - h.y)), q;
  float tp, t, d = 1., hit = -1., m = 0., ed = 1e9, cov = 0.;
  vec4 kq = vec4(0), c;
  q = sheet(CAM, rd, tp);
  if (tp > 0.) cov = uP.y * inside(q, tp / uC.w);
  vec2 bb = aabb(CAM, rd, vec3(-1.75, 0, -.8), vec3(1.5, 1.1, 1.1));
  if (bb.x < bb.y) {
    float te = cov > .999 ? min(bb.y, tp) : bb.y;
    t = bb.x;
    for (int i = 0; i < 90; i++) {
      d = map(CAM + rd * t);
      ed = min(ed, d / t);
      if (d < .4 * t / uC.w) { hit = t; break; }
      t += .9 * d;
      if (t > te) break;
    }
    if (hit < 0. && t < te && d < .01) hit = t;
    m = M; kq = KQ;
  }
  c = hit > 0. ? vec4(tone(shade(CAM + rd * hit, rd, hit, m, kq)), 1) : vec4(.16, .16, .18, 1) * clamp(1. - ed * uC.w, 0., 1.) * .9;
  if (cov > 0. && (hit < 0. || tp < hit)) {
    c = mix(c, vec4(tone(page(q, tp / uC.w) * (dot(PN, LD) * .95 * shadow(CAM + rd * tp, .22) * vec3(1, .97, .93) + vec3(.34, .33, .32))), 1), cov);
  }
  // The desk is the page itself: only the machine's soft shadow is drawn on it, fading before the canvas edges.
  if (c.a < .999 && rd.y < 0.) {
    vec3 fp = CAM - rd * (CAM.y / rd.y);
    vec2 sb = aabb(fp, LD, vec3(-1.75, 0, -1.2), vec3(1.5, 2.2, 1.1)), lc = vec2(gl_FragCoord.x * uV.z, uS.y - gl_FragCoord.y * uV.w);
    float fa = .3 * (1. - (sb.x < sb.y && sb.y > 0. ? shadow(fp, .45) : 1.)) + .34 * exp(-13. * length(max(abs(fp.xz - vec2(0, .135)) - vec2(.98, .885), 0.)));
    fa *= smoothstep(0., 48., lc.x) * smoothstep(0., 48., uS.x - lc.x) * smoothstep(0., 48., lc.y) * (1. - c.a);
    c += vec4(BG * .45 * fa, fa);
  }
  o = c;
}`;

const PITCH = .026, U0 = -.299, LH = .045, TOP = .33, PH = 1.086;
const ROWS = ["^zxcvbnm,.^", "asdfghjkl;'", "qwertyuiop?", "1234567890-"];
// A letter in three pages, in the essay's own words. Each page opens in red; lines wrap at twenty-four characters.
const LETTERS = [
  ["Dear reader,", "", "In 1450, a blacksmith in Florence possessed something that very few knowledge workers in our modern society possess: sovereignty.", "", "They had iron, a forge, a hammer, and skill. That was enough."],
  ["Paths, not job titles", "", "Brand sovereignty", "Product sovereignty", "Intelligence sovereignty", "", "Together, these three capabilities create something powerful: the ability to create value without permission, and taking responsibility for your outcomes."],
  ["Intelligence sovereignty", "", "Intelligence Sovereignty is earning the right to shape how AI behaves by becoming technically credible enough to contribute alongside experts.", "", "Not replacing ML engineers. Not owning alignment research. But learning enough."],
].map(page => page.flatMap(text => {
  const lines = [""];
  for (const word of text.split(" ").filter(Boolean)) {
    const at = lines.length - 1;
    if (lines[at] && lines[at].length + 1 + word.length > 24) lines.push(word);
    else lines[at] += (lines[at] ? " " : "") + word;
  }
  return lines;
}));
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const back = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
// A key goes down in 40ms, waits while held, and springs back in 90ms. Its typebar strikes the platen at 48ms.
const depth = (x, hold) => .035 * (x < 40 ? smooth(x / 40) : 1 - smooth((x - 40 - hold) / 90));
const swing = x => x < 48 ? -.1745 + 2.1171 * (x / 48) ** 2 : 1.9426 - 2.1171 * smooth((x - 48) / 130);
const surface = (width, height) => Object.assign(document.createElement("canvas"), {width, height}).getContext("2d");

export default function typewriter(s) {
  const canvas = s.el("canvas", "live-canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power"});
  if (!gl) { canvas.remove(); throw new Error("The typewriter needs WebGL2."); }
  // Ink is kept in channels: red for the black ribbon, green for the red one. Legends are white on black.
  const pen = surface(512, 662), cap = surface(528, 192);
  pen.fillRect(0, 0, 512, 662);
  pen.globalCompositeOperation = "lighter";
  pen.font = '600 25px "American Typewriter", "Courier New", Courier, monospace';
  pen.textAlign = cap.textAlign = "center"; pen.textBaseline = cap.textBaseline = "middle";
  cap.fillRect(0, 0, 528, 192);
  cap.fillStyle = cap.strokeStyle = "#fff"; cap.lineWidth = 2.4; cap.lineJoin = "round";
  cap.font = '500 21px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ROWS.forEach((keys, row) => [...keys].forEach((ch, i) => {
    const x = i * 48 + 24, y = row * 48 + 24;
    if (ch !== "^") return cap.fillText(ch.toUpperCase(), x, y + 1);
    cap.beginPath();
    for (const [u, v] of [[0, -10], [9, 0], [4, 0], [4, 9], [-4, 9], [-4, 0], [-9, 0]]) cap.lineTo(x + u, y + v);
    cap.closePath(); cap.stroke();
  }));

  let program = null, vao = null, tex = [], at = {}, lost = false, inked = false;
  const upload = source => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D); };
  function build() {
    program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`The typewriter could not be prepared: ${shaders.map(shader => gl.getShaderInfoLog(shader)).join(" ")} ${gl.getProgramInfoLog(program)}`);
    }
    for (const shader of shaders) gl.deleteShader(shader);
    vao = gl.createVertexArray();
    at = Object.fromEntries(["uV", "uC", "uS", "uCar", "uP", "uK", "uB", "uT", "uL"].map(name => [name, gl.getUniformLocation(program, name)]));
    gl.useProgram(program); gl.uniform1i(at.uT, 0); gl.uniform1i(at.uL, 1);
    tex = [pen.canvas, cap.canvas].map((source, i) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      upload(source);
      return texture;
    });
    inked = false;
  }
  try { build(); }
  catch (error) { gl.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); throw error; }

  // The machine sits at the foot of the stage, left of the papers' resting fan, cropped by the edge like a desk photograph.
  let k = 200, f = 1400, cx = 0, cy = 0, left = 0, top = 0, Wc = 1, Hc = 1;
  const proj = (x, y, z) => {
    const vy = y - 3.397, vz = z - 6.395, zc = -.40674 * vy - .91355 * vz;
    return [cx + f * x / zc, cy - f * (.91355 * vy - .40674 * vz) / zc, zc];
  };
  function measure() {
    const {width, height} = s.size(), narrow = width <= 700, xs = [], ys = [];
    let fan = width;
    for (const q of s.geometry()?.sheets || []) fan = Math.min(fan, q.x - (Math.abs(Math.cos(q.angle)) * q.width + Math.abs(Math.sin(q.angle)) * q.height) / 2);
    // A sheet standing clear of the bail reaches 2.22k above the foot of the stage, and must not rise out of it.
    k = Math.min(narrow ? (width - 20) / 2.88 : Math.min(Math.max((fan - 80) / 2.88, 110), 340), (height - 16) / 2.22);
    cx = narrow ? width / 2 + .16 * k : Math.max(40 + 1.6 * k, 150 + 1.08 * k);
    f = 7 * k; cy = height - .539 * k;
    for (let i = 0; i < 8; i++) { const [x, y] = proj(i & 1 ? 2.1 : -1.7, i & 2 ? 2.2 : 0, i & 4 ? 1.1 : -1.2); xs.push(x); ys.push(y); }
    left = Math.max(0, Math.floor(Math.min(...xs))); top = Math.max(0, Math.floor(Math.min(...ys)));
    Wc = Math.max(1, Math.min(width, Math.ceil(Math.max(...xs))) - left); Hc = Math.max(1, Math.min(height, Math.ceil(Math.max(...ys))) - top);
    canvas.style.cssText = `inset:auto;left:${left}px;top:${top}px;width:${Wc}px;height:${Hc}px`;
  }
  measure();

  const live = !s.reduced, T = {}, hits = [], CAR = new Float32Array(4), P = new Float32Array(4), K = new Float32Array(12), B = new Float32Array(12), shown = new Float32Array(32);
  let line = 0, col = 0, turn0 = 0, spins = [], mode = "idle", flurry = null;
  let dirty = true, scale = 1, slow = 0, fast = 0, last = 0, prev = 0, drew = false;
  const val = (name, now = s.now) => { const w = T[name]; return w ? w.a + (w.b - w.a) * w.e((now - w.t) / w.d) : 0; };
  const go = (name, b, d, e = smooth) => { T[name] = {a: val(name), b, t: s.now, d, e}; };
  const set = (name, v) => { T[name] = {a: v, b: v, t: 0, d: 1, e: smooth}; };
  const press = (row, column, hold = 0, bar = -1, red = false) => hits.push({t: s.now, row, column, hold, bar, red});
  // Everything on screen is a function of the clock: tweens, held keys and swinging typebars.
  function pose(now) {
    for (let i = hits.length; i--;) if (now - hits[i].t > 700) hits.splice(i, 1);
    K.fill(0); K[0] = K[4] = K[8] = -1; B.fill(0); B[3] = B[7] = B[11] = -1;
    let keys = 0, bars = 0, ribbon = 0, space = 0, turn = turn0 + val("Y", now) / .13;
    for (const h of hits) {
      const x = now - h.t, d = depth(x, h.hold);
      if (h.row > 3) space = Math.max(space, d * .7);
      else if (d > 0 && keys < 3) K.set([h.row, h.column, d], 4 * keys++);
      if (h.bar < 0 || x >= 178 || bars > 2) continue;
      const angle = swing(x), th = -1.3963 + h.bar * .064946, r = .13 + .358 * Math.cos(angle);
      B.set([Math.sin(th) * r, .5 + .358 * Math.sin(angle), -.32 + Math.cos(th) * r, h.bar], 4 * bars++);
      ribbon = Math.max(ribbon, (h.red ? .044 : .03) * smooth(1 - Math.abs(x - 48) / 60));
    }
    for (const spin of spins) turn += spin.turn * smooth((now - spin.t) / spin.rise);
    CAR.set([val("X", now), val("lift", now), turn, val("lever", now)]);
    P.set([val("Y", now), val("vis", now), ribbon, space]);
  }

  function strike(ch, red) {
    const x = (U0 + col * PITCH + .42) / .84 * 512 + s.between(-.6, .6), y = (TOP + line * LH) / PH * 662 + s.between(-.6, .6);
    const squeeze = Math.min(1, 14.5 / pen.measureText(ch).width);
    pen.fillStyle = `rgba(${red ? "0,255" : "255,0"},0,${s.between(.78, .95)})`;
    for (let i = s.random() < .06 ? 2 : 1; i--;) { pen.setTransform(squeeze, 0, 0, 1, x + i * .5, y); pen.fillText(ch, 0, 0); }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    inked = true;
  }
  const escape = () => { col++; go("X", -(U0 + col * PITCH), 35, back); };
  function* key(ch, red) {
    if (ch === " ") { press(4, 0); yield 40; escape(); yield s.between(70, 130); return; }
    const lower = ch === ":" ? ";" : ch.toLowerCase(), row = ROWS.findIndex(keys => keys.includes(lower)), column = ROWS[row]?.indexOf(lower), shift = ch !== lower;
    if (row < 0) { escape(); yield 80; return; }
    if (shift) { press(0, column < 5 ? 10 : 0, 230); go("lift", .015, 50); yield 60; }
    press(row, column, 0, 4 * column + 3 - row, red);
    yield 48; strike(ch, red); yield 20; escape();
    if (shift) { yield 60; go("lift", 0, 70); }
    yield s.between(50, 100) + (",.;:?".includes(ch) ? s.between(120, 320) : 0);
  }
  function* ret() {
    go("lever", .5, 120); yield 110;
    line++; go("Y", TOP + line * LH, 220); yield 60;
    col = 0; go("X", -U0, 430, back); yield 430;
    go("lever", 0, 220); yield 260;
  }
  function* typist() {
    for (let n = 0; ; n++) {
      const lines = LETTERS[n % 3];
      // A fresh sheet: wound in from under the platen so the platen keeps turning one way.
      pen.globalCompositeOperation = "copy"; pen.fillStyle = "#000"; pen.fillRect(0, 0, 512, 662); pen.globalCompositeOperation = "lighter";
      inked = true; line = col = 0; turn0 += (val("Y") + .12) / .13;
      set("Y", -.12); set("vis", 1); go("X", -U0, 400); yield 300;
      go("Y", TOP, 900); yield 1100;
      for (let i = 0; i < lines.length; i++) {
        if (i) yield* ret();
        for (const ch of lines[i]) {
          yield* key(ch, !i);
          if (!live && i === 6 && col > 13) { yield 400; s.rest(); }
        }
      }
      yield 1600; go("Y", PH + .05, 900); yield 900;
      go("Y", PH + .3, 700); go("vis", 0, 700); yield 900;
    }
  }
  const begin = () => { if (mode !== "typing") { mode = "typing"; flurry?.stop(); s.spawn(typist); } };
  s.spawn(function* () { yield 1500; if (mode === "idle") begin(); });
  // The conductor feeds the essay's papers up through the platen; the keys rattle until the last has risen.
  s.on("deal", detail => {
    const feeds = detail?.feeds || [];
    if (mode === "typing") return;
    if (!feeds.length) return begin();
    flurry?.stop(); mode = "feeding";
    spins = feeds.map(feed => ({t: s.now + feed.delay, rise: feed.rise, turn: .84 * feed.ratio / .13}));
    go("X", 0, 400); go("vis", 0, 200);
    const end = s.now + Math.max(...feeds.map(feed => feed.delay + feed.rise));
    flurry = s.spawn(function* () {
      while (s.now < end) {
        const row = 1 + Math.floor(s.random() * 3), column = Math.floor(s.random() * 11);
        press(row, column, 0, 4 * column + 3 - row);
        yield s.between(60, 110);
      }
      begin();
    });
  });

  function draw() {
    const {ratio} = s.size(), w = Math.max(1, Math.round(Wc * ratio * scale)), h = Math.max(1, Math.round(Hc * ratio * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(program); gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]);
    if (inked) { upload(pen.canvas); inked = false; }
    gl.uniform4f(at.uV, left, top + Hc, Wc / w, Hc / h);
    gl.uniform4f(at.uC, cx, cy, f, f * w / Wc);
    gl.uniform2f(at.uS, Wc, Hc);
    gl.uniform4fv(at.uCar, CAR); gl.uniform4fv(at.uP, P); gl.uniform4fv(at.uK, K); gl.uniform4fv(at.uB, B);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  }
  // Only moments that change the picture are drawn. Slow frames lower the resolution; quick ones restore it.
  function paint(now) {
    if (lost) return;
    const time = performance.now(), gap = time - prev;
    prev = time;
    if (drew) {
      if (gap > 50) { fast = 0; if (++slow >= 6) { scale = Math.max(.5, scale * .85); slow = 0; } }
      else if (gap < 40) { slow = 0; if (++fast >= 600 && scale < 1) { scale = Math.min(1, scale / .85); fast = 0; } }
    }
    drew = false;
    pose(now);
    const next = [...CAR, ...P, ...K, ...B];
    if (!dirty && !inked && next.every((v, i) => v === shown[i]) || live && time - last < 15) return;
    shown.set(next); draw(); last = time; drew = true;
  }
  s.frame(paint);
  s.on("resize", () => { measure(); dirty = true; });
  const onLost = event => { event.preventDefault(); lost = true; };
  const onRestored = () => {
    try { build(); lost = false; dirty = true; if (!live) paint(s.now); }
    catch (error) { console.warn("The typewriter could not be restored", error); }
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return {
    prefill: 0, snapshot: 60000,
    // Where a sheet leaves the machine, in host pixels: the top of the paper bail, and the width of a sheet there.
    source() {
      if (mode === "typing") return null;
      const [x, y, z] = proj(0, .97, -.338);
      return {x, y, width: .84 * f / z};
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (!gl.isContextLost()) { gl.deleteVertexArray(vao); gl.deleteProgram(program); for (const texture of tex) gl.deleteTexture(texture); }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
