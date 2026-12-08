const COLUMNS = 18, ROWS = 26, FOCAL = 1000;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class Paper {
  constructor(width, height, x, y, {baseZ = 24, angle = -.075} = {}) {
    this.width = width;
    this.height = height;
    this.baseZ = baseZ;
    this.restAngle = angle;
    this.columns = COLUMNS;
    this.rows = ROWS;
    this.count = (COLUMNS + 1) * (ROWS + 1);
    this.points = new Float64Array(this.count * 3);
    this.previous = new Float64Array(this.count * 3);
    this.vertices = new Float32Array(this.count * 8);
    this.links = [];
    const indices = [];
    const stride = COLUMNS + 1;
    const link = (a, b, length, stiffness) => this.links.push([a * 3, b * 3, length, stiffness]);
    for (let row = 0; row <= ROWS; row++) {
      for (let column = 0; column <= COLUMNS; column++) {
        const i = row * stride + column;
        this.vertices[i * 8 + 6] = column / COLUMNS;
        this.vertices[i * 8 + 7] = row / ROWS;
        if (column < COLUMNS) link(i, i + 1, width / COLUMNS, 1);
        if (row < ROWS) link(i, i + stride, height / ROWS, 1);
        if (column < COLUMNS && row < ROWS) {
          const diagonal = Math.hypot(width / COLUMNS, height / ROWS);
          link(i, i + stride + 1, diagonal, .7);
          link(i + 1, i + stride, diagonal, .7);
          indices.push(i, i + stride, i + 1, i + 1, i + stride, i + stride + 1);
        }
        if (column < COLUMNS - 1) link(i, i + 2, 2 * width / COLUMNS, .16);
        if (row < ROWS - 1) link(i, i + stride * 2, 2 * height / ROWS, .16);
      }
    }
    this.indices = new Uint16Array(indices);
    this.view = {width: innerWidth, height: innerHeight, scroll: scrollY};
    this.lift = 0;
    this.bend = 0;
    this.reset(x, y);
  }

  target(index) {
    const u = this.vertices[index * 8 + 6], v = this.vertices[index * 8 + 7];
    const x = (u - .5) * this.width, y = (v - .5) * this.height;
    const cosine = Math.cos(this.pose.angle), sine = Math.sin(this.pose.angle);
    return [this.pose.x + x * cosine - y * sine, this.pose.y + x * sine + y * cosine,
      this.pose.z + y * .025 - x * .018 + 9 * Math.pow(u * v, 3) + this.bend * (2 * v - 1) ** 2];
  }

  reset(x, y, angle = this.restAngle, lift = 0) {
    this.lift = lift;
    this.pose = {x, y, z: this.baseZ + lift, angle, vx: 0, vy: 0, vz: 0, va: 0};
    this.grab = null;
    for (let i = 0; i < this.count; i++) this.points.set(this.target(i), i * 3);
    this.previous.set(this.points);
    this.updateVertices();
  }

  // A rigid move of the whole sheet, so a scripted flight adds no velocity of its own; only the bend is left to the cloth.
  place(x, y, angle, lift) {
    const pose = this.pose, turn = angle - pose.angle, cosine = Math.cos(turn), sine = Math.sin(turn);
    const rise = this.baseZ + lift - pose.z;
    for (const buffer of [this.points, this.previous]) {
      for (let i = 0; i < buffer.length; i += 3) {
        const dx = buffer[i] - pose.x, dy = buffer[i + 1] - pose.y;
        buffer[i] = x + dx * cosine - dy * sine;
        buffer[i + 1] = y + dx * sine + dy * cosine;
        buffer[i + 2] += rise;
      }
    }
    this.lift = lift;
    Object.assign(pose, {x, y, angle, z: this.baseZ + lift, vx: 0, vy: 0, vz: 0, va: 0});
    this.updateVertices();
  }

  project(index) {
    const offset = index * 3;
    const scale = 1 / (1 - this.points[offset + 2] / FOCAL);
    return {
      x: this.view.width / 2 + (this.points[offset] - this.view.width / 2) * scale,
      y: this.view.height / 2 + (this.points[offset + 1] - this.view.scroll - this.view.height / 2) * scale,
    };
  }

  outline() {
    const edge = [], stride = COLUMNS + 1;
    for (let x = 0; x <= COLUMNS; x += 2) edge.push(this.project(x));
    for (let y = 2; y <= ROWS; y += 2) edge.push(this.project(y * stride + COLUMNS));
    for (let x = COLUMNS - 2; x >= 0; x -= 2) edge.push(this.project(ROWS * stride + x));
    for (let y = ROWS - 2; y > 0; y -= 2) edge.push(this.project(y * stride));
    return edge;
  }

  pick(x, y, time) {
    let closest = 0, distance = Infinity;
    for (let i = 0; i < this.count; i++) {
      const p = this.project(i), d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < distance) { closest = i; distance = d; }
    }
    const point = this.project(closest);
    this.grab = {index: closest, x, y, startX: x, startY: y + this.view.scroll,
      originX: this.pose.x, originY: this.pose.y, angle: this.pose.angle,
      offsetX: point.x - x, offsetY: point.y - y, time, vx: 0, vy: 0,
      target: [...this.points.slice(closest * 3, closest * 3 + 3)]};
  }

  move(x, y, time) {
    if (!this.grab) return;
    const dt = Math.max(.008, Math.min(.08, (time - this.grab.time) / 1000));
    this.grab.vx = this.grab.vx * .55 + (x - this.grab.x) / dt * .45;
    this.grab.vy = this.grab.vy * .55 + (y - this.grab.y) / dt * .45;
    Object.assign(this.grab, {x, y, time});
  }

  release(time, cancel = false) {
    if (!this.grab) {
      if (cancel) Object.assign(this.pose, {vx: 0, vy: 0, vz: 0, va: 0});
      return;
    }
    const fresh = time - this.grab.time < 100 && !cancel;
    this.pose.vx = fresh ? clamp(this.grab.vx * .65, -1400, 1400) : 0;
    this.pose.vy = fresh ? clamp(this.grab.vy * .65, -1400, 1400) : 0;
    this.pose.va = fresh ? clamp(this.grab.vx / 5000, -.4, .4) : 0;
    this.grab = null;
  }

  step(dt, reduced = false) {
    const pose = this.pose, grab = this.grab;
    if (grab) {
      const x = grab.originX + grab.x - grab.startX;
      const y = grab.originY + grab.y + this.view.scroll - grab.startY;
      const lever = this.vertices[grab.index * 8 + 7] - .5;
      const angle = grab.angle + clamp((grab.x - grab.startX) * lever * .0012, -.2, .2);
      if (reduced) Object.assign(pose, {x, y, angle, z: this.baseZ + this.lift, vx: 0, vy: 0, va: 0, vz: 0});
      else {
        pose.vx += ((x - pose.x) * 170 - pose.vx * 24) * dt;
        pose.vy += ((y - pose.y) * 170 - pose.vy * 24) * dt;
        pose.va += ((angle - pose.angle) * 120 - pose.va * 20) * dt;
      }
    } else {
      pose.vx *= Math.exp(-3.8 * dt);
      pose.vy *= Math.exp(-3.8 * dt);
      pose.va *= Math.exp(-5 * dt);
    }
    if (!reduced) {
      pose.x += pose.vx * dt;
      pose.y += pose.vy * dt;
      pose.angle += pose.va * dt;
      pose.vz += (((grab ? this.baseZ + 26 : this.baseZ) + this.lift - pose.z) * 150 - pose.vz * 22) * dt;
      pose.z += pose.vz * dt;
    }
    if (reduced) {
      Object.assign(pose, {z: this.baseZ + this.lift, vx: 0, vy: 0, vz: 0, va: 0});
      for (let i = 0; i < this.count; i++) this.points.set(this.target(i), i * 3);
      this.previous.set(this.points);
      this.updateVertices();
      return 0;
    }
    const damping = Math.exp(-5.5 * dt), force = 58 * dt * dt;
    for (let i = 0; i < this.count; i++) {
      const target = this.target(i), at = i * 3;
      for (let axis = 0; axis < 3; axis++) {
        const current = this.points[at + axis];
        this.points[at + axis] += (current - this.previous[at + axis]) * damping + (target[axis] - current) * force;
        this.previous[at + axis] = current;
      }
    }
    // The grabbed vertex leads the sheet; the rest follows through length constraints.
    const pinned = grab ? grab.index * 3 : -1;
    if (grab) {
      const z = pose.z + 75, scale = 1 - z / FOCAL;
      const goal = [
        this.view.width / 2 + (grab.x + grab.offsetX - this.view.width / 2) * scale,
        this.view.scroll + this.view.height / 2 + (grab.y + grab.offsetY - this.view.height / 2) * scale,
        z,
      ];
      for (let axis = 0; axis < 3; axis++) grab.target[axis] += (goal[axis] - grab.target[axis]) * Math.min(1, dt * 24);
    }
    for (let iteration = 0; iteration < 7; iteration++) {
      for (const [a, b, rest, stiffness] of this.links) {
        const dx = this.points[b] - this.points[a], dy = this.points[b + 1] - this.points[a + 1], dz = this.points[b + 2] - this.points[a + 2];
        const distance = Math.hypot(dx, dy, dz);
        if (distance < .0001) continue;
        const wa = a === pinned ? 0 : 1, wb = b === pinned ? 0 : 1;
        const correction = (distance - rest) / distance * stiffness / (wa + wb);
        this.points[a] += dx * correction * wa;
        this.points[a + 1] += dy * correction * wa;
        this.points[a + 2] += dz * correction * wa;
        this.points[b] -= dx * correction * wb;
        this.points[b + 1] -= dy * correction * wb;
        this.points[b + 2] -= dz * correction * wb;
      }
      if (grab) this.points.set(grab.target, pinned);
    }
    let motion = 0;
    for (let i = 0; i < this.points.length; i++) motion = Math.max(motion, Math.abs(this.points[i] - this.previous[i]));
    this.updateVertices();
    return Math.max(motion, Math.abs(pose.vx) * dt, Math.abs(pose.vy) * dt);
  }

  updateVertices() {
    const p = this.points, stride = COLUMNS + 1;
    for (let i = 0; i < this.count; i++) {
      const row = Math.floor(i / stride), column = i % stride;
      const left = (column ? i - 1 : i) * 3, right = (column < COLUMNS ? i + 1 : i) * 3;
      const up = (row ? i - stride : i) * 3, down = (row < ROWS ? i + stride : i) * 3;
      const ax = p[right] - p[left], ay = p[right + 1] - p[left + 1], az = p[right + 2] - p[left + 2];
      const bx = p[down] - p[up], by = p[down + 1] - p[up + 1], bz = p[down + 2] - p[up + 2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const length = Math.hypot(nx, ny, nz) || 1;
      this.vertices.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], nx / length, ny / length, nz / length], i * 8);
    }
  }
}

export function createPaperRenderer(canvas, paper) {
  const gl = canvas.getContext("webgl", {alpha: true, antialias: true, premultipliedAlpha: false});
  if (!gl) throw new Error("WebGL is not available.");
  function shader(type, source) {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
    return result;
  }
  const vertex = shader(gl.VERTEX_SHADER, `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec2 aUV;
    uniform vec2 uView; uniform float uScroll; uniform float uLayer;
    varying vec3 vNormal; varying vec2 vUV;
    void main() {
      vec2 p = aPosition.xy - vec2(uView.x * .5, uScroll + uView.y * .5);
      vec4 c = vec4(p.x * 2. / uView.x, -p.y * 2. / uView.y, -aPosition.z / 700., 1. - aPosition.z / 1000.);
      // A sheet being handed in by the environment is drawn above every resting sheet, in a band set by its layer
      // and in depth order within it.
      c.z = mix(c.z, .02 * c.z - (.8 + .05 * uLayer) * c.w, min(uLayer, 1.));
      gl_Position = c;
      vNormal = aNormal; vUV = aUV;
    }`);
  const fragment = shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D uPaper; uniform vec3 uBack; uniform vec3 uLight; uniform float uAmbient; uniform float uClip;
    varying vec3 vNormal; varying vec2 vUV;
    void main() {
      // Below the clip line the sheet is still inside the environment that is handing it in.
      if (gl_FragCoord.y < uClip) discard;
      vec3 normal = normalize(gl_FrontFacing ? vNormal : -vNormal);
      vec3 ink = gl_FrontFacing ? texture2D(uPaper, vUV).rgb : uBack;
      float light = uAmbient + (1. - uAmbient) * max(dot(normal, normalize(uLight)), 0.);
      gl_FragColor = vec4(ink * light, 1.);
    }`);
  const program = gl.createProgram();
  gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices = gl.createBuffer(), indices = gl.createBuffer(), textures = new Map();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, paper.vertices, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, paper.indices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [["aPosition", 3, 0], ["aNormal", 3, 12], ["aUV", 2, 24]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 32, offset);
  }
  gl.uniform1i(gl.getUniformLocation(program, "uPaper"), 0);
  gl.enable(gl.DEPTH_TEST);
  const view = gl.getUniformLocation(program, "uView"), scroll = gl.getUniformLocation(program, "uScroll"), back = gl.getUniformLocation(program, "uBack");
  const light = gl.getUniformLocation(program, "uLight"), ambient = gl.getUniformLocation(program, "uAmbient");
  const clipLine = gl.getUniformLocation(program, "uClip"), layer = gl.getUniformLocation(program, "uLayer");
  return {
    texture(key, source, color) {
      if (!textures.has(key)) textures.set(key, {texture: gl.createTexture(), color: []});
      const entry = textures.get(key);
      entry.color = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    draw(sheets, lighting) {
      const model = sheets[0].model;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const width = Math.round(model.view.width * ratio), height = Math.round(model.view.height * ratio);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(view, model.view.width, model.view.height);
      gl.uniform1f(scroll, model.view.scroll);
      gl.uniform3fv(light, lighting.direction);
      gl.uniform1f(ambient, lighting.ambient);
      for (const sheet of sheets) {
        const entry = textures.get(sheet.kind);
        gl.bindTexture(gl.TEXTURE_2D, entry.texture);
        gl.uniform3fv(back, entry.color);
        // sheet.clip is a page-space line; fragments below it are discarded.
        gl.uniform1f(clipLine, sheet.clip == null ? -1 : height - (sheet.clip - model.view.scroll) * height / model.view.height);
        gl.uniform1f(layer, sheet.layer || 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, sheet.model.vertices);
        gl.drawElements(gl.TRIANGLES, sheet.model.indices.length, gl.UNSIGNED_SHORT, 0);
      }
    },
    dispose() {
      gl.deleteBuffer(vertices); gl.deleteBuffer(indices);
      for (const entry of textures.values()) gl.deleteTexture(entry.texture);
      gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment);
    },
  };
}
