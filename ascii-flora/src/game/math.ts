export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const u = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);

  const a = hash2i(ix, iz);
  const b = hash2i(ix + 1, iz);
  const c = hash2i(ix, iz + 1);
  const d = hash2i(ix + 1, iz + 1);

  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm2D(x: number, z: number): number {
  return (
    valueNoise2D(x, z) * 0.6 +
    valueNoise2D(x * 2.07 + 17.3, z * 2.07 - 9.1) * 0.28 +
    valueNoise2D(x * 4.13 - 5.2, z * 4.13 + 31.7) * 0.12
  );
}

export function distPointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) {
    return Math.hypot(px - ax, pz - az);
  }
  const t = clamp((wx * vx + wz * vz) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return Math.hypot(px - cx, pz - cz);
}

export function bucketKey(bx: number, bz: number): number {
  return ((bx + 512) << 11) | (bz + 512);
}

export function getWindAt(x: number, z: number, time: number): [number, number] {
  const gust = 0.65 + 0.35 * Math.sin(time * 0.42 + x * 0.04);
  const wx =
    (Math.sin(x * 0.17 + z * 0.09 + time * 1.55) * 0.65 +
      Math.sin(x * 0.31 - time * 2.35) * 0.35) *
    gust;
  const wz =
    (Math.cos(z * 0.15 - x * 0.08 + time * 1.25) * 0.55 +
      Math.cos(z * 0.27 + time * 1.9) * 0.25) *
    gust;
  return [wx, wz];
}
