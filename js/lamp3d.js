/* Mayo Japan: interactive 3D salt lamp (three.js r160).
   The rock follows the outline of the lamp in the original film, cut with
   chisel planes. Its glow is traced through the salt from a bulb inside. */
window.MayoLamp = (stage, options) => {
  'use strict';
  const T = window.THREE, { calm, onToggle } = options;
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) { renderer.dispose(); throw new Error('WebGL 2 is needed'); }
  renderer.outputColorSpace = T.LinearSRGBColorSpace; /* shaders write display colour themselves */
  const canvas = renderer.domElement, scene = new T.Scene(), camera = new T.PerspectiveCamera(27, 1, .1, 30);
  const phone = matchMedia('(max-width: 860px)').matches;
  const { rnd, mix, clamp, value, noise, chip } = window.MayoSalt(T);

  /* ---- shared look ---- */
  const U = {
    tNoise: { value: noise }, uPower: { value: 0 }, uLamp: { value: new T.Vector3(0, .5, 0) }, uScale: { value: 1 },
    uKey: { value: new T.Vector3(-.5, .7, .5) }, uOnyx: { value: 0 }, uPale: { value: 0 }, uTime: { value: 0 }
  };
  const HEAD = `
    precision highp float; precision highp sampler3D;
    uniform sampler3D tNoise; uniform float uPower, uScale, uOnyx, uPale, uTime; uniform vec3 uLamp, uKey;
    const vec3 GLOW = vec3(1., .46, .16);
    vec4 n3(vec3 p) { return texture(tNoise, p); }
    vec3 film(vec3 c) {
      c = max(c, 0.); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
      c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
      return c + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 200.;
    }`;
  const material = (vertexShader, fragmentShader, extra = {}) => new T.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader: HEAD + fragmentShader, ...extra });
  const WORLD = `varying vec3 vP, vN, vW;
    void main() { vP = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

  /* ---- the rock: [height, left half-width, right half-width], traced ---- */
  const OUT = [[0, .24, .27], [.043, .33, .345], [.09, .37, .375], [.139, .39, .4], [.234, .402, .42], [.33, .402, .407], [.426, .389, .392],
    [.52, .378, .38], [.616, .354, .364], [.711, .329, .356], [.807, .287, .338], [.855, .257, .322], [.903, .214, .298], [.95, .166, .26], [.971, .13, .22], [.993, .055, .1], [1, 0, 0]];
  const outline = (v, a) => {
    let i = 1;
    while (i < OUT.length - 1 && OUT[i][0] < v) i++;
    const p = OUT[i - 1], q = OUT[i], t = clamp((v - p[0]) / (q[0] - p[0]));
    const side = .5 + .5 * Math.cos(a);
    return mix(mix(p[1], q[1], t), mix(p[2], q[2], t), side) * (1 - .1 * Math.sin(a) ** 2);
  };
  const cuts = Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.4 + rnd() * .5, y = rnd() * 1.25 - .4, c = Math.sqrt(1 - Math.min(.95, y * y)), n = [Math.cos(a) * c, y, Math.sin(a) * c];
    let far = 0;
    for (let k = 0; k < 500; k++) {
      const v = (k % 25) / 24, b = Math.floor(k / 25) / 20 * 6.283, r = outline(v, b);
      far = Math.max(far, r * Math.cos(b) * n[0] + v * n[1] + r * Math.sin(b) * n[2]);
    }
    return [...n, far * (.945 + rnd() * .045)];
  });
  const surface = (a, v, out) => {
    const c = Math.cos(a), s = Math.sin(a);
    let r = outline(v, a);
    for (const [x, y, z, d] of cuts) {
      const across = x * c + z * s;
      if (across < .05) continue;
      const max = (d - v * y) / across, h = clamp(.5 + .5 * (max - r) / .018);
      r = Math.max(0, mix(max, r, h) - .018 * h * (1 - h));
    }
    const px = r * c, pz = r * s, f = Math.min(1, r * 6);
    r += f * ((value(px * 9 + 9, v * 9, pz * 9 + 9, 16) - .5) * .03 + (value(px * 26 + 30, v * 26, pz * 26 + 30, 16) - .5) * .011);
    out.set(r * c, v + (value(px * 14 + 20, 3, pz * 14 + 20, 16) - .5) * .02 * clamp((v - .85) * 7), r * s);
    return r;
  };
  let volume = 0;
  const rockShape = (() => {
    const rows = phone ? 90 : 130, cols = phone ? 120 : 190, pos = [], nor = [], idx = [];
    const p = new T.Vector3(), q = new T.Vector3(), w = new T.Vector3();
    for (let j = 0; j <= rows; j++) {
      const v = 1 - (1 - j / rows) ** 1.25;
      for (let i = 0; i <= cols; i++) {
        const a = i / cols * Math.PI * 2, r = surface(a, v, p);
        volume += .5 * r * r * (Math.PI * 2 / cols) * 1.25 * (1 - j / rows) ** .25 / rows;
        const e = .006, down = v > .5 ? -e : e;
        surface(a + e * 2, v, q).valueOf(); q.sub(p); surface(a, v + down, w); w.sub(p);
        const n = q.cross(w); if (down > 0) n.negate();
        if (v > .996 || n.lengthSq() < 1e-14) n.set(0, 1, 0);
        n.normalize(); if (n.x * p.x + n.z * p.z + n.y * (p.y - .45) < 0) n.negate();
        pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
        if (j < rows && i < cols) { const k = j * (cols + 1) + i; idx.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  })();
  const eye = { value: new T.Vector3() };
  const rock = new T.Mesh(rockShape, material(WORLD, `
    varying vec3 vP, vN, vW; uniform vec3 uEye;
    const vec3 BULB = vec3(.0, .4, .0);
    float relief(vec3 p) { vec4 a = n3(p * 1.6), b = n3(p * 4.3 + .3); return a.b * .34 + b.a * .26 + b.b * .24 + n3(p * 11.).a * .16; }
    void main() {
      vec3 p = vP, V = normalize(uEye - p), N = normalize(vN);
      float e = .006, h = relief(p);
      vec3 g = vec3(relief(p + vec3(e, 0, 0)), relief(p + vec3(0, e, 0)), relief(p + vec3(0, 0, e))) - h;
      N = normalize(N - (g - N * dot(g, N)) / e * .038);
      if (dot(N, V) < .02) N = normalize(N + V * (.04 - dot(N, V)));
      /* into the salt: how far to the other side (rock as an ellipsoid) */
      vec3 rd = refract(-V, N, 1. / 1.22);
      vec3 rad = vec3(.42, .62, .4), oc = (p - vec3(0, .42, 0)) / rad, dd = rd / rad;
      float A = dot(dd, dd), B = dot(oc, dd), C = dot(oc, oc) - 1.;
      float depth = clamp((-B + sqrt(max(B * B - A * C, 0.))) / A, .06, .95);
      vec3 absorb = mix(vec3(.7, 3.5, 6.6), vec3(.5, 2.1, 3.7), uPale);
      float jitter = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))), ds = depth / float(STEPS);
      vec3 through = vec3(1.), lit = vec3(0.), day = vec3(0.);
      for (int i = 0; i < STEPS; i++) {
        vec3 q = p + rd * ds * (float(i) + jitter);
        vec4 a = n3(q * 1.15 + .13), b = n3(q * 2.7 + .41);
        float cloud = smoothstep(.38, .72, a.r), rust = smoothstep(.62, .95, a.g * (.55 + b.r * .8));
        float edge = 1. - smoothstep(.0, .16, b.b);
        float dens = 1.5 + cloud * 4.2 + edge * 3.2 + b.a * 1.2;
        float speck = smoothstep(.8, .9, n3(q * 5.3).a) * smoothstep(.5, .62, a.r);
        vec3 mu = absorb * (.5 + rust * 3.2) + rust * vec3(1.4, 4.2, 5.) + speck * vec3(9., 15., 16.);
        float d = length(q - BULB);
        vec3 fall = exp(-(absorb * .52 + .7) * d) / (d * d * 4.2 + .075);
        lit += through * dens * fall * ds;
        day += through * dens * ds * (.35 + .65 * smoothstep(0., 1., q.y));
        through *= exp(-(mu + dens * .42) * ds);
      }
      float line = length(cross(BULB - p, rd));
      vec3 glow = lit * vec3(1., .68, .5) * .47 + vec3(1., .7, .4) * exp(-line * line * 85.) * through * 2.2;
      /* outside: frosted chisel marks, soft key light, wet sparkle */
      float frost = smoothstep(.42, .78, n3(p * 2.1 + .6).r * .7 + n3(p * 6.).a * .4) * .8;
      vec3 body = mix(mix(vec3(.6, .235, .165), vec3(.76, .5, .42), uPale), vec3(.87, .74, .69), frost);
      body *= 1. - .45 * smoothstep(.72, .98, n3(p * 1.15 + .13).g) * vec3(.5, 1., 1.1);
      vec3 K = normalize(uKey), H = normalize(K + V);
      float key = max(dot(N, K) * .75 + .25, 0.), rim = pow(1. - max(dot(N, V), 0.), 3.5);
      float gloss = mix(70., 14., frost);
      vec3 c = body * (key * .36 + .035 + .05 * max(N.y, 0.)) + day * body * .1;
      c += pow(max(dot(N, H), 0.), gloss) * (.5 - frost * .38) + rim * vec3(.2, .17, .17) * .35;
      c *= mix(1., .5, uPower);
      c += glow * uPower * mix(1., .8, frost * .7);
      c *= mix(.4, 1., smoothstep(-.02, .09, p.y));
      gl_FragColor = vec4(film(c), 1.);
    }`, { uniforms: { ...U, uEye: eye }, defines: { STEPS: phone ? 9 : 15 } }));

  /* ---- base: turned wood or onyx ---- */
  const FOOT = .125;
  const foot = new T.Mesh(new T.LatheGeometry([[0, 0], [.27, 0], [.315, .008], [.352, .035], [.362, .065], [.35, .098], [.325, .116], [.3, .12], [0, .12]].map(p => new T.Vector2(...p)), 96),
    material(WORLD, `
    varying vec3 vP, vN, vW;
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW), K = normalize(uKey), p = vP;
      vec4 a = n3(p * vec3(.5, 3., .5) + .2);
      float ring = length(p.xz * vec2(1., .55) + vec2(.5, .1) + (a.r - .5) * .12), grain = .5 + .5 * sin(ring * 74. + a.a * 3.);
      vec3 wood = mix(vec3(.17, .062, .026), vec3(.34, .145, .062), grain * .3 + a.a * .6) * (.75 + n3(p * vec3(1., 9., 9.)).a * .4);
      vec4 s = n3(p * vec3(1.3, 3.2, 1.3) + .5);
      vec3 onyx = mix(vec3(.62, .72, .6), vec3(.93, .9, .8), smoothstep(.3, .7, s.r));
      onyx = mix(onyx, vec3(.5, .34, .2), smoothstep(.75, 1., s.g) * .55);
      vec3 col = mix(wood, onyx, uOnyx);
      float key = max(dot(N, K) * .7 + .3, 0.), spec = pow(max(dot(N, normalize(K + V)), 0.), mix(38., 90., uOnyx));
      float lip = smoothstep(.02, .125, p.y);
      vec3 c = col * (key * .34 + .03) + spec * mix(.14, .5, uOnyx) + pow(1. - max(dot(N, V), 0.), 4.) * .05;
      c += col * GLOW * uPower * (lip * lip * mix(.55, .8, uOnyx) + max(N.y, 0.) * .9 + .05);
      c += onyx * vec3(1., .62, .3) * uPower * uOnyx * (.16 + lip * .5);
      c *= smoothstep(-.02, .05, p.y) * .75 + .25;
      gl_FragColor = vec4(film(c), 1.);
    }`));
  rock.position.y = FOOT - .012;
  const cord = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[.3, .03, -.12], [.45, .035, -.2], [.62, .014, -.22], [.95, .014, -.42], [1.4, .014, -.4], [2.1, .014, -1.2], [3.4, .014, -1.6]].map(p => new T.Vector3(...p))), 80, .011, 8),
    material(WORLD, `varying vec3 vP, vN, vW;
    void main() { vec3 L = uLamp - vW; float d = length(L); vec3 N = normalize(vN);
      vec3 c = vec3(.02) * max(dot(N, normalize(uKey)), .2) + GLOW * uPower * max(dot(N, L / d), 0.) * .05 / (d * d + .1);
      float far = smoothstep(3., 1.2, length(vW.xz)); gl_FragColor = vec4(mix(vec3(.0509, .047, .0392), film(c), far), 1.); }`));
  const lamp = new T.Group(); lamp.add(rock, foot, cord); scene.add(lamp);

  /* ---- slate table with the pool of light ---- */
  const BACK = 'vec3(.0509, .047, .0392)';
  scene.background = new T.Color().setRGB(.0509, .047, .0392);
  const floor = new T.Mesh(new T.CircleGeometry(9, 48).rotateX(-Math.PI / 2), material(WORLD, `
    varying vec3 vP, vN, vW;
    void main() {
      vec3 p = vW, V = normalize(cameraPosition - p); float r = length(p.xz), e = .02;
      float h = n3(p.xzx * vec3(.55, .55, .0) + .2).r + n3(p.xzx * vec3(2.4, 2.4, .0)).a * .35;
      float hx = n3((p.xzx + vec3(e, 0, 0)) * vec3(.55, .55, .0) + .2).r + n3((p.xzx + vec3(e, 0, 0)) * vec3(2.4, 2.4, .0)).a * .35;
      float hz = n3((p.xzx + vec3(0, e, 0)) * vec3(.55, .55, .0) + .2).r + n3((p.xzx + vec3(0, e, 0)) * vec3(2.4, 2.4, .0)).a * .35;
      vec3 N = normalize(vec3((h - hx) * 1.6, 1., (h - hz) * 1.6));
      vec3 slate = vec3(.05, .05, .054) * (.35 + h * .75);
      vec3 L = uLamp - p; float d2 = dot(L, L); L /= sqrt(d2);
      vec3 c = slate * (.35 + .4 * max(dot(N, normalize(uKey)), 0.));
      c += slate * GLOW * uPower * uScale * uScale * max(dot(N, L), 0.) * 3.1 / (d2 + .08);
      vec3 R = reflect(-V, N); float along = max(dot(uLamp - p, R), 0.), miss = length(uLamp - p - R * along) / uScale;
      float fres = .05 + .5 * pow(1. - max(dot(N, V), 0.), 4.);
      c += GLOW * uPower * fres * exp(-miss * miss * 7.) * .7;
      float under = smoothstep(.27, .52, r / uScale);
      c *= mix(.05, 1., under);
      gl_FragColor = vec4(mix(${BACK}, film(c), smoothstep(5.2, 1.5, r)), 1.);
    }`));
  scene.add(floor);

  /* ---- loose salt: a pile to the left and front, strays to the right ---- */
  const COUNT = phone ? 210 : 420, KINDS = 4, stones = [];
  for (let i = 0; i < COUNT; i++) {
    const pile = i < COUNT * .62, big = i < 7;
    const a = pile ? 2.55 + (rnd() + rnd() + rnd() - 1.5) * .95 : rnd() * 6.283;
    const gap = pile ? .05 + rnd() * rnd() * .8 : .12 + rnd() * 1.15;
    const size = big ? .05 + rnd() * .022 : .011 + rnd() ** 2.4 * .036;
    const heap = pile ? Math.max(0, .13 - Math.abs(gap - .24) * .5) * Math.max(0, 1 - Math.abs(a - 2.55) * 1.2) : 0;
    stones.push({ a, gap, size, y: heap * rnd(), spin: new T.Quaternion().setFromEuler(new T.Euler(rnd() * 6, rnd() * 6, rnd() * 6)), tone: rnd(), tall: .7 + rnd() * .6 });
  }
  const chipLook = material(`attribute float tone; varying vec3 vW, vP, vN; varying float vTone;
    void main() { vP = position + tone * 7.; vTone = tone; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `
    varying vec3 vW, vP, vN; varying float vTone;
    void main() {
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
      vec4 a = n3(vP * .16), b = n3(vP * .4);
      N = normalize(N + (vec3(b.a, a.a, b.r) - .5) * .7);
      vec3 col = vTone < .3 ? vec3(.86, .8, .77) : vTone < .78 ? vec3(.8, .46, .36) : vec3(.55, .2, .13);
      col = mix(col, vec3(.88, .76, .7), smoothstep(.45, .75, a.r) * .55);
      vec3 L = uLamp - vW; float d2 = dot(L, L); L /= sqrt(d2);
      vec3 K = normalize(uKey);
      float key = max(dot(N, K) * .7 + .3, 0.);
      vec3 c = col * (key * .17 + .02) + pow(max(dot(N, normalize(K + V)), 0.), 60.) * .3;
      float face = max(dot(N, L), 0.), back = pow(max(dot(-L, V), 0.), 1.5) * .6 + .2 + .3 * pow(1. - max(dot(N, V), 0.), 2.);
      float reach = uPower * uScale * uScale / (d2 + .06);
      c += col * GLOW * reach * (face * .8 + back * (.5 + a.b * .6));
      c += vec3(1., .66, .36) * reach * pow(max(dot(N, normalize(L + V)), 0.), 46.) * .55;
      c *= smoothstep(-.012, .035, vW.y) * .6 + .4;
      gl_FragColor = vec4(mix(${BACK}, film(c), smoothstep(3.4, 1.5, length(vW.xz))), 1.);
    }`);
  const piles = Array.from({ length: KINDS }, (_, k) => {
    const mine = stones.filter((_, i) => i % KINDS === k), g = chip(k);
    g.setAttribute('tone', new T.InstancedBufferAttribute(Float32Array.from(mine, s => s.tone), 1));
    const m = new T.InstancedMesh(g, chipLook, mine.length); m.frustumCulled = false; m.userData = mine; scene.add(m);
    return m;
  });
  /* each stone's shadow falls away from the lamp */
  const shade = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.32, 0, 0), material(`varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }`, `varying vec2 vUv;
    void main() { vec2 q = (vUv - vec2(.3, .5)) * vec2(vUv.x < .3 ? 3.4 : 1.45, 2.1); gl_FragColor = vec4(0., 0., 0., smoothstep(1., .1, length(q)) * mix(.4, .72, uPower)); }`,
  { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), COUNT);
  shade.frustumCulled = false; scene.add(shade);
  const place = s => {
    const m = new T.Matrix4(), p = new T.Vector3(), v = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    let n = 0;
    for (const mesh of piles) {
      mesh.userData.forEach((o, i) => {
        const r = .36 * s + o.gap + o.size;
        p.set(Math.cos(o.a) * r, o.y + o.size * .55, Math.sin(o.a) * r); v.set(o.size, o.size * o.tall, o.size);
        mesh.setMatrixAt(i, m.compose(p, o.spin, v));
        p.y = .002; v.set(o.size * 3.4, 1, o.size * 2.4); q.setFromAxisAngle(up, -o.a);
        shade.setMatrixAt(n++, m.compose(p, q, v));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    shade.instanceMatrix.needsUpdate = true;
  };

  /* ---- glow in the air, and dust drifting through it ---- */
  const air = (front) => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 1), material(`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      `varying vec2 vUv; void main() { float r = length(vUv - .5) * 2., a = pow(max(1. - r, 0.), ${front ? '3.' : '2.2'});
       a += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) * .012 * step(r, .98);
       gl_FragColor = vec4(vec3(1., .5, .2) * a * uPower * ${front ? '.2' : '.34'}, 1.); }`,
      { transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: !front }));
    m.renderOrder = front ? 5 : 1; scene.add(m); return m;
  };
  const halo = air(false), veil = air(true);
  const DUST = 70, dustAt = new Float32Array(DUST * 3).map((_, i) => i % 3 === 1 ? rnd() * 1.5 : (rnd() - .5) * 2.6);
  const dustShape = new T.BufferGeometry(); dustShape.setAttribute('position', new T.BufferAttribute(dustAt, 3));
  const dust = new T.Points(dustShape, material(`uniform float uTime; varying float vA; uniform vec3 uLamp;
    void main() { vec3 p = position; p += vec3(sin(uTime * .11 + p.y * 9.), sin(uTime * .07 + p.x * 7.), cos(uTime * .09 + p.y * 8.)) * .13;
      p.y = mod(p.y + uTime * .012, 1.5); float d = distance(p, uLamp); vA = smoothstep(1.4, .3, d) * smoothstep(0., .2, p.y) * smoothstep(1.5, 1.2, p.y);
      vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = 9. / -v.z; }`,
  'varying float vA; void main() { float a = smoothstep(.5, .1, length(gl_PointCoord - .5)); gl_FragColor = vec4(vec3(1., .66, .36) * a * vA * uPower * .5, 1.); }',
  { transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
  dust.frustumCulled = false; scene.add(dust);

  /* ---- state, eased every frame ---- */
  const sizeOf = kg => Math.cbrt(kg / 40);
  const want = { on: true, dim: .85, size: sizeOf(options.kg), onyx: 0, pale: 0, yaw: .0, tilt: .16, kx: 0, ky: 0 };
  const now = { power: 0, size: want.size, onyx: 0, pale: 0, yaw: -.7, tilt: .3, kx: 0, ky: 0 };
  let spin = 0, held = false, touched = 0, running = false, last = 0, raf = 0, slow = 0, ratio = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.75), placed = 0;

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (innerWidth > 860) camera.setViewOffset(w, h, -w * .2, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (!running) frame(performance.now(), true);
  };
  const frame = (t, still) => {
    /* a frame's timestamp can predate `last` when the page is busy: never step back */
    const gap = Math.max(0, t - last), dt = Math.min(.05, gap / 1000); last = Math.max(last, t);
    const go = (k, rate) => still && calm ? 1 : 1 - Math.exp(-dt * rate);
    /* a filament warms quickly and cools slowly */
    const p = want.on ? .1 + want.dim * .95 : 0;
    now.power += (p - now.power) * go(0, p > now.power ? 4.5 : 3);
    for (const k of ['size', 'onyx', 'pale', 'kx', 'ky']) now[k] += (want[k] - now[k]) * go(0, 5);
    if (!held) { want.yaw += spin * dt; spin *= Math.exp(-dt * 2.4); }
    const sway = calm || t - touched < 5000 ? 0 : Math.sin((t - touched - 5000) / 4200) * .38 * Math.min(1, (t - touched - 5000) / 3000);
    now.yaw += (want.yaw + sway - now.yaw) * go(0, touched ? 9 : 1.8); now.tilt += (want.tilt - now.tilt) * go(0, touched ? 9 : 1.8);

    const s = now.size, view = mix(1, s, .5), tall = 1.12;
    if (Math.abs(s - placed) > .0005) { place(s); placed = s; lamp.scale.setScalar(s); }
    U.uPower.value = now.power; U.uScale.value = s; U.uOnyx.value = now.onyx; U.uPale.value = now.pale; U.uTime.value = t / 1000;
    U.uLamp.value.set(0, (FOOT + .4) * s, 0);
    const fit = Math.max(1, 1.02 / camera.aspect), dist = 2.72 * view * fit * (1 + .13 * Math.max(0, s - .62) / .38), aim = tall * .47 * mix(1, s, .85) - .03;
    camera.position.set(Math.sin(now.yaw) * Math.cos(now.tilt) * dist, aim + Math.sin(now.tilt) * dist, Math.cos(now.yaw) * Math.cos(now.tilt) * dist);
    camera.lookAt(0, aim, 0); camera.updateMatrixWorld();
    U.uKey.value.set(-.75 + now.kx * .9, .75 + now.ky * .6, .65).applyQuaternion(camera.quaternion);
    lamp.updateMatrixWorld(true); eye.value.copy(camera.position); rock.worldToLocal(eye.value);
    halo.position.copy(U.uLamp.value).addScaledVector(camera.position.clone().sub(U.uLamp.value).normalize(), -.6 * s); halo.quaternion.copy(camera.quaternion); halo.scale.setScalar(3.5 * s);
    veil.position.copy(U.uLamp.value); veil.quaternion.copy(camera.quaternion); veil.scale.setScalar(1.7 * s);
    renderer.render(scene, camera);

    /* drop resolution rather than frames on slower devices */
    if (running && gap > 30 && gap < 400) slow++; else slow = Math.max(0, slow - .5);
    if (slow > 24 && ratio > .7) { ratio = Math.max(.7, ratio * .8); slow = 0; renderer.setPixelRatio(ratio); }
  };
  const loop = t => { if (!running) return; frame(t); raf = requestAnimationFrame(loop); };
  const run = on => {
    if (on === running) return;
    running = on; cancelAnimationFrame(raf);
    if (on) { last = performance.now(); raf = requestAnimationFrame(loop); }
  };

  /* ---- hands ---- */
  const ray = new T.Raycaster(), at = new T.Vector2();
  const overLamp = e => {
    const b = canvas.getBoundingClientRect();
    at.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    ray.setFromCamera(at, camera);
    return ray.intersectObjects([rock, foot]).length > 0;
  };
  let from = null;
  canvas.addEventListener('pointerdown', e => { if (e.button) return; from = { x: e.clientX, y: e.clientY, X: e.clientX, Y: e.clientY, t: e.timeStamp }; held = true; spin = 0; canvas.setPointerCapture(e.pointerId); stage.classList.add('held'); });
  canvas.addEventListener('pointermove', e => {
    const b = canvas.getBoundingClientRect();
    if (e.pointerType === 'mouse') { want.kx = (e.clientX - b.left) / b.width * 2 - 1; want.ky = 1 - (e.clientY - b.top) / b.height * 2; }
    if (!from) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, dt = Math.max(8, e.timeStamp - from.t);
    touched = performance.now(); want.yaw -= dx * .0085; spin = mix(spin, -dx * .0085 / dt * 1000, .5);
    want.tilt = clamp(want.tilt + dy * .004, .04, .62);
    from.x = e.clientX; from.y = e.clientY; from.t = e.timeStamp;
  });
  const drop = e => {
    if (!from) return;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - from.X, e.clientY - from.Y) < 6;
    if (e.timeStamp - from.t > 90) spin = 0;
    from = null; held = false; stage.classList.remove('held');
    if (tap && overLamp(e)) onToggle();
  };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  stage.addEventListener('keydown', e => {
    const k = { ArrowLeft: [.25, 0], ArrowRight: [-.25, 0], ArrowUp: [0, .07], ArrowDown: [0, -.07] }[e.key];
    if (k) { want.yaw += k[0]; want.tilt = clamp(want.tilt + k[1], .04, .62); touched = performance.now(); }
    else if (e.key === 'Enter' || e.key === ' ') onToggle();
    else return;
    e.preventDefault();
    if (!running) frame(performance.now(), true);
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run(false); });
  canvas.addEventListener('webglcontextrestored', () => run(true));

  stage.append(canvas);
  place(now.size); placed = now.size; lamp.scale.setScalar(now.size);
  new ResizeObserver(resize).observe(stage); resize();
  return {
    run,
    set(k, v) {
      if (k === 'kg') want.size = sizeOf(v); else want[k] = v;
      if (!running) frame(performance.now(), true);
    },
    /* rock height in cm for a weight, from this shape's volume and halite at 2.16 g/cm3 */
    height: kg => Math.cbrt(kg * 1000 / 2.16 / volume)
  };
};
