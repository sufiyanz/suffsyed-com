// Suminagashi beneath "Qubit teams": Vision (sage) and Reality (vermilion) brushes share one water. The shader walks
// each pixel back through every later touch to the ink it came from, so threads stay a pixel fine and bead as they thin.
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
layout(std140) uniform Ops { vec4 uOp[360]; };
uniform vec4 uMask[12], uRip[6], uGlow[3], uView, uWater;
uniform ivec4 uN;
out vec4 o;
const vec3 LINE[5] = vec3[5](vec3(.68, .78, .64), vec3(.96, .52, .3), vec3(.92, .76, .45), vec3(.98, .95, .86), vec3(.5, .76, .72));
const vec3 WASH[5] = vec3[5](vec3(.28, .4, .3), vec3(.62, .22, .1), vec3(.66, .46, .17), vec3(.82, .76, .6), vec3(.14, .34, .33));
float hash(vec2 p, uint k) {
  uvec2 q = uvec2(ivec2(floor(p)) + 65536) * uvec2(1597334677u, 3812015801u);
  uint n = (q.x ^ q.y ^ k * 2654435761u) * 1597334677u;
  n ^= n >> 16; n *= 2246822519u; n ^= n >> 13;
  return float(n) / 4294967296.;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f);
  return mix(mix(hash(i, 0u), hash(i + vec2(1, 0), 0u), u.x), mix(hash(i + vec2(0, 1), 0u), hash(i + vec2(1), 0u), u.x), u.y);
}
float span(float d, float lo, float hi) { return clamp(min(d + .5, hi) - max(d - .5, lo), 0., 1.); }
float I(float t, float w) { return floor(t) * w + clamp(fract(t) - .5 + w * .5, 0., w); }
// One touch: floor(c.w) hand-wobbled threads over a fract(c.w) wash, box-filtered in device pixels after all
// later stretching, so they stay fine, merge when crowded and bead apart as they thin.
vec4 ring(int i, vec2 v, float l, mat2 J) {
  vec4 a = uOp[3 * i], b = uOp[3 * i + 1], c = uOp[3 * i + 2];
  int ink = int(b.x);
  vec2 u = v / l, n = v * c.y / a.z + b.y;
  float g = clamp(length(u * J), 1e-3, 400.), px = uView.z / g, N = floor(c.w);
  float ro = a.z - min(b.w * (noise(u * 1.7 + b.y) * .65 + noise(u * 4.3 + b.y + 5.) * .35), a.z * .5);
  float d = (ro - l) * px, bw = ro * (1. - sqrt(fract(b.x))) * px, P = bw / N, e = .5 / P;
  float w = min(.5, uView.z * c.x * (.6 + .8 * noise(n * .7 + 9.)) / P), t = d / P + .6 * noise(n * .4) - .3;
  float line = min(1., (I(clamp(t + e, 0., N), w) - I(clamp(t - e, 0., N), w)) * P * mix(2., 1., smoothstep(.4, 1.6, bw)));
  float wash = span(d, 0., bw) * fract(c.w) * (.5 + .5 * noise(v * .07 + b.y)) * (.7 + .3 * noise(v * .33 - b.y));
  float brk = clamp((smoothstep(1.4, 4., g) + .25) * c.z + 1. - b.z, 0., 1.);
  float bead = smoothstep(brk - .14, brk + .06, noise(n)) * sqrt(b.z);
  return (vec4(LINE[ink] * (.8 + .4 * noise(u * c.y * .23 + b.y * 3.)), 1) * line * (.55 + .45 * noise(n * 2.3 + 3.)) + vec4(WASH[ink], 1) * wash * (1. - line)) * bead;
}
// Spokes that swell toward the rim around a small white point: the shared form is vermilion and dashed toward
// Reality, sage and unbroken toward Vision. Possibilities (ink 6+) take one colour; a fan's threads part as they travel.
vec4 bloom(int i, vec2 v, float l, mat2 J, float R) {
  vec4 a = uOp[3 * i], b = uOp[3 * i + 1], c = uOp[3 * i + 2];
  int ink = int(b.x);
  bool fan = c.y < 0.;
  float rho = l / R, ang = atan(v.y, v.x) / 6.2831853, wr = fan ? l / a.z : rho, dt = fract(ang - b.w + .5) - .5;
  // A fan's threads leave the white point wide and lean in toward its axis as they travel, like a plume in a current.
  float bend = fan ? 1. - .55 * wr * (1. - smoothstep(.3, .5, abs(dt))) : 1.;
  float k = ink > 5 ? .5 : smoothstep(.17, .2, abs(dt) + (noise(v * .06 + b.y) - .5) * .04);
  float t = (b.w + dt / bend) * c.x + (noise(v * .05 + b.y) - .5) * (.3 + 1.6 * rho * rho);
  float sp = bend * uView.z * 6.2831853 * l / (c.x * max(length(vec2(-v.y, v.x) / l * J), 1e-3));
  float id = mod(floor(t + .5), c.x), h = hash(vec2(id, b.y), 5u), wd = c.z * (.6 + rho) * (.7 + .6 * h) * mix(1.25, .85, k);
  float brk = clamp(1. - b.z + (.3 + .4 * rho * rho) * (1. - k) + (fan ? .6 * rho * rho : 0.), 0., 1.);
  float cov = mix(clamp(wd * .5 - abs(fract(t + .5) - .5) * sp + .5, 0., 1.), min(1., wd / sp), smoothstep(3., 1.6, sp));
  cov *= (1. - smoothstep(-.04, 0., rho - .88 - .12 * h)) * smoothstep(brk - .14, brk + .06, noise(vec2(id * 1.7, rho * (fan ? 40. : 9.)) + b.y));
  vec3 col = ink > 5 ? LINE[ink - 6] : mix(mix(LINE[1], LINE[2], .3) * .86, mix(LINE[0], LINE[4], .3) * .72, k), wc = ink > 5 ? WASH[ink - 6] : mix(WASH[1], WASH[0], k);
  if (fan) {
    float g = hash(vec2(id, b.y), 6u), xa = dt / bend / c.y;
    col = (g < .2 ? LINE[2] : g < .36 ? LINE[3] : col) * (1. - .35 * rho * rho) * (.5 + .5 * fract(g * 3.7));
    cov *= step(.1, fract(g * 5.3)) * (1. - smoothstep(-.08, 0., wr - (.3 + .7 * sqrt(fract(g * 7.31))) * (1. - .45 * xa * xa)));
  }
  vec4 s = vec4(mix(col, vec3(1, .97, .9), exp(-wr * wr * (fan ? 50. : 40.))), 1) * cov * sqrt(b.z);
  return s + (vec4(wc, 1) * (fan ? 0. : .14) * (1. - rho) * (1. - s.a) + vec4(1, .97, .9, 1) * (ink > 5 ? .4 : .8) * exp(-wr * wr * (fan ? 1600. : 160.))) * b.z;
}
void main() {
  float ratio = uView.z;
  vec2 p = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y) / ratio;
  float fade = smoothstep(0., uWater.x, p.y) * smoothstep(0., uWater.y, uView.y / ratio - p.y);
  o = vec4(0);
  if (fade <= 0.) return;
  for (int i = 0; i < 6; i++) {
    if (i >= uN.y) break;
    vec4 m = uMask[2 * i];
    vec2 w = p - m.xy, h = uMask[2 * i + 1].xy;
    if (abs(m.z * w.x + m.w * w.y) < h.x && abs(m.z * w.y - m.w * w.x) < h.y) return;
  }
  vec2 q = p - uWater.zw;
  mat2 J = mat2(1);
  vec4 c = vec4(0);
  float keep = 1., hl = 0.;
  int hit = -1;
  for (int i = 0; i < 120; i++) {
    if (i >= uN.x) break;
    vec4 a = uOp[3 * i], b = uOp[3 * i + 1];
    vec2 v = q - a.xy;
    float l2 = dot(v, v);
    if (a.w < 1.5) {
      // A fan is a drop whose reach narrows away from its axis; it still keeps area, so the water stays whole.
      float L = a.z, dL = 0.;
      if (a.w > 1.1) {
        float y = uOp[3 * i + 2].y, x = (fract(atan(v.y, v.x) / 6.2831853 - b.w + .5) - .5) / -y, ax = clamp(abs(x) * 1.6667 - .6667, 0., 1.);
        L *= .07 + .93 * (1. - ax * ax * (3. - 2. * ax));
        dL = a.z * ax * (1. - ax) * sign(x) * 1.48014 / y;
      }
      float r2 = L * L;
      if (r2 <= 0.) continue;
      if (l2 < r2) { hit = i; hl = L; break; }
      float l = sqrt(l2), s = sqrt(max(1. - r2 / l2, 1e-8));
      if (b.x < 5. && b.z > 0. && (a.z - l) * ratio / length(v / l * J) > -.75) c += (1. - c.a) * keep * ring(i, v, l, J);
      J = (mat2(s) + outerProduct(v, v * r2 - vec2(-v.y, v.x) * L * dL) / (s * l2 * l2)) * J;
      q = a.xy + v * s;
    } else if (a.w < 2.5) {
      float th = -a.z * exp(-l2 / (b.x * b.x)), cs = cos(th), sn = sin(th);
      mat2 R = mat2(cs, sn, -sn, cs);
      J = (R + outerProduct(R * vec2(-v.y, v.x), v * (-2. * th / (b.x * b.x)))) * J;
      q = a.xy + R * v;
    } else if (a.w < 3.5) {
      vec4 t = uOp[3 * i + 2];
      vec2 d = b.xy, n = vec2(-d.y, d.x);
      float al = dot(v, d), ac = dot(v, n), W2 = b.w * b.w, sa = b.z * b.z, ph = 6.2831853 * ac / t.y;
      float G = exp(-ac * ac / W2), m = 1. - t.x * (.5 - .5 * cos(ph)), C = a.z * G * m;
      float dC = a.z * G * (-2. * ac / W2 * m - t.x * 3.14159265 / t.y * sin(ph)), x = al - C * exp(-al * al / sa);
      for (int k = 0; k < 3; k++) { float e = exp(-x * x / sa); x -= (x + C * e - al) / (1. - 2. * x * C * e / sa); }
      float e = exp(-x * x / sa);
      J = (outerProduct(d, (d - n * dC * e) / (1. - 2. * x * C * e / sa)) + outerProduct(n, n)) * J;
      q = a.xy + d * x + n * ac;
    } else {
      float cs = cos(a.z), sn = sin(a.z);
      vec2 u = vec2(cs * v.x + sn * v.y, cs * v.y - sn * v.x);
      float w = min(b.x - abs(u.x), b.y - abs(u.y)) + (noise(u * .06 + b.z) - .5) * 1.6;
      keep *= mix(1., mix(.06 + .06 * noise(u * .3 + b.z), .8, 1. - smoothstep(1.2, 3.2, w)), smoothstep(-.8, .8, w) * b.w);
    }
  }
  if (hit >= 0) {
    vec4 a = uOp[3 * hit], b = uOp[3 * hit + 1];
    vec2 v = q - a.xy;
    float l = max(length(v), 1e-4);
    if (b.z > 0.) c += (1. - c.a) * keep * (b.x < 5. ? ring(hit, v, l, J) : bloom(hit, v, l, J, hl));
  } else {
    vec2 cell = floor(q / 28.);
    if (hash(cell, 7u) < .14) {
      vec2 w = q - (cell + .2 + .6 * vec2(hash(cell, 8u), hash(cell, 9u))) * 28.;
      float lw = max(length(w), 1e-4), t = hash(cell, 11u), F = dot(J[0], J[0]) + dot(J[1], J[1]), z = hash(cell, 10u);
      float st = sqrt(max(F + sqrt(max(F * F - 4., 0.)), 2.) * .5);
      float cv = clamp((.5 + 1.4 * z * z - lw) / length(w / lw * J) * ratio + .5, 0., 1.) * (.45 + .75 * hash(cell, 12u)) * mix(.45, 1., smoothstep(1.2, 3., st));
      c += (1. - c.a) * keep * cv * vec4(LINE[t < .3 ? 4 : t < .55 ? 2 : t < .7 ? 1 : t < .9 ? 0 : 3], 1);
    }
  }
  for (int i = 0; i < 6; i++) {
    if (i >= uN.z) break;
    vec4 r = uRip[i];
    float e = length(p - r.xy);
    c += vec4(.95, .93, .85, 1) * r.w * (.16 * clamp(1. - abs(e - r.z) * ratio / 1.2, 0., 1.) + .5 * r.w * exp(-e * e / 40.));
  }
  for (int i = 0; i < 3; i++) {
    if (i >= uN.w) break;
    vec4 g = uGlow[i];
    vec2 w = p - g.xy;
    c.rgb += vec3(1, .9, .72) * g.w * exp(-dot(w, w) / (g.z * g.z));
  }
  c.a = max(c.a, max(c.r, max(c.g, c.b)));
  o = min(c, 1.) * fade;
}`;

export default function suminagashi(s) {
  const canvas = s.el("canvas", "live-canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power"});
  if (!gl) { canvas.remove(); throw new Error("The water needs WebGL2."); }
  const OPS = new Float32Array(1440), M = new Float32Array(48), RIP = new Float32Array(24), G = new Float32Array(12);
  let program = null, vao = null, ubo = null, at = {}, lost = false;
  function build() {
    program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`The water could not be prepared: ${shaders.map(shader => gl.getShaderInfoLog(shader)).join(" ")} ${gl.getProgramInfoLog(program)}`);
    }
    for (const shader of shaders) gl.deleteShader(shader);
    vao = gl.createVertexArray(); ubo = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, OPS.byteLength, gl.DYNAMIC_DRAW);
    gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, "Ops"), 0);
    at = Object.fromEntries(["uMask", "uRip", "uGlow", "uView", "uWater", "uN"].map(name => [name, gl.getUniformLocation(program, name)]));
  }
  try { build(); }
  catch (error) { gl.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); throw error; }

  const live = !s.reduced, narrow = s.size().width <= 700, unit = narrow ? .62 : 1, thin = narrow ? .8 : 1, feather = narrow ? [26, 30] : [90, 70];
  const ops = [], groups = [], ripples = [], shown = [], phase = [0, 1, 2, 3].map(() => s.random() * 6.2832);
  let rips = 0, glows = 0, masks = 0, dirty = true, scale = 1, slow = 0, fast = 0, last = 0, prev = 0, drew = false, side = 0, lastDeath = 0, made = 0;
  const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const int = (low, high) => low + Math.floor(s.random() * (high - low + 1));
  const put = (array, k, ...values) => array.set(values, k);
  // The tray sloshes slowly; the brushes stay still above it, so each form leans downstream.
  const drift = t => (t /= 1000, [unit * (34 * Math.sin(t * .061 + phase[0]) + 14 * Math.sin(t * .137 + phase[1])),
    unit * (22 * Math.sin(t * .053 + phase[2]) + 10 * Math.sin(t * .119 + phase[3]))]);

  // A fan's reach narrows away from its axis, exactly as the shader draws it.
  const reach = (o, vx, vy) => {
    if (!(o.b < 0)) return o.r;
    const x = Math.min(1, Math.max(0, Math.abs(((Math.atan2(vy, vx) / 6.2832 - o.w) % 1 + 1.5) % 1 - .5) / -o.b * 1.6667 - .6667));
    return o.r * (.07 + .93 * (1 - x * x * (3 - 2 * x)));
  };
  // Where a point laid down at op i has since been carried by every later op.
  function forward(i, x, y) {
    for (let j = i + 1; j < ops.length; j++) {
      const o = ops[j], vx = x - o.x, vy = y - o.y, l2 = vx * vx + vy * vy;
      if (o.type === 1) {
        if (l2 > 1e-6 && o.r > 0) { const L = reach(o, vx, vy), f = Math.sqrt(1 + L * L / l2); x = o.x + vx * f; y = o.y + vy * f; }
      } else if (o.type === 2) {
        const th = o.angle * o.amount * Math.exp(-l2 / (o.sigma * o.sigma)), c = Math.cos(th), n = Math.sin(th);
        x = o.x + c * vx - n * vy; y = o.y + n * vx + c * vy;
      } else if (o.type === 3) {
        const al = vx * o.ux + vy * o.uy, ac = vy * o.ux - vx * o.uy;
        const m = o.amp * o.amount * Math.exp(-ac * ac / (o.W * o.W) - al * al / (o.sA * o.sA)) * (1 - o.tine * (.5 - .5 * Math.cos(6.2832 * ac / o.gap)));
        x += o.ux * m; y += o.uy * m;
      }
    }
    return [x, y];
  }
  // State is a function of the clock. Ink fades first; an op shrinks or relaxes only once all older ink is gone.
  function update(now) {
    let active = false, older = false;
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      if (o.type === 1) {
        const k = (now - o.t0) / o.tau;
        o.vis = 1 - ease((now - o.tf) / 4000);
        if (o.vis <= 0 && (!older || o.free)) o.ts ??= now;
        const h = o.ts == null ? 0 : (now - o.ts) / 3000;
        if (h >= 1) { o.gone = true; ops.splice(i--, 1); continue; }
        o.r = o.R * Math.sqrt((1 - Math.exp(-Math.max(0, k))) * (1 - ease(h)));
        older ||= o.vis > 0 && !o.free;
        active ||= k < 7 || o.vis > 0 && o.vis < 1 || h > 0;
      } else {
        if (!older && (o.type === 4 || now > o.t0 + o.dur)) o.tr ??= now;
        const h = o.tr == null ? 0 : (now - o.tr) / (o.type === 4 ? 3000 : 5000);
        if (h >= 1) { ops.splice(i--, 1); continue; }
        if (o.type === 4) o.s = ease((now - o.t0) / 400) * (1 - ease(h));
        else o.amount = ease((now - o.t0) / o.dur) * (1 - ease(h));
        active ||= h > 0 || now - o.t0 < (o.type === 4 ? 400 : o.dur);
      }
    }
    const [dx, dy] = drift(now);
    rips = 0;
    for (let i = ripples.length; i--;) {
      const r = ripples[i], k = (now - r.t0) / 1100;
      if (k >= 1) ripples.splice(i, 1);
      else if (k >= 0 && rips < 6) { put(RIP, rips++ * 4, r.x, r.y, 6 * unit + 3.7 * r.R * k, (1 - k) ** 2); active = true; }
    }
    glows = 0;
    for (let i = ops.length; i-- && glows < 3;) {
      const o = ops[i];
      if (o.ink !== 5 || !(o.vis > 0)) continue;
      const [x, y] = forward(i, o.x, o.y), k = (now - o.t0) / 2500;
      put(G, glows++ * 4, x + dx, y + dy, o.R * .7, .12 * ease(k) * o.vis);
      active ||= k < 1;
    }
    return active;
  }
  function pack() {
    let n = 0;
    for (let i = ops.length; i-- && n < 120;) {
      const o = ops[i], k = n++ * 12;
      if (o.type === 1) put(OPS, k, o.x, o.y, o.r, o.b < 0 ? 1.2 : 1, o.ink + o.kap, o.seed, o.vis, o.w, o.a, o.b, o.c, (o.n || 1) + Math.min(o.wash ?? .3, .99));
      else if (o.type === 2) put(OPS, k, o.x, o.y, o.angle * o.amount, 2, o.sigma, 0, 0, 0, 0, 0, 0, 0);
      else if (o.type === 3) put(OPS, k, o.x, o.y, o.amp * o.amount, 3, o.ux, o.uy, o.sA, o.W, o.tine, o.gap, 0, 0);
      else put(OPS, k, o.x, o.y, o.angle, 4, o.hw, o.hh, o.seed, o.s, 0, 0, 0, 0);
    }
    return n;
  }
  function draw(now) {
    const {width, height, ratio} = s.size();
    const w = Math.max(1, Math.round(width * ratio * scale)), h = Math.max(1, Math.round(height * ratio * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const n = pack(), [dx, dy] = drift(now);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(program); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, OPS, 0, Math.max(n, 1) * 12);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
    gl.uniform4fv(at.uMask, M); gl.uniform4fv(at.uRip, RIP); gl.uniform4fv(at.uGlow, G);
    gl.uniform4f(at.uView, w, h, w / Math.max(1, width), 0);
    gl.uniform4f(at.uWater, feather[0], feather[1], dx, dy);
    gl.uniform4i(at.uN, n, masks, rips, glows);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  }
  const same = (a, b) => a.kind === b.kind && Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) < .5 &&
    Math.abs(a.angle - b.angle) < 1e-3 && Math.abs(a.width - b.width) < .5 && Math.abs(a.height - b.height) < .5;
  // Water under resting sheets is skipped and redrawn the moment one is taken up. Slow frames lower resolution.
  function paint(now) {
    if (lost) return;
    const time = performance.now(), gap = time - prev;
    prev = time;
    if (drew) {
      if (gap > 50) { fast = 0; if (++slow >= 6) { scale = Math.max(.5, scale * .85); slow = 0; } }
      else if (gap < 40) { slow = 0; if (++fast >= 600 && scale < 1) { scale = Math.min(1, scale / .85); fast = 0; } }
    }
    drew = false;
    const resting = live ? (s.geometry()?.sheets || []).filter(sheet => sheet.resting).slice(0, 6) : [];
    const urgent = shown.some(mask => !resting.some(sheet => same(mask, sheet)));
    const active = update(now);
    if (live && !urgent && !dirty && time - last < (active ? 31 : 62)) return;
    masks = resting.length; shown.length = 0;
    resting.forEach((sheet, i) => {
      put(M, i * 8, sheet.x, sheet.y, Math.cos(sheet.angle), Math.sin(sheet.angle));
      put(M, i * 8 + 4, sheet.width / 2 - 6, sheet.height / 2 - 6, 0, 0);
      shown.push(sheet);
    });
    draw(now); last = time; drew = true;
  }
  s.frame(paint);

  function visible(geo, x, y) {
    if (x < 6 || x > geo.width - 6 || y < feather[0] * .6 || y > geo.height - feather[1] * .6) return false;
    return !geo.sheets.some(sheet => {
      const c = Math.cos(sheet.angle), n = Math.sin(sheet.angle), u = x - sheet.x, v = y - sheet.y;
      return Math.abs(c * u + n * v) < sheet.width / 2 + 8 && Math.abs(c * v - n * u) < sheet.height / 2 + 8;
    });
  }
  const spot = o => { const [x, y] = forward(ops.indexOf(o), o.x, o.y), [dx, dy] = drift(s.now); return [x + dx, y + dy]; };
  // Where a pair's two brushes most recently touched, carried to the screen.
  function where(group) {
    const pts = group.last.filter(o => o && !o.gone).map(spot);
    return pts.length ? [(pts[0][0] + pts.at(-1)[0]) / 2, (pts[0][1] + pts.at(-1)[1]) / 2] : null;
  }
  // Two brush points in open water, clear of the sheets and of the forms still floating, alternating sides.
  function place() {
    const size = s.size(), geo = s.geometry() || {width: size.width, height: size.height, sheets: []};
    const taken = groups.filter(group => group.death > s.now).map(where).filter(Boolean);
    let best = null, top = -Infinity, way = 0;
    for (let n = 0; n < 72; n++) {
      const x = s.between(0, geo.width), y = s.between(feather[0] * .6, geo.height - feather[1] * .6);
      const turn = s.random() * Math.PI * 2, half = s.between(35, 55) * unit, cx = Math.cos(turn) * half, cy = Math.sin(turn) * half;
      const ends = [[x - cx, y - cy], [x + cx, y + cy]];
      let seen = 0;
      for (const [ex, ey] of ends) for (let k = 0; k < 9; k++) {
        const rr = k ? 38 * unit : 0;
        seen += visible(geo, ex + Math.cos(k * .785) * rr, ey + Math.sin(k * .785) * rr);
      }
      if (seen < (narrow ? 10 : 12)) continue;
      const sd = Math.sign(narrow ? y - geo.height / 2 : x - geo.width / 2) || 1;
      let score = seen + (sd !== side ? 6 : 0);
      for (const [tx, ty] of taken) score -= 14 * Math.max(0, 1 - Math.hypot(x - tx, y - ty) / (230 * unit));
      if (score > top) { top = score; best = ends; way = sd; }
    }
    if (best) side = way;
    return best;
  }
  function lay(group, [x, y], o) {
    if (ops.length >= 120) return null;
    const [dx, dy] = drift(s.now);
    Object.assign(o, {type: 1, x: x - dx, y: y - dy, r: 0, seed: s.random() * 97, vis: 1, tf: Infinity, ts: null, t0: s.now});
    ops.push(o); group?.drops.push(o); dirty = true;
    if (live) ripples.push({x, y, t0: s.now, R: Math.min(o.R, 60 * unit)});
    return o;
  }
  // Vision lays loose, varied rings; Reality lays crisp threads that grow richer as the work matures.
  function touch(group, [x, y], vision, k) {
    const turn = s.random() * 6.2832, j = (vision ? s.between(1.5, 5) : s.between(.3, 1.2)) * unit, q = s.random();
    const R = (vision ? s.between(25, 35) : s.between(18, 25)) * unit, ink = vision ? q < .18 ? 4 : q < .27 ? 3 : 0 : q < .2 ? 2 : q < .28 ? 3 : 1;
    const o = lay(group, [x + Math.cos(turn) * j, y + Math.sin(turn) * j], {R, tau: 350, ink, wash: ink === 3 ? .4 : .24,
      kap: vision ? s.between(.2, .5) : s.between(.66, .8) - .18 * k, n: vision ? int(2, 4) : 1 + Math.round(k * 1.4), w: (vision ? s.between(2, 6) : s.between(.5, 1.5)) * unit,
      a: (vision ? s.between(1.1, 1.5) : s.between(.9, 1.2)) * thin, b: R / s.between(2.4, 3.6), c: vision ? s.between(.55, .9) : s.between(.25, .5)});
    if (o) group.last[vision ? 0 : 1] = o;
  }
  function retire(group, life) {
    group.death = lastDeath = Math.max(s.now + life, lastDeath + s.between(5000, 9000));
    group.drops.forEach((o, k) => { o.tf = group.death + k * 250; });
  }
  // Two brushes alternate on the same water and press their rings into one another. A kept pair is
  // joined by a shared form between them; the rest are combed through and drawn out into fans.
  function* pair(kept) {
    let ends = place();
    for (let tries = 0; !ends && tries < 8; tries++) { yield 1500; ends = place(); }
    if (!ends) return;
    const group = {drops: [], last: [null, null], death: Infinity}, [V, R] = s.random() < .5 ? ends : [ends[1], ends[0]];
    const n = int(8, 10), m = [(V[0] + R[0]) / 2, (V[1] + R[1]) / 2];
    groups.push(group);
    for (let k = 0; k < n; k++) for (const vision of [true, false]) {
      update(s.now); touch(group, vision ? V : R, vision, k / (n - 1));
      yield s.between(480, 720);
    }
    yield s.between(1200, 2200);
    if (kept) {
      update(s.now); lay(group, m, {ink: 5, R: s.between(36, 46) * unit, tau: 1100, kap: 0, w: Math.atan2(R[1] - m[1], R[0] - m[0]) / 6.2832,
        a: int(72, 96), b: 0, c: s.between(1.3, 1.8)});
      yield 3000;
    } else {
      yield s.between(1500, 4000);
      update(s.now);
      // Most are blown out into a fan from the edge of where the rings meet into open water, then bent by a slow
      // crosscurrent that carries its far threads; the rest are combed straight through toward open water.
      const fan = s.random() < .6, size = s.size(), geo = s.geometry() || {width: size.width, height: size.height, sheets: []};
      const [cx, cy] = where(group) || m, R0 = s.between(210, 260) * unit, ps = group.last.filter(o => o && !o.gone).map(spot);
      // The white point sits just past the pair's outermost ring, so the fan opens into clear water.
      const rb = Math.sqrt(group.drops.reduce((a, o) => a + o.R * o.R, 0) / 2) + 14 * unit;
      const gap = t => Math.max(0, ...ps.map(([px, py]) => (px - cx) * Math.cos(t) + (py - cy) * Math.sin(t))) + rb;
      // Of a few headings along the open water's long side, take the one whose reach stays most in view.
      const base = narrow ? (cx < size.width / 2 ? 0 : Math.PI) : (cy < size.height / 2 ? 1 : -1) * Math.PI / 2;
      let turn = base, top = -1;
      for (let j = -3; j < 4; j++) {
        const t = base + j * .2, k = gap(t);
        let n = s.random() * .5;
        for (const r of [.4, .7, 1]) for (const e of [-.35, 0, .35]) n += visible(geo, cx + Math.cos(t) * k + Math.cos(t + e) * r * R0, cy + Math.sin(t) * k + Math.sin(t + e) * r * R0);
        if (n > top) { top = n; turn = t; }
      }
      let [x, y] = [cx, cy], dir = turn;
      if (fan) {
        const k = gap(turn);
        [x, y] = [cx + Math.cos(turn) * k, cy + Math.sin(turn) * k];
        const f = lay(group, [x, y], {ink: 6 + (s.random() < .7 ? 0 : 3), R: R0, tau: 1800, kap: 0, w: turn / 6.2832, a: int(200, 240), b: -s.between(.2, .24), c: s.between(.8, 1)});
        yield 3200;
        update(s.now);
        if (f && !f.gone) [x, y] = spot(f);
        x += Math.cos(turn) * .85 * R0; y += Math.sin(turn) * .85 * R0; dir += (s.random() < .5 ? 1 : -1) * Math.PI / 2;
      }
      const [dx, dy] = drift(s.now), dur = s.between(fan ? 6000 : 4000, fan ? 8000 : 6000), amp = fan ? s.between(.3, .42) * R0 : s.between(110, 170) * unit;
      ops.push({type: 3, x: x - dx, y: y - dy, ux: Math.cos(dir), uy: Math.sin(dir), amp, sA: fan ? R0 : 1.7 * amp, W: fan ? .6 * R0 : s.between(16, 28) * unit,
        tine: fan ? 0 : .85, gap: fan ? 1 : s.between(7, 11) * unit, amount: 0, t0: s.now, dur, tr: null});
      dirty = true;
      yield dur;
    }
    retire(group, kept ? s.between(70000, 90000) : s.between(50000, 64000));
    if (++made === 2) s.rest();
  }
  // One pair at a time; when the water is full, the oldest form dissolves to make room.
  s.spawn(function* director() {
    yield 200;
    for (;;) {
      for (;;) {
        update(s.now);
        for (let i = groups.length; i--;) if (groups[i].drops.every(o => o.gone)) groups.splice(i, 1);
        const old = groups[0], busy = ops.filter(o => !o.free).length;
        if (busy > 80 && old && old.death > s.now + 4000) {
          old.death = s.now; old.drops.forEach((o, k) => { o.tf = Math.min(o.tf, s.now + k * 250); });
        }
        if (busy <= 66) break;
        yield 700;
      }
      yield* pair(!made || made > 1 && s.random() < .4);
      yield s.between(3000, 8000);
    }
  });
  // Possibilities: orbs land one at a time in open water, some pressed into a spray of spokes; later touches bend them.
  s.spawn(function* scatter() {
    for (;;) {
      yield s.between(1600, 4200);
      update(s.now);
      const size = s.size(), geo = s.geometry() || {width: size.width, height: size.height, sheets: []}, r = 18 * unit;
      const near = groups.filter(group => group.death > s.now).map(where).filter(Boolean), dots = ops.filter(o => o.free && o.vis > 0).map(spot);
      if (dots.length >= 22 || ops.length > 104) continue;
      let best = null, top = .7;
      for (let k = 0; k < 24; k++) {
        const x = s.between(0, geo.width), y = s.between(0, geo.height);
        if (![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => visible(geo, x + a, y + b))) continue;
        const score = s.random() * .3 + Math.min(3, ...near.map(([a, b]) => Math.hypot(x - a, y - b) / (130 * unit)),
          ...dots.map(([a, b]) => Math.hypot(x - a, y - b) / (55 * unit)));
        if (score > top) { top = score; best = [x, y]; }
      }
      if (!best) continue;
      const q = s.random(), R = (6 + 20 * q * q) * unit, ink = s.pick([2, 2, 2, 1, 1, 0, 4, 3]), life = s.now + s.between(40000, 60000), p = s.random();
      const free = o => { if (o) { o.free = true; o.tf = life; } };
      const spray = (size, colour, spokes) => free(lay(null, best, {R: size, tau: 700, ink: 6 + colour, kap: 0, w: 0, a: spokes, b: 0, c: s.between(1, 1.4)}));
      if (p < .25) { spray(R, ink, int(26, 44)); continue; }
      if (p < .5 && R > 12 * unit) { spray(R * 1.3, s.pick([2, 3, 1]), int(44, 64)); yield 700; update(s.now); }
      free(lay(null, best, {R, tau: 550, ink, kap: s.between(0, .05), n: Math.max(2, Math.round(R / unit / 2.6)), wash: s.between(.45, .65),
        w: s.between(.3, .9) * unit, a: s.between(.9, 1.2) * thin, b: R / 2, c: s.between(.4, .7)}));
    }
  });
  // Now and then a slow turn of the water twists a finished pair where its rings meet.
  s.spawn(function* breath() {
    yield s.between(30000, 38000);
    for (;;) {
      update(s.now);
      const alive = groups.filter(group => group.death > s.now + 12000 && group.death < Infinity), at = alive.length && where(s.pick(alive));
      if (at) {
        const [dx, dy] = drift(s.now), turn = s.random() * 6.2832, off = s.between(10, 40) * unit;
        ops.push({type: 2, x: at[0] - dx + Math.cos(turn) * off, y: at[1] - dy + Math.sin(turn) * off, angle: (s.random() < .5 ? -1 : 1) * s.between(1.1, 2),
          sigma: s.between(70, 120) * unit, amount: 0, t0: s.now, dur: 6000, tr: null});
        dirty = true;
      }
      yield s.between(26000, 40000);
    }
  });
  // Lifting a resting sheet pulls a print: the ink beneath it leaves with the paper. Older prints heal.
  s.on("lift", sheet => {
    if (!sheet || !(sheet.width > 0 && sheet.height > 0)) return;
    update(s.now);
    const [dx, dy] = drift(s.now), prints = ops.filter(o => o.type === 4 && o.tr == null);
    prints.forEach((o, k) => {
      if (k >= prints.length - 2 && (o.kind !== sheet.kind || Math.hypot(o.sx - sheet.x, o.sy - sheet.y) > 8)) return;
      if (live) o.tr = s.now; else ops.splice(ops.indexOf(o), 1);
    });
    ops.push({type: 4, kind: sheet.kind, sx: sheet.x, sy: sheet.y, x: sheet.x - dx, y: sheet.y - dy, angle: sheet.angle, hw: sheet.width / 2, hh: sheet.height / 2,
      seed: s.random() * 97, s: 0, t0: live ? s.now : s.now - 400, tr: null});
    dirty = true;
    if (!live) paint(s.now);
  });
  s.on("resize", () => { dirty = true; });
  const onLost = event => { event.preventDefault(); lost = true; };
  const onRestored = () => {
    try { build(); lost = false; dirty = true; if (!live) paint(s.now); }
    catch (error) { console.warn("The water could not be restored", error); }
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return {
    prefill: 28000, snapshot: 70000,
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (!gl.isContextLost()) { gl.deleteVertexArray(vao); gl.deleteBuffer(ubo); gl.deleteProgram(program); }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
