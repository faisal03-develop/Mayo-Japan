/* Mayo Japan: the hero boulder (three.js r160).
   A chiselled rock, pre-cut into fitted Voronoi shards. It opens into chunks,
   crumbles into grains, or is rebuilt as a wall of 8 x 4 x 2 in tiles. */
window.MayoHero = (stage, options) => {
  'use strict';
  const { calm, onTap } = options;
  const T = window.THREE, { rnd, mix, clamp, ease, value, noise, chip } = window.MayoSalt(T);
  const phone = matchMedia('(max-width: 860px)').matches;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error('WebGL 2 is needed'); }
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.BasicShadowMap; /* filtered in our shader */
  const canvas = renderer.domElement, scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, .5, 40);
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  /* ---- light ---- */
  const KEY = V3(-.62, 1, .62).normalize(), sun = new T.DirectionalLight(0xffffff, 1);
  sun.position.copy(KEY).multiplyScalar(7); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 });
  scene.add(sun, sun.target);
  const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const U = { tNoise: { value: noise }, tShadow: { value: blank }, uShadowM: { value: sun.shadow.matrix }, uKey: { value: KEY }, uOpen: { value: 0 }, uTexel: { value: 1 / sun.shadow.mapSize.x } };

  const HEAD = `
    precision highp float; precision highp sampler3D;
    #include <packing>
    uniform sampler3D tNoise; uniform sampler2D tShadow; uniform mat4 uShadowM; uniform vec3 uKey; uniform float uOpen, uTexel;
    vec4 n3(vec3 p) { return texture(tNoise, p); }
    float grid() { return fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); }
    vec3 film(vec3 c) { c = max(c, 0.); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
    float sunlit(vec3 w, vec3 n, float spread) {
      vec4 s = uShadowM * vec4(w + n * .018, 1.); float sum = 0., a = grid() * 6.283;
      for (int i = 0; i < 10; i++) {
        float r = sqrt((float(i) + .5) / 10.) * spread * uTexel, t = a + float(i) * 2.4;
        sum += step(s.z - .0015, unpackRGBAToDepth(texture2D(tShadow, s.xy + vec2(cos(t), sin(t)) * r)));
      }
      return sum / 10.;
    }
    /* salt in daylight. p: place in the rock, thick: how far you see in, toSun: how far light travelled in */
    vec3 salt(vec3 p, vec3 N, vec3 V, vec3 rd, vec3 kd, float thick, float toSun, float powder, float lit) {
      vec3 absorb = vec3(.42, 2.7, 3.5), through = vec3(1.), inside = vec3(0.);
      float ds = thick / float(STEPS), j = grid();
      for (int i = 0; i < STEPS; i++) {
        float t = ds * (float(i) + j); vec3 q = p + rd * t;
        vec4 a = n3(q * .72 + .13), b = n3(q * 1.9 + .41);
        float cloud = smoothstep(.4, .7, a.r), rust = smoothstep(.55, .95, a.g * (.55 + b.r * .8)), seam = 1. - smoothstep(0., .14, b.b);
        float dens = 1.7 + cloud * 5. + seam * 4. + b.a;
        vec3 mu = absorb * (.5 + rust * 2.8);
        vec3 sunIn = exp(-mu * (toSun + t * .35) * .85) * mix(.42, 1.25, lit) + vec3(.34, .22, .2);
        inside += through * dens * ds * sunIn;
        through *= exp(-(mu + dens * .5) * ds);
      }
      inside *= vec3(1., .74, .67) * .44;
      float frost = clamp(smoothstep(.56, .86, n3(p * 1.35 + .6).r * .74 + n3(p * 4.6).a * .36) * .54 + powder, 0., 1.);
      float pit = smoothstep(.62, .9, n3(p * 6.7 + .2).a);
      vec3 skin = mix(vec3(.6, .17, .115), vec3(.86, .64, .57), frost); skin *= 1. - pit * .25 * (1. - frost);
      float key = max(dot(N, uKey), 0.) * lit;
      vec3 sky = mix(vec3(.6, .25, .19), vec3(.72, .64, .66), N.y * .5 + .5);
      vec3 c = mix(inside, skin * (key * .95 + sky * .3), mix(.4, .86, frost));
      vec3 H = normalize(uKey + V), R = reflect(-V, N);
      float gloss = mix(120., 18., frost);
      c += pow(max(dot(N, H), 0.), gloss) * lit * mix(.5, .08, frost);
      c += smoothstep(.55, .95, dot(R, normalize(vec3(.55, .75, .5)))) * .13 * (1. - frost * .7);
      c += pow(1. - max(dot(N, V), 0.), 4.) * vec3(.42, .3, .27) * .7;
      return c;
    }
    vec3 rough(vec3 p, vec3 N, float k) {
      float e = .008;
      #define RH(q) (n3((q) * 1.7).b * .3 + n3((q) * 4.1 + .3).a * .34 + n3((q) * 9.3).a * .22 + n3((q) * 3.1 + .7).b * .2)
      float h = RH(p); vec3 g = vec3(RH(p + vec3(e, 0, 0)), RH(p + vec3(0, e, 0)), RH(p + vec3(0, 0, e))) - h;
      return normalize(N - (g - N * dot(g, N)) / e * k);
    }
    float leave(vec3 p, vec3 d, vec3 c, float r) { vec3 o = p - c; float b = dot(o, d); return -b + sqrt(max(b * b - dot(o, o) + r * r, 0.)); }`;
  const make = (vs, fs, uniforms = {}, extra = {}) => new T.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: vs, fragmentShader: HEAD + fs, defines: { STEPS: phone ? 5 : 9 }, ...extra });

  /* ---- fracture: clip a box by the rock's chisel planes and by the cell walls ---- */
  const clip = (faces, n, d, skin) => {
    const out = [], rim = [];
    for (const f of faces) {
      const pts = [];
      f.pts.forEach((p, i) => {
        const q = f.pts[(i + 1) % f.pts.length], a = p.dot(n) - d, b = q.dot(n) - d;
        if (a <= 0) pts.push(p);
        if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const x = p.clone().lerp(q, a / (a - b)); pts.push(x); rim.push(x); }
      });
      if (pts.length > 2) out.push({ pts, skin: f.skin });
    }
    const ring = [];
    for (const p of rim) if (!ring.some(q => q.distanceToSquared(p) < 1e-8)) ring.push(p);
    if (ring.length > 2) {
      const c = ring.reduce((s, p) => s.add(p), V3(0, 0, 0)).divideScalar(ring.length), u = ring[0].clone().sub(c).normalize(), v = n.clone().cross(u);
      const turn = p => { const w = p.clone().sub(c); return Math.atan2(w.dot(v), w.dot(u)); };
      out.push({ pts: ring.sort((p, q) => turn(p) - turn(q)), skin });
    }
    return out;
  };
  const RAD = V3(1.16, .93, .98);
  const chisel = Array.from({ length: 30 }, (_, i) => {
    const y = 1 - 2 * (i + .5) / 30, a = i * 2.39996 + rnd() * .6, c = Math.sqrt(1 - y * y), n = V3(Math.cos(a) * c, y, Math.sin(a) * c);
    return [n, n.clone().multiply(RAD).length() * (.86 + rnd() * .14)];
  });
  const SHARDS = phone ? 20 : 30, seeds = [];
  while (seeds.length < SHARDS) {
    const p = V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    if (p.length() > .92) continue;
    p.multiply(RAD);
    if (seeds.every(q => q.distanceTo(p) > .36 - seeds.length * .002)) seeds.push(p);
  }
  const cube = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap(n => [1, -1].map(s => {
    const N = V3(...n).multiplyScalar(s), u = V3(n[1], n[2], n[0]), v = N.clone().cross(u);
    return { skin: 1, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => N.clone().addScaledVector(u, a).addScaledVector(v, b).multiplyScalar(1.6)) };
  }));
  const wave = (x, y, z) => value(x + 5, y + 5, z + 5, 16) - .5;
  const bend = p => { /* one field for the whole rock, so neighbours still fit */
    const f = (k, a, o) => V3(wave(p.x * k + o, p.y * k, p.z * k), wave(p.x * k, p.y * k + o, p.z * k), wave(p.x * k, p.y * k, p.z * k + o)).multiplyScalar(a);
    return p.clone().add(f(1.9, .17, 1.3)).add(f(5.2, .055, 2.1)).add(f(13, .02, 3.7));
  };
  const CUT = phone ? 5 : 8, group = new T.Group(); scene.add(group);
  const SHARD_V = `attribute vec2 mark; attribute vec3 pull; uniform float uOpen; varying vec3 vP, vN, vW; varying vec2 vMark; uniform vec3 uC;
    void main() { vP = position + uC; vMark = mark; vec4 w = modelMatrix * vec4(position + pull * mix(.12, 1., uOpen), 1.); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const SHARD_F = `varying vec3 vP, vN, vW; varying vec2 vMark; uniform vec3 uC, uMid; uniform float uR; uniform mat3 uTurn;
    void main() {
      vec3 Vw = normalize(cameraPosition - vW), V = Vw * uTurn, K = uKey * uTurn;
      vec3 N = rough(vP, normalize(vN), mix(.022, .032, vMark.y));
      vec3 rd = refract(-V, N, 1. / 1.25), Nw = uTurn * N;
      vec3 c0 = mix(uMid, uC, uOpen); float r0 = mix(1.05, uR, uOpen);
      float thick = clamp(leave(vP, rd, c0, r0), .12, 1.1), toSun = clamp(leave(vP, K, c0, r0), 0., 1.6) * .55;
      float edge = 1. - smoothstep(0., .055, vMark.x + (n3(vP * 3.7).a - .5) * .05);
      float lit = sunlit(vW, normalize(uTurn * vN), 9.);
      vec3 c = salt(vP, Nw, Vw, uTurn * rd, uKey, thick, toSun, edge * mix(.3, .55, vMark.y) * uOpen - (1. - vMark.y) * .3, lit);
      /* deep cracks close up dark while the rock is whole */
      c *= mix(1., .55, (1. - vMark.y) * (1. - uOpen));
      gl_FragColor = vec4(film(c) + (grid() - .5) / 160., 1.);
    }`;
  const mid = { value: V3(0, 0, 0) }, shards = seeds.map((s, k) => {
    let faces = cube();
    for (const [n, d] of chisel) faces = clip(faces, n, d, 1);
    seeds.forEach((q, j) => { if (j !== k) { const n = q.clone().sub(s), m = q.clone().add(s).multiplyScalar(.5); n.normalize(); faces = clip(faces, n, m.dot(n), 0); } });
    const core = V3(0, 0, 0); let count = 0;
    faces.forEach(f => f.pts.forEach(p => { core.add(p); count++; })); core.divideScalar(count);
    const pos = [], mark = [], pulls = [], idx = [];
    for (const f of faces) {
      const c = f.pts.reduce((a, p) => a.add(p), V3(0, 0, 0)).divideScalar(f.pts.length);
      f.pts.forEach((a, i) => {
        const b = f.pts[(i + 1) % f.pts.length], side = b.clone().sub(a), high = side.clone().cross(c.clone().sub(a)).length() / (side.length() || 1);
        const out = side.cross(c.clone().sub(a)).dot(c.clone().sub(core)) > 0, base = pos.length / 3;
        for (let u = 0; u <= CUT; u++) for (let v = 0; v <= CUT - u; v++) {
          const w = 1 - (u + v) / CUT, p = c.clone().multiplyScalar(w).addScaledVector(a, u / CUT).addScaledVector(b, v / CUT), e = w * high;
          const q = bend(p), pull = core.clone().sub(p); pull.normalize().multiplyScalar(.016 * (1 - ease(clamp(e / .05)))); q.sub(core); pulls.push(pull.x, pull.y, pull.z);
          pos.push(q.x, q.y, q.z); mark.push(e, f.skin);
        }
        const at = (u, v) => base + u * (CUT + 1) - u * (u - 1) / 2 + v;
        const tri = (x, y, z) => out ? idx.push(x, y, z) : idx.push(x, z, y);
        for (let u = 0; u < CUT; u++) for (let v = 0; v < CUT - u; v++) {
          tri(at(u, v), at(u + 1, v), at(u, v + 1));
          if (v < CUT - u - 1) tri(at(u + 1, v), at(u + 1, v + 1), at(u, v + 1));
        }
      });
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('mark', new T.Float32BufferAttribute(mark, 2)); g.setAttribute('pull', new T.Float32BufferAttribute(pulls, 3)); g.setIndex(idx); g.computeVertexNormals();
    /* share normals between the fan triangles of one flat-ish face */
    const near = new Map(), n = g.attributes.normal, key = i => `${(pos[i * 3] * 2e3) | 0},${(pos[i * 3 + 1] * 2e3) | 0},${(pos[i * 3 + 2] * 2e3) | 0}`;
    for (let i = 0; i < n.count; i++) { const q = V3().fromBufferAttribute(n, i), kk = key(i), set = near.get(kk) || near.set(kk, []).get(kk), hit = set.find(o => o.n.clone().normalize().dot(q) > .8); if (hit) { hit.n.add(q); hit.ids.push(i); } else set.push({ n: q, ids: [i] }); }
    near.forEach(set => set.forEach(o => { o.n.normalize(); o.ids.forEach(i => n.setXYZ(i, o.n.x, o.n.y, o.n.z)); }));
    g.computeBoundingSphere();
    const m = new T.Mesh(g, make(SHARD_V, SHARD_F, { uC: { value: core }, uMid: mid, uR: { value: g.boundingSphere.radius * .86 }, uTurn: { value: new T.Matrix3() } }));
    m.castShadow = true; m.frustumCulled = false; group.add(m);
    const dir = core.clone().normalize();
    return { m, core, dir, axis: V3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), phase: rnd() * 6.28, late: rnd(), push: 0, far: 2.4 + rnd() * 2.2,
      rest: core.clone(), open: core.clone().multiplyScalar(1.4).add(V3(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(.22)) };
  });
  /* let the rock sit on the ground */
  let low = 9;
  shards.forEach(o => { const a = o.m.geometry.attributes.position; for (let i = 0; i < a.count; i++) low = Math.min(low, a.getY(i) + o.core.y); });
  const LIFT = -low - .03; mid.value.set(0, 0, 0);

  /* ---- grains and tiles share one instanced look ---- */
  const BIT_V = `attribute vec3 info; varying vec3 vP, vN, vW, vL; varying vec3 vInfo;
    void main() { vInfo = info; vL = position; mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); vN = normalize(m * (normal BOX)); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz;
      vP = position * SPAN + info * 5.; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const bits = (geometry, count, span, box) => {
    const m = new T.InstancedMesh(geometry, make(BIT_V.replace('BOX', '').replace('SPAN', span), `varying vec3 vP, vN, vW, vL, vInfo;
      void main() {
        vec3 V = normalize(cameraPosition - vW), Ng = normalize(vN), N = rough(vP, Ng, ${box ? '.016' : '.03'}); vec3 rd = refract(-V, N, 1. / 1.25);
        float lit = sunlit(vW, Ng, ${box ? '9.' : '5.'});
        ${box ? 'vec3 e = abs(vL) / vec3(.25, .125, .0625); float hi = max(e.x, max(e.y, e.z)), lo = min(e.x, min(e.y, e.z)), two = e.x + e.y + e.z - hi - lo; float powder = smoothstep(.86, 1., two + (n3(vP * 2.).a - .5) * .12) * .75;' : 'float powder = vInfo.x * .9 - .55;'}
        vec3 c = salt(vP, N, V, rd, uKey, ${box ? '.42, .26' : '.3, .2'}, powder, lit);
        ${box ? 'c += vec3(1., .42, .17) * exp(-dot(vW.xy - vec2(0., .8), vW.xy - vec2(0., .8)) * 1.5) * .3 * (1. - powder);' : 'c *= mix(.62, 1., smoothstep(0., .5, vInfo.z));'}
        gl_FragColor = vec4(film(c) + (grid() - .5) / 160., 1.);
      }`), count);
    m.castShadow = true; m.frustumCulled = false; m.visible = false; scene.add(m);
    return m;
  };
  const GRAINS = phone ? 700 : 1700, kinds = [0, 1, 2].map(k => ({ k, list: [] })), quat = () => new T.Quaternion().setFromEuler(new T.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28));
  for (let i = 0; i < GRAINS; i++) {
    const stray = i % 9 === 0, bulk = i < 110, a = rnd() * 6.283, R = 1.2, H = 1.02;
    const size = bulk ? .13 : (phone ? .046 : .034) + rnd() ** 2 * .034;
    const r = bulk ? Math.sqrt(rnd()) * .86 : stray ? R * (.9 + rnd() ** 2 * .75) : R * Math.sqrt(rnd()) * .98;
    const top = H * (1 - (r / R)) + .045 * Math.sin(a * 3 + r * 7), depth = rnd();
    const from = V3(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(Math.cbrt(rnd()) * .85);
    kinds[i % 3].list.push({ from: from.setY(from.y + LIFT), to: V3(Math.cos(a) * r, stray ? size * .6 : Math.max(size * .5, bulk ? mix(.04, top - .15, Math.sqrt(depth)) : top - (1 - depth) * .09), Math.sin(a) * r), size, spin: quat(), end: quat(), late: rnd() * .5, info: [rnd(), rnd(), bulk ? 0 : depth] });
  }
  kinds.forEach(o => {
    const g = chip(o.k, phone ? 1 : 2); g.setAttribute('info', new T.InstancedBufferAttribute(Float32Array.from(o.list.flatMap(q => q.info)), 3));
    o.m = bits(g, o.list.length, '.16', false);
  });
  const brick = (() => { /* 8 x 4 x 2 in with worn edges */
    const g = new T.BoxGeometry(.5, .25, .125, 20, 12, 8), a = g.attributes.position, p = V3(), q = V3(), n = g.attributes.normal, r = .014;
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i); q.set(clamp(p.x, -.25 + r, .25 - r), clamp(p.y, -.125 + r, .125 - r), clamp(p.z, -.0625 + r, .0625 - r));
      const o = p.clone().sub(q); if (o.lengthSq() > 1e-9) { o.normalize(); p.copy(q).addScaledVector(o, r * (.8 + .5 * value(p.x * 30 + 9, p.y * 30 + 9, p.z * 30 + 9, 16))); n.setXYZ(i, o.x, o.y, o.z); }
      a.setXYZ(i, p.x, p.y, p.z);
    }
    return g;
  })();
  const wall = [];
  for (let row = 0; row < 7; row++) for (let i = 0; i < (row % 2 ? 5 : 4); i++) {
    const half = row % 2 && (i === 0 || i === 4), x = row % 2 ? (half ? (i ? .889 : -.889) : (i - 2) * .508) : (i - 1.5) * .508;
    wall.push({ from: V3(rnd() - .5, rnd() * .8, rnd() - .5).add(V3(0, LIFT * .6, 0)), to: V3(x, .127 + row * .254, (rnd() - .5) * .014), size: 1, wide: half ? .492 : 1,
      spin: quat(), end: new T.Quaternion().setFromEuler(new T.Euler(0, (rnd() - .5) * .02 + (rnd() < .5 ? Math.PI : 0), 0)), late: row / 7 * .55 + rnd() * .08, info: [rnd(), rnd(), 1] });
  }
  brick.setAttribute('info', new T.InstancedBufferAttribute(Float32Array.from(wall.flatMap(q => q.info)), 3));
  const tiles = { list: wall, m: bits(brick, wall.length, '1.15', true) };

  /* ---- the ground only shows shadow, so the page's pink runs through ---- */
  const ground = new T.Mesh(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), make(`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    `varying vec3 vW; uniform vec2 uUnder; void main() { float s = 1. - sunlit(vW, vec3(0., 1., 0.), 34.), r = length(vW.xz);
      float under = exp(-r * r * uUnder.y) * uUnder.x; float a = max(s * .5, under) * smoothstep(5., 2., r);
      gl_FragColor = vec4(mix(vec3(.66, .24, .19), vec3(.36, .08, .07), a), a + (grid() - .5) * .008); }`, { uUnder: { value: new T.Vector2(.4, 1.6) } }, { transparent: true, depthWrite: false }));
  scene.add(ground);

  /* ---- motion ---- */
  const FORMS = ['rock', 'chunks', 'grains', 'tiles'];
  const amount = { chunks: calm ? 0 : 1, grains: 0, tiles: 0 }, speed = { chunks: 0, grains: 0, tiles: 0 };
  let form = 'rock', intro = calm ? 1 : 0, running = false, raf = 0, last = 0, slow = 0, clock = 0, ratio = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.75);
  const view = { yaw: -.35, tilt: .1, toYaw: -.35, toTilt: .1, spin: 0, held: false, px: 0, py: 0, sx: 0, sy: 0, over: false, scroll: 0 };
  const M = new T.Matrix4(), P = V3(), Q = new T.Quaternion(), Z = V3(), W = V3(), q2 = new T.Quaternion();
  const fly = (o, t) => {
    if (!o.m.visible && t < .002) return;
    o.m.visible = t > .002;
    o.list.forEach((b, i) => {
      const u = ease(clamp((t - b.late * .62) / .38 / (1 + .0))), s = b.size * clamp(u * 5);
      P.copy(b.from).lerp(b.to, u); P.y += Math.sin(u * Math.PI) * .42 * (1 - b.late * .6);
      o.m.setMatrixAt(i, M.compose(P, Q.copy(b.spin).slerp(b.end, u), Z.setScalar(Math.max(s, 1e-4)).setX(Math.max(s, 1e-4) * (b.wide || 1))));
    });
    o.m.instanceMatrix.needsUpdate = true;
  };
  let still = {};
  const pose = dt => {
    const want = { chunks: form === 'chunks' ? 1 : 0, grains: form === 'grains' ? 1 : 0, tiles: form === 'tiles' ? 1 : 0 };
    if (intro < 1) intro = Math.min(1, intro + dt / 2.1);
    for (const k in amount) {
      if (calm) { amount[k] = want[k]; continue; }
      if (k === 'chunks') { /* a springy break, unhurried on the way back */
        if (intro < 1 && form === 'rock') { amount.chunks = 0; continue; }
        speed[k] += ((want[k] - amount[k]) * 46 - speed[k] * 9.5) * dt; amount[k] += speed[k] * dt;
      } else amount[k] = clamp(amount[k] + Math.sign(want[k] - amount[k]) * dt / (want[k] ? 1.5 : .8));
    }
    const gone = clamp(Math.max(amount.grains, amount.tiles) * 2.6), open = Math.max(0, amount.chunks), I = 1 - (1 - intro) ** 3;
    U.uOpen.value = clamp(Math.max(open, 1 - ease(clamp((intro - .5) * 2)), gone));
    const spot = view.over && !view.held && gone < .05 && intro === 1 ? 1 : 0;
    shards.forEach((o, i) => {
      const t = o.m, late = clamp((I * 1.25 - o.late * .25)), away = 1 - ease(clamp(late));
      P.copy(o.rest).lerp(o.open, open); P.addScaledVector(o.dir, away * o.far + gone * .25); P.y += away * (1.2 + o.late) + open * .24;
      const float = open + away * .5;
      P.y += Math.sin(clock * .9 + o.phase) * .035 * float;
      /* shards under the pointer lift away */
      W.copy(P).setY(P.y + LIFT).project(camera);
      const d = Math.hypot((W.x - view.sx) * camera.aspect, W.y - view.sy), aim = spot * Math.exp(-d * d * 9) * (W.z < 1 ? 1 : 0) * clamp(o.dir.dot(camera.position) / 5 + .5);
      o.push += (aim - o.push) * (1 - Math.exp(-dt * 7)); P.addScaledVector(o.dir, o.push * (.2 + open * .2));
      P.y += LIFT; t.position.copy(P);
      t.quaternion.setFromAxisAngle(o.axis, open * (.42 + Math.sin(clock * .35 + o.phase) * .16) + away * 4 + o.push * .22 + gone * 1.4);
      t.scale.setScalar(Math.max(1e-4, (1 - gone) * mix(1, .4, away))); t.visible = gone < .995;
      t.updateMatrixWorld(); t.material.uniforms.uTurn.value.setFromMatrix4(M.makeRotationFromQuaternion(t.quaternion));
    });
    if (still.g !== amount.grains) { kinds.forEach(o => fly(o, amount.grains)); still.g = amount.grains; }
    if (still.t !== amount.tiles) { fly(tiles, amount.tiles); still.t = amount.tiles; }
    ground.material.uniforms.uUnder.value.set(.52 * mix(1, .35, open) * mix(.1, 1, I) * mix(1, .8, amount.grains) * (1 - amount.tiles * .7), 1.7);
  };
  const frame = t => {
    const gap = Math.max(0, t - last), dt = Math.min(.04, gap / 1000); last = Math.max(last, t); clock += calm ? 0 : dt;
    if (!view.held) { view.toYaw += view.spin * dt; view.spin *= Math.exp(-dt * 2.2); if (!calm) view.toYaw += dt * .05 * (form === 'tiles' ? 0 : 1); }
    if (form === 'tiles' && !view.held) view.toYaw += (Math.round((view.toYaw + .42) / 6.2832) * 6.2832 - .42 - view.toYaw) * (1 - Math.exp(-dt * 1.4)) * (Math.abs(view.spin) < .05 ? 1 : 0);
    const k = calm ? 1 : 1 - Math.exp(-dt * 7), soft = calm ? 1 : 1 - Math.exp(-dt * 3);
    view.yaw += (view.toYaw - view.yaw) * k; view.tilt += (view.toTilt - view.tilt) * k;
    view.px += ((view.over ? view.sx : 0) - view.px) * soft; view.py += ((view.over ? view.sy : 0) - view.py) * soft;
    const small = innerWidth <= 860, dist = (small ? 6.9 * Math.max(1, .95 / camera.aspect) : 6.5 * Math.max(1, 1.62 / camera.aspect)) * (1 + Math.max(0, amount.chunks) * .2 + amount.grains * .06), yaw = view.yaw + view.px * .1, tilt = view.tilt - view.py * .05 + view.scroll * .3;
    /* the light and the ground stay put; the salt turns */
    camera.position.set(0, .98 + Math.sin(tilt) * dist, Math.cos(tilt) * dist); camera.lookAt(0, .98 - view.scroll * .5, 0); camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    pose(dt); turn(yaw);
    renderer.render(scene, camera);
    if (sun.shadow.map) U.tShadow.value = sun.shadow.map.texture;
    if (gap > 30 && gap < 400) slow++; else slow = Math.max(0, slow - .5);
    if (running && slow > 24 && ratio > .7) { ratio = Math.max(.7, ratio * .8); slow = 0; resize(); }
  };
  const spinQ = new T.Quaternion(), UP = V3(0, 1, 0), whole = new T.Group();
  scene.add(whole); whole.add(group, tiles.m, ...kinds.map(o => o.m));
  const turn = yaw => {
    spinQ.setFromAxisAngle(UP, yaw); whole.quaternion.copy(spinQ); whole.updateMatrixWorld(true);
    shards.forEach(o => o.m.material.uniforms.uTurn.value.setFromMatrix4(M.makeRotationFromQuaternion(q2.multiplyQuaternions(spinQ, o.m.quaternion))));
  };
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h;
    if (innerWidth > 860) camera.setViewOffset(w, h, -w * .23, -h * .045, w, h); else camera.setViewOffset(w, h, 0, -h * .02, w, h);
    camera.updateProjectionMatrix();
    if (!running) still1();
  };
  const still1 = () => { frame(performance.now()); frame(performance.now()); };
  const loop = t => { if (!running) return; frame(t); raf = requestAnimationFrame(loop); };
  const run = on => { if (on === running) return; running = on; cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(loop); } };

  /* ---- hands ---- */
  const ray = new T.Raycaster(), at = new T.Vector2(), ball = new T.Sphere(V3(0, .95, 0), 1.15);
  const seen = e => { const b = canvas.getBoundingClientRect(); view.sx = (e.clientX - b.left) / b.width * 2 - 1; view.sy = 1 - (e.clientY - b.top) / b.height * 2; };
  const onSalt = () => { ray.setFromCamera(at.set(view.sx, view.sy), camera); return ray.ray.intersectsSphere(ball); };
  let from = null;
  canvas.addEventListener('pointerdown', e => { if (e.button) return; seen(e); from = { x: e.clientX, y: e.clientY, X: e.clientX, Y: e.clientY, t: e.timeStamp }; view.held = true; view.spin = 0; canvas.setPointerCapture(e.pointerId); stage.classList.add('held'); });
  canvas.addEventListener('pointermove', e => {
    seen(e); if (e.pointerType === 'mouse') { view.over = true; stage.classList.toggle('on', onSalt()); }
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, dt = Math.max(8, e.timeStamp - from.t);
    view.toYaw += dx * .008; view.spin = mix(view.spin, dx * .008 / dt * 1000, .5); view.toTilt = clamp(view.toTilt + dy * .003, .02, .6);
    from.x = e.clientX; from.y = e.clientY; from.t = e.timeStamp;
  });
  const drop = e => {
    if (!from) return;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - from.X, e.clientY - from.Y) < 6;
    if (e.timeStamp - from.t > 90) view.spin = 0;
    from = null; view.held = false; stage.classList.remove('held'); seen(e);
    if (tap && onSalt()) onTap(FORMS[(FORMS.indexOf(form) + 1) % FORMS.length]);
  };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('pointerleave', () => { view.over = false; });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run(false); });
  canvas.addEventListener('webglcontextrestored', () => run(true));
  addEventListener('scroll', () => { view.scroll = calm ? 0 : clamp(scrollY / (stage.clientHeight || 1)); }, { passive: true });

  amount.chunks = 0;
  stage.append(canvas); new ResizeObserver(resize).observe(stage); resize();
  return { run, form(name) { form = name; if (!running) still1(); }, nudge(x) { view.toYaw += x; if (!running) still1(); } };
};
