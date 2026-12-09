// Below the waterline, beneath "Designers have to move from the surface to the substrate": a deep blue sea seen over and under,
// a faceted berg's tip in the air and three quarters of it beneath, fish and belugas passing near and far. The berg is
// carved once into four images (its tip, its reflection, its bulk and its distance); each frame lays the moving sea over them.
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

// Linear colours: an ivory sky hazing at the horizon, a high sun on the right, and a sea deepening from blue to navy.
const HEAD = `#version 300 es
precision highp float;
uniform vec4 uV, uC, uM;
const vec3 BG = vec3(.8513, .8122, .7227), HZ = vec3(.9158, .8994, .8434), L = vec3(.702, .6017, -.3811), LW = vec3(.5266, .8006, -.2859),
  WT = vec3(.0078, .184, .523), WB = vec3(.0003, .0203, .126), E = vec3(.035, .022, .018), DIM = vec3(.12, .06, .035);
float sat(float x) { return clamp(x, 0., 1.); }
float ell(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.) / length(p / (r * r)); }
float smin(float a, float b, float k) { float h = sat(.5 + .5 * (b - a) / k); return mix(b, a, h) - k * h * (1. - h); }
vec3 water(float y, float yl) { return mix(WT, WB, pow(sat((y - yl) / (uV.z - yl)), .85)); }
`;

const BAKE = `${HEAD}uniform vec4 uP[100];
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oR;
layout(location = 2) out vec4 oU;
layout(location = 3) out vec4 oD;
const mat3 M = mat3(0, .8, .6, -.8, .36, -.48, -.6, -.48, .64);
vec3 h3(vec3 p) {
  uvec3 v = uvec3(ivec3(p)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) * 2.3283064e-10;
}
float hsh(vec3 p) { return h3(p).x; }
float vn(vec3 p) {
  vec3 i = floor(p), f = p - i;
  vec2 e = vec2(1, 0);
  f *= f * (3. - 2. * f);
  return mix(mix(mix(hsh(i), hsh(i + e.xyy), f.x), mix(hsh(i + e.yxy), hsh(i + e.xxy), f.x), f.y),
    mix(mix(hsh(i + e.yyx), hsh(i + e.xyx), f.x), mix(hsh(i + e.yxx), hsh(i + e.xxx), f.x), f.y), f.z);
}
float fbm(vec3 p, int o) {
  float s = 0., a = .5;
  for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * vn(p); p = M * p * 2.07; a *= .45; }
  return s;
}
// The berg: its blocks fused at their seams, crisp above the water, worn below and notched where the swell washes it.
float berg(vec3 p, int o) {
  vec3 q = p - vec3(-11, 0, 32);
  float d = 1e9;
  for (int b = 0; b < 10; b++) {
    float e = -1e9;
    for (int i = 0; i < 10; i++) { vec4 P = uP[b * 10 + i]; e = max(e, dot(q, P.xyz) - P.w); }
    d = smin(d, e, b < 4 ? .35 : .9);
  }
  if (d > 3.) return d - 1.;
  float w = 1. - smoothstep(-2.5, .5, q.y), e = (q.y - .15) / .3;
  return d + mix(.3, .65, w) * (fbm(q * mix(vec3(.5, .08, .5), vec3(.24), w) + vec3(1.7, 3.1, 5.3), o) - .45) + .3 * exp(-e * e);
}
vec3 nrm(vec3 x) {
  vec2 e = vec2(.04, -.04);
  return normalize(e.xyy * berg(x + e.xyy, 6) + e.yyx * berg(x + e.yyx, 6) + e.yxy * berg(x + e.yxy, 6) + e.xxx * berg(x + e.xxx, 6));
}
// Marches from o along r, t0 to far; a grazing ray returns its share of the pixel and its closest point.
float march(vec3 o, vec3 r, float t0, float far, out float cv, out vec3 x) {
  vec3 v = 1. / r, a = (vec3(-26, -25, 20) - o) * v, b = (vec3(1, 7.5, 44) - o) * v, lo = min(a, b), hi = max(a, b);
  float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(min(hi.x, hi.y), min(hi.z, far)), pa = uV.x / uC.z, best = 9., bt = t;
  cv = 0.; x = o;
  if (t >= end) return 0.;
  for (int i = 0; i < 160; i++) {
    float d = berg(o + t * r, 6), k = d / ((t0 + t) * pa);
    if (k < best) { best = k; bt = t; }
    if (k < .25) break;
    t += max(.65 * d, .5 * (t0 + t) * pa);
    if (t > end) break;
  }
  cv = sat((1. - best) / .75);
  x = o + bt * r;
  return bt;
}
float ao(vec3 x, vec3 n) {
  float o = 0., s = 1.;
  for (int i = 0; i < 5; i++) { float h = .2 + .2 * float(i) + .15 * float(i * i); o += (h - berg(x + h * n, 4)) * s; s *= .65; }
  return sat(1. - .4 * o);
}
float shd(vec3 x, vec3 l) {
  float s = 1., t = .3;
  for (int i = 0; i < 48; i++) {
    float h = berg(x + t * l, 4);
    s = min(s, 5. * h / t);
    t += clamp(h, .15, 2.);
    if (s < .02 || t > 30.) break;
  }
  return smoothstep(0., 1., s);
}
// How much ice the light crosses from x along l.
float thick(vec3 x, vec3 l) {
  float t = .15;
  for (int i = 0; i < 14; i++) { float d = berg(x + t * l, 3); if (d > 0.) break; t += max(-d, .25); }
  return t;
}
vec3 aces(vec3 c) { return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); }
// Ice in the air: snow on shelves, blue-white faces fluted by melt, light through thin edges, darker at the water.
vec3 air(vec3 x, vec3 r) {
  vec3 n = nrm(x), h = normalize(vec3(-n.z, 0, n.x) + 1e-5);
  float occ = ao(x, n), sh = dot(n, L) > 0. ? shd(x + .05 * n, L) : 0.;
  n = normalize(n + .18 * (1. - abs(n.y)) * sin(14. * dot(x, h) + 3. * vn(x * vec3(.9, .15, .9))) * h);
  float dl = dot(n, L), snow = smoothstep(.55, .85, n.y + .25 * (vn(x * 1.3) - .5)), fr = pow(1. - sat(dot(n, -r)), 5.),
    glow = dl < .5 ? exp(-.6 * thick(x, L)) * (1. - snow) * (1. - sat(2. * dl)) : 0.;
  vec3 c = mix(vec3(.72, .84, .9), vec3(.86, .92, .95), snow) * (vec3(2.3, 2.15, 1.95) * max(dl, 0.) * sh + vec3(.34, .44, .56) * (.6 + .4 * n.y) * occ)
    + (vec3(.05, .35, .5) * glow + .25 * fr * HZ) * occ;
  return c * mix(vec3(.55, .75, .9), vec3(1), smoothstep(0., .5, x.y));
}
// Ice under water, worn into scallops: lit from above, dimmer and bluer with depth, the sea glowing through thin edges.
vec3 sea(vec3 x, vec3 r, out float k) {
  vec3 n = nrm(x), c = 2. * x, g = floor(c), b = vec3(9);
  float occ = ao(x, n), sh = dot(n, LW) > 0. ? shd(x + .05 * n, LW) : 0.;
  for (int i = 0; i < 27; i++) {
    vec3 j = g + vec3(i % 3, i / 3 % 3, i / 9) - 1., u = j + h3(j) - c;
    if (dot(u, u) < dot(b, b)) b = u;
  }
  n = normalize(n + .32 * (b - dot(b, n) * n));
  k = max(dot(n, LW), 0.) * sh;
  return min(exp(DIM * x.y) * (vec3(.78, .9, .95) * (vec3(1.1, 1.15, 1.2) * k + vec3(.2, .4, .55) * (.5 + .5 * n.y) * occ)
    + vec3(.01, .12, .25) * exp(-.25 * thick(x, r)) * occ), 1.);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x * uV.x, uV.z - gl_FragCoord.y * uV.y);
  float cy = uC.y, f = uC.z, yl = cy + uM.x, cv, t, k;
  vec3 rd = normalize(vec3((p.x - uC.x) / f, (cy - p.y) / f, 1)), x, ro = vec3(uC.w, .25, 0);
  oA = oR = oU = vec4(0); oD = vec4(0, 0, 0, 1);
  if (p.y < yl + 12.) {
    float ts = rd.y < 0. ? -.25 / rd.y : 1e3;
    t = march(ro, rd, 0., ts, cv, x);
    if (cv > 0.) oA = vec4(sqrt(mix(aces(air(x, rd)), HZ, 1. - exp(-.006 * t))), cv);
    if (p.y > cy) {
      vec3 h = ro + ts * rd, r = rd * vec3(1, -1, 1);
      t = march(h, r, ts, 60., cv, x);
      if (cv > 0.) oR = vec4(sqrt(mix(aces(air(x, r)), HZ, 1. - exp(-.006 * (ts + t)))), 1) * cv;
    }
  }
  if (p.y > yl - 12.) {
    ro.y = -.25;
    t = march(ro, rd, 0., 80., cv, x);
    if (cv > 0.) {
      oU = vec4(sqrt(sea(x, rd, k)), cv);
      t /= 96.;
      oD = vec4(floor(t * 255.) / 255., fract(t * 255.), k, 1);
    }
  }
}`;

const FRAGMENT = `${HEAD}uniform vec4 uR[3], uG[3];
uniform sampler2D uA, uB, uU, uD;
out vec4 o;
const vec3 DEEP = vec3(.002, .014, .05), PAPER = vec3(.8671, .8513, .7742);
const vec4 WAVES[4] = vec4[4](vec4(3.1, 1.2, .6, 0), vec4(-1.6, 3, .75, 1.7), vec4(.9, -3.6, .5, 4), vec4(3.8, 2.6, .9, 2.6)),
  SNOW[3] = vec4[3](vec4(34, .5, 28, 6), vec4(60, .8, 14, 9), vec4(110, 1.4, 6, 14));
float T, px;
vec3 hash(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// Sunlight focused by the moving surface: one over the area a patch of it lights.
float caustic(vec3 x) {
  float d = max(-x.y, 0.);
  vec2 S = 2. * (x.xz + LW.xz * d / LW.y);
  vec3 H = vec3(0);
  for (int i = 0; i < 4; i++) {
    vec4 K = WAVES[i];
    vec2 u = normalize(K.xy);
    H += (.6 - .05 * float(i)) * cos(dot(K.xy, S) - K.z * T + K.w) * vec3(u * u, u.x * u.y);
  }
  H *= min(d, 6.) * .25;
  return mix(1. / max(abs((1. - H.x) * (1. - H.y) - H.z * H.z), .45), 1., smoothstep(6., 16., d));
}
// The waterline: a slow swell, rings where a page left the sea, held straight where one rises.
float wob(float x, float pierce) {
  float w = 1.4 * sin(.013 * x + .7 * T) + .7 * sin(.029 * x - 1.13 * T + 1.) + .4 * sin(.061 * x + 1.9 * T);
  for (int i = 0; i < 3; i++) {
    vec4 R = uR[i];
    float a = T - R.z, d = max(abs(x - R.x) - R.y, 0.) - 65. * a;
    if (R.w > 0. && a > 0.) w += 2.2 * R.w * exp(-.8 * a) * sin(.25 * d) * exp(-d * d / 1600.);
  }
  float e = abs(x - uM.y) - uM.z;
  return w * mix(1., smoothstep(0., 30., e), uM.w) - 2.5 * pierce * exp(-e * e / 9.);
}
void main() {
  T = uV.w; px = uV.x;
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec2 p = vec2(gl_FragCoord.x * px, uV.z - gl_FragCoord.y * uV.y);
  float cx = uC.x, cy = uC.y, f = uC.z, wl = cy + uM.x, pierce = max(max(uG[0].w, uG[1].w), uG[2].w),
    yl = wl + wob(p.x, pierce), dy = p.y - yl;
  vec3 rd = normalize(vec3((p.x - cx) / f, (cy - p.y) / f, 1)), col;
  if (dy < 0.) {
    // Above: ivory sky, then the far sea glazed with sky and berg, each wave fading before it is too fine to draw.
    col = mix(BG, HZ, pow(sat(p.y / cy), 2.));
    if (p.y > cy) {
      float ts = .25 / max(-rd.y, 1e-4), q = .25 * f / (ts * ts);
      vec2 h = vec2(uC.w + ts * rd.x, ts * rd.z),
        g = (.045 * vec2(.181, .983) * cos(dot(vec2(.35, 1.9), h) - .8 * T) * smoothstep(2., 8., 3.25 * q)
        + .03 * vec2(-.19, .982) * cos(dot(vec2(-.6, 3.1), h) - 1.1 * T + 1.) * smoothstep(2., 8., 2. * q)
        + .02 * vec2(.238, .971) * cos(dot(vec2(1.3, 5.3), h) - 1.5 * T + 2.) * smoothstep(2., 8., 1.15 * q)) * .6 * exp(-.12 * ts);
      vec3 nw = normalize(vec3(-g.x, 1, -g.y)), sky = mix(HZ, BG, smoothstep(0., .35, abs(reflect(rd, nw).y)));
      vec4 Rf = texture(uB, (gl_FragCoord.xy - vec2(0, 2. * f * g.y / uV.y)) / vec2(textureSize(uB, 0)));
      if (Rf.a > .004) sky = mix(sky, Rf.rgb * Rf.rgb / (Rf.a * Rf.a) * .92, Rf.a);
      col = mix(vec3(.006, .07, .2), sky, .02 + .98 * pow(1. - abs(dot(rd, nw)), 5.));
      for (int i = 0; i < 3; i++) {
        vec4 R = uR[i];
        float a = T - R.z, e = length(vec2(max(abs(p.x - R.x) - R.y, 0.), (p.y - wl) / .22)) - 65. * a;
        if (R.w > 0. && a > 0.) col *= 1. + .06 * R.w * exp(-.6 * a) * sin(.3 * e) * exp(-e * e / 900.);
      }
    }
    vec4 A = texelFetch(uA, ip, 0);
    col = mix(col, A.rgb * A.rgb, A.a);
  } else {
    // Below: blue water, the berg dappled by moving light and fading into blue, shafts of light and drifting snow.
    vec3 ro = vec3(uC.w, -.25, 0), w = water(p.y, yl);
    vec2 Q = vec2(cx - 1.84 * f, cy + 2.8 * f);
    vec4 U = texelFetch(uU, ip, 0), D = texelFetch(uD, ip, 0);
    float th = atan(p.x - Q.x, Q.y - p.y), cv = U.a, t = cv > 0. ? 96. * (D.r + D.g / 255.) : 1e9,
      ray = smoothstep(.15, .9, .5 * sin(41. * th + .13 * T) + .3 * sin(67. * th - .21 * T + 2.) + .2 * sin(109. * th + .31 * T + 4.)) * exp(-dy / 300.);
    col = w;
    if (cv > 0.) {
      vec3 x = ro + t * rd, ice = U.rgb * U.rgb + D.b * exp(DIM * x.y) * vec3(.4, .7, .9) * (caustic(x) - 1.) * .22;
      col = mix(w, mix(w, ice, exp(-E * t)), cv);
    }
    col += vec3(.03, .065, .1) * ray * (1. - .6 * cv) + vec3(.07, .14, .2) * exp(-dy / 20.);
    for (int i = 0; i < 3; i++) {
      vec4 s = SNOW[i];
      if (t < s.z) continue;
      vec2 q = p - vec2(0, s.w * T), id = floor(q / s.x);
      vec3 h = hash(vec3(id, float(i)));
      vec2 d = q - (id + .2 + .6 * h.xy) * s.x - vec2(4. * sin(.5 * T + 6.3 * h.z), 0);
      if (h.z < .55) col = mix(col, vec3(.85, .93, 1), (.2 + .25 * h.y) * exp(-dot(d, d) / (s.y * s.y + .3 * px * px)) * smoothstep(0., 30., dy));
    }
    for (int i = 0; i < 3; i++) {
      vec4 G = uG[i];
      float xs = p.x + 1.2 * sin(.05 * p.y + 2. * T) - uM.y,
        a = G.z * sat((uM.z - abs(xs)) / px + .5) * sat((p.y - max(G.x, yl)) / px + .5) * sat((G.y - p.y) / px + .5);
      if (a > 0.) col = mix(col, mix(PAPER * vec3(.78, .9, 1) * (.75 + .35 * caustic(ro + 10. * rd / rd.z)), w, 1. - exp(-dy / 140.)), a);
    }
  }
  // The meniscus: a bright lip above a dark line.
  float k1 = (dy + 2.2) / 1.3;
  col = mix(col, vec3(.92, .96, 1), .35 * exp(-k1 * k1));
  col = mix(col, DEEP, .55 * exp(-dy * dy / 1.21));
  o = vec4(pow(max(col, 0.), vec3(1. / 2.2)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * smoothstep(0., 60., p.y), 1);
}`;

// Each animal is a quad around where it swims, drawn by marching its body in its frame.
const FISHV = `#version 300 es
uniform vec4 uV, uC;
uniform float uW;
layout(location = 0) in vec4 aP;
layout(location = 1) in vec4 aF;
layout(location = 2) in vec4 aU;
flat out vec4 vP, vF, vU;
void main() {
  vP = aP; vF = aF; vU = aU;
  vec2 s = vec2(uC.x + uC.z * (aP.x - uC.w) / aP.z, uC.y - uC.z * (aP.y + .25) / aP.z)
    + (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (.66 * aP.w * uC.z / aP.z + 2.);
  gl_Position = vec4(2. * s.x / uW - 1., 1. - 2. * s.y / uV.z, 0, 1);
}`;

const FISHF = `${HEAD}uniform sampler2D uU, uD;
flat in vec4 vP, vF, vU;
out vec4 o;
float K, ph, am;
// A fish a unit long, head along x and back along y: a slender body, a forked tail and a dorsal fin; it swims with its tail.
float fish(vec3 q) {
  float b = .5 - q.x;
  q.z += am * (.012 + b * (.12 * b - .06)) * sin(5.5 * q.x + ph);
  vec2 t = vec2(-.37 - q.x, abs(q.y));
  return min(smin(ell(q - vec3(.07, 0, 0), vec3(.43, .1, .05)), ell(q + vec3(.22, 0, 0), vec3(.26, .05, .028)), .06),
    max(abs(q.z) - .006, min(max(max(-t.x, .78 * (t.y - .015 - .8 * t.x)), .86 * (t.x - .07 - .6 * t.y)),
      max(.04 - q.y, .64 * (q.y - .15 + 1.2 * abs(q.x + .02))))));
}
// A beluga: a round body, a bulging melon and short beak, small flippers and broad flukes that beat up and down.
float whale(vec3 q) {
  float b = .5 - q.x;
  q.y += am * (.004 + .07 * b * b * b * b) * sin(5. * q.x + ph);
  vec3 u = vec3(q.xy, abs(q.z));
  float d = smin(ell(q - vec3(.08, 0, 0), vec3(.34, .12, .12)), ell(q - vec3(.34, .025, 0), vec3(.12, .095, .09)), .06);
  d = smin(smin(d, ell(q + vec3(.25, 0, 0), vec3(.28, .06, .045)), .08), ell(q - vec3(.45, -.03, 0), vec3(.06, .035, .04)), .03);
  d = smin(d, ell(u - vec3(.22, -.09, .1), vec3(.07, .014, .05)), .02);
  return min(d, max(abs(q.y) - .008, max(.651 * (u.x + .42) + .759 * u.z, -.894 * (u.x + .5) - .447 * u.z)));
}
float body(vec3 q) { return K > .5 ? whale(q) : fish(q); }
void main() {
  K = step(.6, vP.w); ph = vF.w; am = length(vF.xyz);
  vec2 p = vec2(gl_FragCoord.x * uV.x, uV.z - gl_FragCoord.y * uV.y);
  float yl = uC.y + uM.x;
  if (p.y < yl + 3.) discard;
  vec3 rd = normalize(vec3((p.x - uC.x) / uC.z, (uC.y - p.y) / uC.z, 1)), F = vF.xyz / am, U = vU.xyz;
  mat3 B = mat3(F, U, cross(F, U));
  vec3 ro = (vec3(uC.w, -.25, 0) - vP.xyz) * B / vP.w, r = rd * B;
  float b = dot(ro, r), h = b * b - dot(ro, ro) + .36;
  if (h < 0.) discard;
  float t = max(-b - sqrt(h), 0.), e = -b + sqrt(h), pa = uV.x / uC.z, best = 9., bt = t;
  for (int i = 0; i < 40; i++) {
    float d = body(ro + t * r), k = d / (t * pa);
    if (k < best) { best = k; bt = t; }
    if (k < .25 || t > e) break;
    t += max(.8 * d, .5 * t * pa);
  }
  // Hidden where the berg stands nearer.
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 S = texelFetch(uU, ip, 0), D = texelFetch(uD, ip, 0);
  float tw = bt * vP.w, cv = sat((1. - best) / .75) * vU.w * (S.a > 0. && 96. * (D.r + D.g / 255.) < tw ? 1. - S.a : 1.);
  if (cv <= 0.) discard;
  // Fish are dark above and silver below; a beluga is white all over.
  vec3 q = ro + bt * r;
  vec2 g = vec2(.003, -.003);
  vec3 n = normalize(g.xyy * body(q + g.xyy) + g.yyx * body(q + g.yyx) + g.yxy * body(q + g.yxy) + g.xxx * body(q + g.xxx)), N = B * n, R = reflect(rd, N);
  float back = smoothstep(.1, .7, n.y);
  vec3 base = K > .5 ? vec3(1.7, 1.6, 1.45) : mix(mix(vec3(.3, .35, .38), vec3(.01, .04, .09), back), vec3(.7, .73, .74), smoothstep(.1, .6, -n.y)),
    env = mix(2. * WB, vec3(.5, .8, 1), smoothstep(-.3, .8, R.y)) + 3. * pow(sat(dot(R, LW)), 40.),
    col = mix(base * vec3(.45, .65, .85) * (.35 + .65 * sat(dot(N, LW))), env, (.7 - .6 * K) * (1. - back));
  col *= .15 + .85 * smoothstep(.018, .03, length(q.xy - vec2(.37 - .05 * K, .02 - .03 * K)));
  col = mix(water(p.y, yl), col * exp(DIM * min(vP.y, 0.) * (1. - .7 * K)), exp(-E * tw));
  o = vec4(pow(max(col, 0.), vec3(1. / 2.2)), 1) * cv;
}`;

function seeded(seed) { return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, seed | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const clamp1 = x => Math.max(0, Math.min(1, x));
// The berg's faces: ten blocks of ten planes. Peaks and a ridge on a plinth; below, a great mass, four lesser and a keel.
const PLANES = (r => {
  const face = (n, o) => { const l = Math.hypot(...n); return [n[0] / l, n[1] / l, n[2] / l, o / l]; },
    at = (n, c) => face(n, n[0] * c[0] + n[1] * c[1] + n[2] * c[2]),
    dir = (az, el) => { az *= Math.PI / 180; el *= Math.PI / 180; return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]; },
    peak = (a, faces, cap) => [...faces.map(([az, el]) => { const P = at(dir(az, el), a); P[3] += .15 * r() - .075; return P; }), cap],
    mass = (c, s) => Array.from({length: 10}, (_, i) => {
      const y = Math.max(-1, Math.min(1, 1 - (2 * i + 1) / 10 + .12 * r() - .06)), a = 2.39996 * i + .4 * r(), k = Math.sqrt(1 - y * y),
        n = [k * Math.cos(a) / s[0], y / s[1], k * Math.sin(a) / s[2]];
      return face(n, 1 + .16 * r() - .08 + n[0] * c[0] + n[1] * c[1] + n[2] * c[2]);
    }),
    floor = face([0, -1, 0], 2);
  return new Float32Array([
    peak([1.2, 6.4, .3], [[-160, 32], [-100, 36], [-35, 28], [30, 40], [100, 36], [170, 30]], floor),
    peak([-4, 4, -.4], [[-125, 36], [-60, 40], [15, 48], [95, 40], [160, 30], [-165, 32]], floor),
    [at([.55, .83, -.1], [1.5, 5.4, 0]), at([.25, .9, -.36], [4.5, 2.8, -1]), at([-.1, .25, -.96], [0, 0, -3]), at([0, .2, .98], [0, 0, 2.8]),
      at([.92, .35, 0], [6.6, 0, 0]), at([-.9, .2, .1], [0, 0, 0]), floor],
    mass([-.6, -.6, 0], [6.8, 1.7, 4.8]),
    peak([3, -23.5, .5], [[-150, -30], [-95, -24], [-30, -17], [20, -15], [80, -20], [150, -28], [205, -30]], face([0, 1, 0], -1.5)),
    mass([-.6, -4.5, .3], [9.2, 3.2, 7]),
    mass([-7, -9.5, -.5], [3.8, 3.4, 4]),
    mass([7, -8, 1], [2.8, 5.5, 3.8]),
    mass([-4.5, -14, 0], [3.6, 3.2, 3.8]),
    mass([5, -17, .6], [2.6, 3.4, 3]),
  ].flatMap(b => Array.from({length: 10}, (_, i) => b[Math.min(i, b.length - 1)])).flat());
})(seeded(7));
// Two schools and two belugas: how many, how long, how far one lags, how widely they spread, the seconds a crossing takes,
// when the first began, the most tail beats a second and how far the group roams off its way.
const SCHOOLS = [[56, .3, 3.4, 1.1, 50, 8, 2.4, 1], [34, .22, 2.6, .8, 44, 6, 3, 1], [2, 2.6, 1.6, 1.4, 90, 16.5, .5, .25]];
const FISH = (r => SCHOOLS.flatMap(([n, len, lag, wide, , , beat], g) => Array.from({length: n}, () =>
  [g, len * (.85 + .3 * r()), lag * r(), wide * (r() + r() - 1), .6 * wide * (r() + r() - 1), 6.2832 * r(), beat * (.85 + .3 * r())])))(seeded(29));
// The second beluga swims a little above the first.
FISH[91][4] = .8;
// Each crossing takes a new way in the view's terms: across from edge to edge, down from the waterline, away from the glass.
// One school sweeps the berg's face to and from the deep, one keeps to the foot of the view; the belugas pass and dive.
const WAYS = new Map();
function way(g, c) {
  const key = 1000 * g + c;
  if (!WAYS.has(key)) {
    if (WAYS.size > 64) WAYS.clear();
    const r = seeded(key + 7), P = [
      [[.1 + .1 * r(), .25 + .15 * r(), 125], [.25, .3 + .1 * r(), 30], [.15, .25 + .1 * r(), 11 + 3 * r()], [-1.25, .2 + .2 * r(), 9]],
      [[-1.25, .75 + .1 * r(), 9], [-.3, .72 + .05 * r(), 10], [.15, .6 + .1 * r(), 16], [.3, .35 + .1 * r(), 125]],
      [[1.4, .88, 26], [.4, .9 + .05 * r(), 22], [-.1, .8, 40], [-.4, .75, 125]],
      [[-.1, .6, 125], [0, .7 + .1 * r(), 40], [.4, .9, 18], [1.4, .95, 14]],
      [[-1.3, .38 + .1 * r(), 16], [-.4, .45, 14], [.6, .45, 16], [.35, .35, 125]],
      [[.1, .25, 125], [.12, .4 + .1 * r(), 40], [-.2, .75, 17], [-1.3, .8, 15]],
    ];
    WAYS.set(key, P[2 * g + (c & 1)]);
  }
  return WAYS.get(key);
}

export default function waterline(s) {
  const canvas = s.el("canvas", "live-canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power"});
  if (!gl) { canvas.remove(); throw new Error("The waterline needs WebGL2."); }
  const FI = new Float32Array(FISH.length * 12);
  let ice = null, sea = null, swim = null, vao = null, fvao = null, fbuf = null, fbo = null, tex = [], it = {}, at = {}, ft = {}, carved = "", lost = false, nf = 0;
  function compile(vs, fs, names) {
    const program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, text]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`The waterline could not be prepared: ${shaders.map(shader => gl.getShaderInfoLog(shader)).join(" ")} ${gl.getProgramInfoLog(program)}`);
    }
    for (const shader of shaders) gl.deleteShader(shader);
    return [program, Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]))];
  }
  function build() {
    [ice, it] = compile(VERTEX, BAKE, ["uV", "uC", "uM", "uP"]);
    [sea, at] = compile(VERTEX, FRAGMENT, ["uV", "uC", "uM", "uR", "uG", "uA", "uB", "uU", "uD"]);
    [swim, ft] = compile(FISHV, FISHF, ["uV", "uC", "uM", "uW", "uU", "uD"]);
    gl.useProgram(ice); gl.uniform4fv(it.uP, PLANES);
    vao = gl.createVertexArray(); fbo = gl.createFramebuffer(); fvao = gl.createVertexArray(); fbuf = gl.createBuffer();
    gl.bindVertexArray(fvao); gl.bindBuffer(gl.ARRAY_BUFFER, fbuf); gl.bufferData(gl.ARRAY_BUFFER, FI.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, 16 * i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    tex = [0, 1, 2, 3].map(i => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    });
    gl.useProgram(sea);
    ["uA", "uB", "uU", "uD"].forEach((name, i) => gl.uniform1i(at[name], i));
    gl.useProgram(swim); gl.uniform1i(ft.uU, 2); gl.uniform1i(ft.uD, 3);
    carved = "";
  }
  try { build(); }
  catch (error) { gl.getExtension("WEBGL_lose_context")?.loseContext(); canvas.remove(); throw error; }

  const live = !s.reduced;
  let W = 1, H = 1, narrow = false, cx = 0, cy = 0, f = 1, m = 40, line = 0, sw = 0, slotX = -1e4, ok = false, camX = 0, big = 0, st = 0;
  // The horizon sits high so three quarters of the berg hang in the water, ending short of where the papers surface.
  function measure() {
    ({width: W, height: H} = s.size());
    narrow = W <= 700; cx = W / 2; cy = (narrow ? .17 : .225) * H; f = Math.max(.55 * W, .6 * H);
    m = Math.min(56, Math.max(30, .055 * H)); line = cy + m; st = .3 * Math.max(0, 2 * f / W - 1.1);
    let fan = W, tall = 1; big = 0;
    for (const q of s.geometry()?.sheets || []) {
      if (!(q.width > 0)) continue;
      fan = Math.min(fan, q.x - (Math.abs(Math.cos(q.angle)) * q.width + Math.abs(Math.sin(q.angle)) * q.height) / 2);
      big = Math.max(big, q.width); tall = Math.max(tall, q.height / q.width);
    }
    sw = Math.min(.45 * big, (line - 24) / tall); slotX = fan - sw / 2 - 48;
    ok = !narrow && big > 0 && slotX - sw / 2 > .3 * W;
    camX = narrow ? -11 : .5 - (Math.min(.5 * W, ok ? slotX - sw / 2 - 28 : W) - W / 2) * 32 / f;
  }
  measure();
  // The papers' clock stops while the page is hidden, so a rising page and its ghost stay in step.
  let unseen = 0, hiddenAt = document.hidden ? performance.now() : null;
  const lib = (time = performance.now()) => (hiddenAt ?? time) - unseen;
  const onVisibility = () => {
    if (document.hidden) { if (hiddenAt == null) hiddenAt = performance.now(); }
    else { if (hiddenAt != null) unseen += performance.now() - hiddenAt; hiddenAt = null; }
  };
  document.addEventListener("visibilitychange", onVisibility);
  let feeds = [], dealt = 0, ended = -1e9, busy = 0, straight = 0, T = 0;
  s.on("deal", detail => {
    feeds = (detail?.feeds || []).map(feed => ({...feed, done: false}));
    dealt = lib(); ended = feeds.length ? Infinity : -1e9;
    busy = performance.now() + Math.max(0, ...feeds.map(feed => feed.delay + feed.rise)) + 3860;
  });

  const G = new Float32Array(12), R = new Float32Array(12);
  // Where a group is: on its way, carried from the view into the water and bent around the berg.
  function spot(g, tau) {
    const [, , , , period, off, , roam] = SCHOOLS[g], u = (tau + off) / period, c = Math.floor(u), s = u - c, k = 1 - s, P = way(g, c),
      [a, b, z] = [0, 1, 2].map(i => k * k * k * P[0][i] + 3 * k * s * (k * P[1][i] + s * P[2][i]) + s * s * s * P[3][i]),
      q = roam * Math.min(1, z / 24), X = camX + (a + st * a ** 3 + (narrow ? .35 : 0)) * W / (2 * f) * z + q * 1.5 * Math.sin(.3 * tau + g),
      Y = -.25 - (line + b * (H - line) - cy) * z / f + q * .8 * Math.sin(.23 * tau + 2 * g),
      e = .01 + .84 * smooth((Y + 25) / 15) + .15 * smooth((Y + 28) / 3), dx = (X + 11) / (13.5 * e), dz = (z - 32) / (10 * e), rho = Math.hypot(dx, dz) + 1e-6,
      sc = (rho ** 4 + 2.07) ** .25 / rho;
    return [13.5 * e * dx * sc - 11, Y, 10 * e * dz * sc + 32];
  }
  // Where an animal is: at its own place in its group's loose cloud.
  const pos = ([g, , lag, a, b, w], t) => {
    const [X, Y, Z] = spot(g, t - lag - .25 * Math.sin(.21 * t + w)), o = a + .25 * Math.sin(.4 * t + w);
    return [X + o * Math.cos(w), Y + b + .15 * Math.sin(.5 * t + 2 * w), Z + o * Math.sin(w)];
  };
  const PH = FISH.map(F => F[5]);
  let was = 0;
  function pose(now) {
    T = now / 1000;
    const time = lib(document.timeline?.currentTime ?? performance.now());
    // Each page is a pale ghost beneath the slot until it breaks the surface; leaving, it sets rings spreading.
    G.fill(0);
    let rising = false;
    const g = big ? 8 * sw / big : 8;
    feeds.forEach((feed, i) => {
      if (feed.done) return;
      const t = time - dealt - feed.delay, h = sw * feed.ratio;
      if (t >= feed.rise) { feed.done = true; R.copyWithin(0, 4); R.set([slotX, sw / 2, T, 1], 8); if (feeds.every(other => other.done)) ended = time; return; }
      rising = true;
      const pre = Math.min(feed.delay, 900);
      const bottom = t < 0 ? line + g + h + 1.2 * h * (pre > 0 ? 1 - smooth((t + pre) / pre) : 0) : line + (h + g) * (1 - smooth(t / feed.rise));
      const top = bottom - h;
      G.set([top, bottom, smooth((time - dealt) / 300), clamp1((line - top) / 6) * clamp1((bottom - line) / 6)], 4 * i);
    });
    straight = rising ? smooth((time - dealt) / 150) : 1 - smooth((time - ended) / 600);
    // Each faces where it goes; its tail beats once per .7 lengths swum, up to its fastest, and less widely when slow. Far
    // ones are drawn first.
    const list = [], dt = Math.min(.1, Math.max(0, T - was));
    was = T;
    FISH.forEach((F, i) => {
      const len = F[1], beat = F[6], [x, y, z] = pos(F, T), A = pos(F, T - .1), d = pos(F, T + .1).map((v, j) => v - A[j]),
        n = Math.hypot(...d) / (.14 * len), am = Math.min(1, Math.max(.3, 4 * n / beat)), hl = Math.hypot(d[0], .6 * d[1], d[2]) || 1,
        hx = d[0] / hl, hy = .6 * d[1] / hl, hz = d[2] / hl, sl = Math.hypot(hx, hz), sx = sl > 1e-3 ? -hz / sl : 0, sz = sl > 1e-3 ? hx / sl : 1,
        ux = -sz * hy, uy = sz * hx - sx * hz, uz = sx * hy, fade = clamp1((118 - z) / 30) * clamp1((z - 1.5) / 1.5);
      PH[i] = (PH[i] + 6.2832 * Math.min(beat, Math.max(beat / 4, n)) * dt) % 6.2832;
      if (fade > 0) list.push([x, Math.min(y, -.25 - (line + 8 - cy) * z / f - .25 * len), z, len, am * hx, am * hy, am * hz, PH[i], ux, uy, uz, fade]);
    });
    list.sort((p, q) => q[2] - p[2]).forEach((v, i) => FI.set(v, 12 * i));
    nf = list.length;
  }
  // The berg is carved again only when the view changes; the sea is drawn over it every frame.
  function carve(w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    tex.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.drawBuffers(tex.map((t, i) => gl.COLOR_ATTACHMENT0 + i));
    gl.viewport(0, 0, w, h);
    gl.useProgram(ice);
    gl.uniform4f(it.uV, W / w, H / h, H, 0); gl.uniform4f(it.uC, cx, cy, f, camX); gl.uniform4f(it.uM, m, 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  let scale = 1, slow = 0, fast = 0, last = 0, prev = 0, drew = false;
  function draw() {
    const {ratio} = s.size(1.25), w = Math.max(1, Math.round(W * ratio * scale)), h = Math.max(1, Math.round(H * ratio * scale)), key = [w, h, cx, cy, f, m, camX].join();
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(vao);
    if (key !== carved) { carve(w, h); carved = key; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    gl.useProgram(sea);
    gl.uniform4f(at.uV, W / w, H / h, H, T); gl.uniform4f(at.uC, cx, cy, f, camX); gl.uniform4f(at.uM, m, ok ? slotX : -1e4, sw / 2, straight);
    gl.uniform4fv(at.uR, R); gl.uniform4fv(at.uG, G);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!nf) return;
    gl.useProgram(swim); gl.bindVertexArray(fvao); gl.bindBuffer(gl.ARRAY_BUFFER, fbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, FI, 0, 12 * nf);
    gl.uniform4f(ft.uV, W / w, H / h, H, T); gl.uniform4f(ft.uC, cx, cy, f, camX); gl.uniform4f(ft.uM, m, 0, 0, 0); gl.uniform1f(ft.uW, W);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nf);
  }
  // Thirty frames a second, full rate while papers surface; slow frames lower the resolution.
  function paint(now) {
    if (lost) return;
    const time = performance.now(), gap = time - prev;
    prev = time;
    if (drew) {
      if (gap > 50) { fast = 0; if (++slow >= 6) { scale = Math.max(.5, scale * .85); slow = 0; } }
      else if (gap < 40) { slow = 0; if (++fast >= 600 && scale < 1) { scale = Math.min(1, scale / .85); fast = 0; } }
    }
    drew = false;
    if (live && time - last < (time < busy ? 15 : 30)) return;
    pose(now); draw(); last = time; drew = true;
  }
  s.frame(paint);
  s.on("resize", () => measure());
  const onLost = event => { event.preventDefault(); lost = true; };
  const onRestored = () => { try { build(); lost = false; if (!live) paint(s.now); } catch (error) { console.warn("The waterline could not be restored", error); } };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return {
    prefill: 0, snapshot: 24000,
    // Where the papers surface, in host pixels: the waterline beside the berg and a sheet's width. They rise slowly.
    source() { measure(); return ok ? {x: slotX, y: line, width: sw, rise: 1000, gap: 1100} : null; },
    dispose() {
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (!gl.isContextLost()) {
        for (const t of tex) gl.deleteTexture(t);
        gl.deleteFramebuffer(fbo); gl.deleteVertexArray(vao); gl.deleteVertexArray(fvao); gl.deleteBuffer(fbuf);
        gl.deleteProgram(ice); gl.deleteProgram(sea); gl.deleteProgram(swim);
      }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
