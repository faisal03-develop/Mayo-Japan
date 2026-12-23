/* Mayo Japan: what both 3D scenes share. Seeded random numbers, tiling 3D
   noise for the inside of the salt, and chipped loose stones. */
window.MayoSalt = T => {
  'use strict';
  let seed = 4;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = t => t * t * (3 - 2 * t);

  /* ---- tiling 3D noise: r broad clouds, g veins, b crystal cells, a fine ---- */
  const N = 48;
  const lattice = Float32Array.from({ length: 4096 }, rnd);
  const cell = (x, y, z, p) => lattice[((x % p + p) % p) + 16 * ((y % p + p) % p) + 256 * ((z % p + p) % p)];
  const value = (x, y, z, p) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z);
    const side = k => mix(mix(cell(X, Y, k, p), cell(X + 1, Y, k, p), u), mix(cell(X, Y + 1, k, p), cell(X + 1, Y + 1, k, p), u), v);
    return mix(side(Z), side(Z + 1), w);
  };
  const seeds = Array.from({ length: 125 }, () => [rnd(), rnd(), rnd()]);
  const noise = (() => {
    const data = new Uint8Array(N ** 3 * 4);
    let o = 0;
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / N, y = j / N, z = k / N;
      const broad = value(x * 4, y * 4, z * 4, 4) * .65 + value(x * 8 + 3, y * 8, z * 8, 8) * .35;
      const vein = 1 - Math.abs(value(x * 4 + 1, y * 4 + 2, z * 4, 4) * .7 + value(x * 12, y * 12, z * 12, 12) * .3 - .5) * 5;
      let a = 9, b = 9;
      const cx = Math.floor(x * 5), cy = Math.floor(y * 5), cz = Math.floor(z * 5);
      for (let q = 0; q < 27; q++) {
        const gx = cx + q % 3 - 1, gy = cy + Math.floor(q / 3) % 3 - 1, gz = cz + Math.floor(q / 9) - 1;
        const s = seeds[(gx + 5) % 5 + 5 * ((gy + 5) % 5) + 25 * ((gz + 5) % 5)];
        const d = (gx + s[0] - x * 5) ** 2 + (gy + s[1] - y * 5) ** 2 + (gz + s[2] - z * 5) ** 2;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      data[o++] = broad * 255; data[o++] = clamp(vein) * 255;
      data[o++] = clamp(Math.sqrt(b) - Math.sqrt(a)) * 255; data[o++] = value(x * 16, y * 16, z * 16, 16) * 255;
    }
    const t = new T.Data3DTexture(data, N, N, N);
    t.format = T.RGBAFormat; t.minFilter = t.magFilter = T.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  })();

  const chip = (k, detail = 6) => {
    const g = new T.IcosahedronGeometry(1, detail), at = g.attributes.position, p = new T.Vector3();
    const planes = Array.from({ length: 14 }, () => [new T.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), .56 + rnd() * .3]);
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      let r = 1;
      for (const [n, d] of planes) { const c = p.dot(n); if (c > .05) r = Math.min(r, d / c); }
      r *= .97 + (value(p.x * 3 + 4 + k, p.y * 3 + 4, p.z * 3 + 4, 16) - .5) * .22 + (value(p.x * 8 + 9, p.y * 8 + 9 + k, p.z * 8 + 9, 16) - .5) * .06;
      p.multiplyScalar(r); at.setXYZ(i, p.x, p.y * (k % 2 ? .8 : 1), p.z);
    }
    g.deleteAttribute('uv'); g.computeVertexNormals();
    return g;
  };
  return { rnd, mix, clamp, ease, value, noise, chip };
};
