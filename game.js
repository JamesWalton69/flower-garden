/* WILDWEAVE — an explorable ASCII garden. Pure code, no external assets. */
'use strict';
(function () {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash2 = (x, y) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const mulberry32 = (a) => function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (rng, arr) => arr[(rng() * arr.length) | 0];
  const hexRGB = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const lum3 = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const scale3 = (c, s) => [c[0] * s, c[1] * s, c[2] * s];

  const canvas = document.getElementById('gl');
  const fatalEl = document.getElementById('fatal');
  function fatal(message) {
    if (!fatalEl) return;
    fatalEl.classList.remove('hidden');
    fatalEl.textContent = 'WILDWEAVE could not take root.\n\n' + message;
  }
  window.addEventListener('error', (e) => fatal((e.message || 'unknown error') + (e.filename ? '\n' + e.filename + ':' + e.lineno : '')));

  /* ------------------------------------------------------------------ */
  /*  TERRAIN                                                            */
  /* ------------------------------------------------------------------ */
  const WORLD_HALF = 110;
  const WORLD_W = WORLD_HALF * 2;
  const HGRID = 257;
  const HG = (HGRID - 1) / WORLD_W;
  const heights = new Float32Array(HGRID * HGRID);

  const PONDS = [
    { x: -20, z: 25, r: 9.2, level: 0 },
    { x: 42, z: 27, r: 5.6, level: 0 }
  ];

  const GLADES = [
    { id: 'moon', name: 'Moonpetal Hollow', sub: 'cold light gathers in the low flowers', x: -56, z: -58, r: 7.4, color: '#c8ecff', accent: '#7fb8ff', found: false },
    { id: 'ember', name: 'The Ember Glade', sub: 'a warm hush among copper leaves', x: 62, z: -18, r: 7.0, color: '#ffb066', accent: '#ff6b36', found: false },
    { id: 'willow', name: 'Willowmere', sub: 'the water remembers every sky', x: -20, z: 25, r: 9.5, color: '#9df2d8', accent: '#48c8a5', found: false },
    { id: 'arch', name: 'The Hushed Arch', sub: 'white bells keep their voices for the dark', x: 12, z: 72, r: 6.6, color: '#f4e6ff', accent: '#d6b1ff', found: false },
    { id: 'star', name: 'Starfall Rise', sub: 'the hill leans close to hear you', x: 58, z: 58, r: 7.2, color: '#b9d8ff', accent: '#77a8ff', found: false }
  ];
  const gladeById = (id) => GLADES.find(g => g.id === id);

  const PATHS = [
    { width: 1.7, pts: [[-62, -52], [-40, -34], [-16, -22], [2, -6], [22, 0], [38, 14], [34, 34], [18, 46], [-6, 48], [-28, 34], [-40, 16], [-48, -8], [-62, -22], [-62, -52]] },
    { width: 1.45, pts: [[-40, -34], [-46, -44], [-52, -54], [-56, -58]] },
    { width: 1.45, pts: [[38, 14], [52, 4], [62, -18]] },
    { width: 1.4, pts: [[18, 46], [16, 58], [12, 72]] },
    { width: 1.4, pts: [[34, 34], [46, 44], [58, 58]] },
    { width: 1.3, pts: [[-6, 48], [-8, 38], [-12, 32], [-22, 33], [-30, 30], [-28, 22], [-26, 14], [-30, 8], [-40, 12], [-40, 16]] }
  ];
  const pathSegs = [];
  for (const p of PATHS) {
    for (let i = 0; i < p.pts.length - 1; i++) {
      const a = p.pts[i], b = p.pts[i + 1];
      pathSegs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], w: p.width, path: p, i });
    }
  }

  function baseTerrain(x, z) {
    let h = 0.95 * Math.sin(x * 0.043 + 0.6) * Math.cos(z * 0.05 - 0.3)
      + 0.46 * Math.sin(x * 0.117 - 1.1) * Math.sin(z * 0.104 + 0.4)
      + 0.20 * Math.cos((x + z) * 0.21)
      + 0.09 * Math.sin((x - z) * 0.46)
      + 0.5 * Math.sin(x * 0.19 + z * 0.07) * Math.cos(z * 0.16 - x * 0.05)
      + 0.28 * Math.sin(x * 0.31 + 0.7) * Math.cos(z * 0.27 - 0.4);
    h += 2.9 * Math.exp(-((x - 58) * (x - 58) + (z - 58) * (z - 58)) / 700);
    h += 1.15 * Math.exp(-((x + 56) * (x + 56) + (z + 58) * (z + 58)) / 420);
    const rr = Math.hypot(x, z);
    if (rr > 87) h += (rr - 87) * 0.055;
    return h;
  }

  function buildHeights() {
    for (let iz = 0; iz < HGRID; iz++) {
      const z = -WORLD_HALF + iz / HG;
      for (let ix = 0; ix < HGRID; ix++) {
        const x = -WORLD_HALF + ix / HG;
        heights[iz * HGRID + ix] = baseTerrain(x, z);
      }
    }
    // gently bed the clearings
    for (const g of GLADES) {
      if (g.id === 'star') continue;
      const ci = Math.round((g.z + WORLD_HALF) * HG), cj = Math.round((g.x + WORLD_HALF) * HG);
      const ch = heights[ci * HGRID + cj];
      const rad = g.r * 1.35;
      for (let iz = Math.max(0, stockIndex(g.z - rad)); iz <= Math.min(HGRID - 1, stockIndex(g.z + rad)); iz++) {
        for (let ix = Math.max(0, stockIndex(g.x - rad)); ix <= Math.min(HGRID - 1, stockIndex(g.x + rad)); ix++) {
          const x = -WORLD_HALF + ix / HG, z = -WORLD_HALF + iz / HG;
          const d = Math.hypot(x - g.x, z - g.z);
          const w = smoothstep(rad, g.r * 0.25, d) * 0.75;
          const i = iz * HGRID + ix;
          heights[i] = lerp(heights[i], ch + 0.08, w);
        }
      }
    }
    // ponds: bank, carve, waterline
    for (const p of PONDS) {
      const ci = Math.round((p.z + WORLD_HALF) * HG), cj = Math.round((p.x + WORLD_HALF) * HG);
      p.level = heights[ci * HGRID + cj] - 0.38;
      const rad = p.r * 1.28;
      for (let iz = Math.max(0, stockIndex(p.z - rad)); iz <= Math.min(HGRID - 1, stockIndex(p.z + rad)); iz++) {
        for (let ix = Math.max(0, stockIndex(p.x - rad)); ix <= Math.min(HGRID - 1, stockIndex(p.x + rad)); ix++) {
          const x = -WORLD_HALF + ix / HG, z = -WORLD_HALF + iz / HG;
          const d = Math.hypot(x - p.x, z - p.z) / p.r;
          const i = iz * HGRID + ix;
          if (d < 1.25) {
            const carve = 1.55 * Math.pow(1 - smoothstep(0.18, 1.02, d), 1.25);
            const rim = 0.16 * Math.exp(-Math.pow((d - 1.02) * 4.2, 2));
            heights[i] += rim - carve;
          }
        }
      }
    }
  }
  function stockIndex(v) { return Math.round((v + WORLD_HALF) * HG); }

  function sampleHeight(x, z) {
    let fx = (x + WORLD_HALF) * HG, fz = (z + WORLD_HALF) * HG;
    if (fx < 0) fx = 0; else if (fx > HGRID - 1.001) fx = HGRID - 1.001;
    if (fz < 0) fz = 0; else if (fz > HGRID - 1.001) fz = HGRID - 1.001;
    const ix = fx | 0, iz = fz | 0;
    const tx = fx - ix, tz = fz - iz;
    const i = iz * HGRID + ix;
    const a = heights[i], b = heights[i + 1], c = heights[i + HGRID], d = heights[i + HGRID + 1];
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }
  function terrainNormal(x, z, out) {
    const e = 0.6;
    const hl = sampleHeight(x - e, z), hr = sampleHeight(x + e, z);
    const hd = sampleHeight(x, z - e), hu = sampleHeight(x, z + e);
    const nx = hl - hr, ny = 2 * e, nz = hd - hu;
    const l = Math.hypot(nx, ny, nz);
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    return out;
  }

  function segDist2(x, z, s) {
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const px = x - s.ax, pz = z - s.az;
    const dd = dx * dx + dz * dz;
    let t = dd > 0 ? (px * dx + pz * dz) / dd : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const qx = pz - dz * t, qz = px - dx * t;
    return qx * qx + qz * qz;
  }
  function pathInfo(x, z) {
    let best = 1e18, bw = 2;
    for (let i = 0; i < pathSegs.length; i++) {
      const s = pathSegs[i];
      const d = segDist2(x, z, s);
      if (d < best) { best = d; bw = s.w; }
    }
    return { d: Math.sqrt(best), w: bw };
  }
  function inPond(x, z) {
    for (const p of PONDS) {
      if (Math.hypot(x - p.x, z - p.z) < p.r * 1.18 && sampleHeight(x, z) < p.level - 0.015) return p;
    }
    return null;
  }
  function nearestPond(x, z) {
    let best = null, bd = 1e9;
    for (const p of PONDS) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd) { bd = d; best = p; }
    }
    return { pond: best, d: bd };
  }
  function nearGlade(x, z, margin = 0) {
    for (const g of GLADES) {
      if (Math.hypot(x - g.x, z - g.z) < g.r + margin) return g;
    }
    return null;
  }

  // fallen-leaf / blossom-drift density around each tree, baked to a 1 m grid
  const LUT_N = 221;
  const litterMap = new Float32Array(LUT_N * LUT_N);
  const blossomMap = new Float32Array(LUT_N * LUT_N);
  const LITTER_FACTOR = { oak: 0.5, birch: 0.72, elder: 0.55, willow: 0.62, blossom: 0.42, border: 0.3 };
  function buildLitterMap() {
    for (const t of world.trees) {
      const R = 2.2 + t.spread * 1.7;
      const f = LITTER_FACTOR[t.type] || 0.5;
      for (let iz = Math.max(0, stockIndex(t.z - R)); iz <= Math.min(LUT_N - 1, stockIndex(t.z + R)); iz++) {
        for (let ix = Math.max(0, stockIndex(t.x - R)); ix <= Math.min(LUT_N - 1, stockIndex(t.x + R)); ix++) {
          const x = -WORLD_HALF + ix, z = -WORLD_HALF + iz;
          const d = Math.hypot(x - t.x, z - t.z);
          if (d > R) continue;
          const w = (1 - smoothstep(R * 0.25, R, d)) * f;
          const i = iz * LUT_N + ix;
          if (w > litterMap[i]) litterMap[i] = w;
          if (t.type === 'blossom' && w > blossomMap[i]) blossomMap[i] = w;
        }
      }
    }
  }
  function litterAt(x, z) {
    const ix = Math.round(x + WORLD_HALF), iz = Math.round(z + WORLD_HALF);
    if (ix < 0 || iz < 0 || ix >= LUT_N || iz >= LUT_N) return 0;
    return litterMap[iz * LUT_N + ix];
  }
  function blossomAt(x, z) {
    const ix = Math.round(x + WORLD_HALF), iz = Math.round(z + WORLD_HALF);
    if (ix < 0 || iz < 0 || ix >= LUT_N || iz >= LUT_N) return 0;
    return blossomMap[iz * LUT_N + ix];
  }

  /* ------------------------------------------------------------------ */
  /*  FLOWER SPECIES                                                     */
  /* ------------------------------------------------------------------ */
  const SPECIES = [
    {
      id: 'daisy', name: 'sun daisy', form: 'disc', height: [0.62, 1.15], head: 0.105, petals: 10, len: 0.155, width: 0.055, leaves: 2,
      sets: [['#fff5d4', '#ffe39a'], ['#ffe4ef', '#ffb9d6'], ['#e9f7ff', '#c7e9ff'], ['#fff8e6', '#ffd36f']],
      cores: ['#ffb321', '#ff9426'], stem: '#3f7c39', glow: 0
    },
    {
      id: 'poppy', name: 'ember poppy', form: 'cup', height: [0.72, 1.32], head: 0.14, petals: 5, len: 0.19, width: 0.105, leaves: 2,
      sets: [['#ff7a45', '#ffb56b'], ['#ff5546', '#ff9a5c'], ['#ff9c3f', '#ffd08a'], ['#ff6c8e', '#ffc0c9']],
      cores: ['#2b1b16', '#5a2a17'], stem: '#477c37', glow: 0
    },
    {
      id: 'cosmos', name: 'cosmos', form: 'disc', height: [0.85, 1.5], head: 0.095, petals: 8, len: 0.13, width: 0.045, leaves: 2,
      sets: [['#ff9ccd', '#ffd3e6'], ['#d8a7ff', '#eedcff'], ['#ffb3c8', '#ffe1ea'], ['#c58cff', '#e8c7ff']],
      cores: ['#ffd247', '#ffae2e'], stem: '#4e8a3d', glow: 0
    },
    {
      id: 'tulip', name: 'tulip', form: 'cup', height: [0.55, 1.0], head: 0.11, petals: 5, len: 0.155, width: 0.075, leaves: 2,
      sets: [['#ff5d68', '#ffb2b0'], ['#ffc844', '#ffe8a0'], ['#d08bff', '#edd4ff'], ['#fff2e0', '#ffe3d0']],
      cores: ['#ffcb4d', '#ffdf8a'], stem: '#3d7d39', glow: 0
    },
    {
      id: 'bluebell', name: 'bluebell', form: 'bell', height: [0.58, 1.0], head: 0.06, petals: 5, len: 0.09, width: 0.055, leaves: 2,
      sets: [['#7fa8ff', '#b8cfff'], ['#9184ff', '#c8bcff'], ['#6fd9e8', '#c0f6ff']],
      cores: ['#e8f4ff', '#bfe0ff'], stem: '#3e7a49', glow: 0
    },
    {
      id: 'lupine', name: 'lupine', form: 'spike', height: [0.95, 1.65], head: 0.08, petals: 14, len: 0.075, width: 0.05, leaves: 3,
      sets: [['#7b6bff', '#b8acff'], ['#ff86c0', '#ffc5e0'], ['#68a8ff', '#b0d4ff'], ['#ffe0a0', '#fff2cc']],
      cores: ['#f2ecff', '#d8e8ff'], stem: '#4a8040', glow: 0
    },
    {
      id: 'foxglove', name: 'foxglove', form: 'spike', height: [1.25, 2.05], head: 0.09, petals: 11, len: 0.085, width: 0.06, leaves: 3,
      sets: [['#f4a0ff', '#e6c5ff'], ['#ffb8d3', '#ffe0eb'], ['#fff0f5', '#fffafc'], ['#c49bff', '#e5d4ff']],
      cores: ['#fff6ee', '#ffd9ee'], stem: '#457a40', glow: 0
    },
    {
      id: 'sunflower', name: 'sunflower', form: 'disc', height: [1.7, 2.75], head: 0.27, petals: 15, len: 0.33, width: 0.115, leaves: 3,
      sets: [['#ffcf3f', '#ffe98c'], ['#ffb02c', '#ffd56a'], ['#ffdb6a', '#fff2b0']],
      cores: ['#6b3a16', '#9c561f'], stem: '#3f7a32', glow: 0.06
    },
    {
      id: 'moonflower', name: 'moonflower', form: 'disc', height: [0.85, 1.5], head: 0.13, petals: 9, len: 0.17, width: 0.06, leaves: 2,
      sets: [['#e4fbff', '#b2e8ff'], ['#f2f0ff', '#cbc4ff'], ['#d8fff4', '#a3f0dd']],
      cores: ['#e8ffff', '#a8e8ff'], stem: '#35684c', glow: 0.55
    },
    {
      id: 'emberlily', name: 'ember lily', form: 'cup', height: [0.92, 1.6], head: 0.15, petals: 6, len: 0.225, width: 0.115, leaves: 2,
      sets: [['#ff6c2e', '#ffc169'], ['#ff8a3d', '#ffe0a0'], ['#ff4d4d', '#ffa45c']],
      cores: ['#ffd88a', '#ff9b3d'], stem: '#557b36', glow: 0.42
    },
    {
      id: 'allium', name: 'allium', form: 'orb', height: [0.95, 1.65], head: 0.16, petals: 22, len: 0.11, width: 0.04, leaves: 2,
      sets: [['#c49bff', '#e8d5ff'], ['#ff9ed8', '#ffd5ee'], ['#a8b4ff', '#d3daff']],
      cores: ['#fff0ff', '#e0c6ff'], stem: '#4c8143', glow: 0.04
    },
    {
      id: 'starflower', name: 'starflower', form: 'star', height: [0.28, 0.58], head: 0.05, petals: 6, len: 0.07, width: 0.025, leaves: 1,
      sets: [['#a9c6ff', '#e0ecff'], ['#d5c2ff', '#f0e8ff'], ['#9ff3e8', '#ddfff9']],
      cores: ['#ffffff', '#d8f6ff'], stem: '#4a8552', glow: 0.12
    },
    {
      id: 'delphinium', name: 'delphinium', form: 'spike', height: [1.35, 2.15], head: 0.085, petals: 13, len: 0.08, width: 0.052, leaves: 3,
      sets: [['#5f8fff', '#a4c7ff'], ['#7ba4ff', '#c4d9ff'], ['#9678ff', '#ccbaff']],
      cores: ['#eef6ff', '#bfe0ff'], stem: '#487c41', glow: 0
    },
    {
      id: 'rose', name: 'garden rose', form: 'rose', height: [0.55, 1.0], head: 0.12, petals: 7, len: 0.115, width: 0.09, leaves: 2,
      sets: [['#ff5b8f', '#ffc1d4'], ['#ff8e6a', '#ffd6b0'], ['#ffd9e5', '#fff4f8'], ['#c655a8', '#f3b6e2']],
      cores: ['#ffd2e0', '#ffb0c8'], stem: '#3e6f38', glow: 0
    },
    {
      id: 'iris', name: 'iris', form: 'cup', height: [0.8, 1.4], head: 0.12, petals: 6, len: 0.16, width: 0.08, leaves: 2,
      sets: [['#8a7dff', '#c9baff'], ['#6d8dff', '#b6c8ff'], ['#e0a6ff', '#f0d0ff']],
      cores: ['#ffe58a', '#ffd05a'], stem: '#3f7a44', glow: 0
    },
    {
      id: 'lavender', name: 'lavender', form: 'spike', height: [0.55, 0.95], head: 0.07, petals: 12, len: 0.06, width: 0.04, leaves: 2,
      sets: [['#b58cff', '#e0caff'], ['#9d7bff', '#cdb6ff']],
      cores: ['#f0e6ff', '#d8c4ff'], stem: '#4d8050', glow: 0
    },
    {
      id: 'marigold', name: 'marigold', form: 'disc', height: [0.4, 0.7], head: 0.09, petals: 9, len: 0.12, width: 0.05, leaves: 2,
      sets: [['#ffb02e', '#ffd873'], ['#ff8c26', '#ffc04f'], ['#ffd23f', '#ffe89a']],
      cores: ['#a04e12', '#d07a24'], stem: '#47803a', glow: 0
    },
    {
      id: 'dandelion', name: 'dandelion puff', form: 'orb', height: [0.3, 0.58], head: 0.07, petals: 18, len: 0.05, width: 0.03, leaves: 1,
      sets: [['#f2f6ff', '#ffffff'], ['#e8f2ff', '#f8fcff']],
      cores: ['#fff8e0', '#e8e0c0'], stem: '#5a8a4a', glow: 0.22
    },
    {
      id: 'hibiscus', name: 'hibiscus', form: 'disc', height: [0.9, 1.6], head: 0.2, petals: 6, len: 0.28, width: 0.12, leaves: 2,
      sets: [['#ff5f8a', '#ffc0d4'], ['#ff8a5f', '#ffd0b0'], ['#ff4f6a', '#ffb0c0']],
      cores: ['#ffe066', '#ffb84d'], stem: '#3f7040', glow: 0.05
    },
    {
      id: 'snapdragon', name: 'snapdragon', form: 'spike', height: [0.65, 1.1], head: 0.08, petals: 10, len: 0.07, width: 0.05, leaves: 2,
      sets: [['#ff7fb0', '#ffd0e0'], ['#ffa05f', '#ffe0b0'], ['#ffdf5f', '#fff0b0']],
      cores: ['#fff4e0', '#ffd8b0'], stem: '#4a7d40', glow: 0
    },
    {
      id: 'anemone', name: 'wind anemone', form: 'disc', height: [0.42, 0.82], head: 0.095, petals: 7, len: 0.12, width: 0.05, leaves: 2,
      sets: [['#f6f1ea', '#e9dcd2'], ['#f7d8e4', '#f2b9cd'], ['#d8e4f6', '#b9cdf0']],
      cores: ['#33261e', '#54382a'], stem: '#427a42', glow: 0
    },
    {
      id: 'buttercup', name: 'buttercup', form: 'disc', height: [0.25, 0.5], head: 0.065, petals: 5, len: 0.08, width: 0.04, leaves: 1,
      sets: [['#ffd94a', '#fff0a0'], ['#ffc832', '#ffe27a']],
      cores: ['#c8891d', '#e0a52e'], stem: '#4a8238', glow: 0.03
    },
    {
      id: 'blueflax', name: 'blue flax', form: 'disc', height: [0.4, 0.75], head: 0.07, petals: 5, len: 0.1, width: 0.032, leaves: 1,
      sets: [['#8ab4ff', '#cfe2ff'], ['#7da8f2', '#bcd4ff']],
      cores: ['#ffe9a8', '#ffd97a'], stem: '#557f43', glow: 0
    },
    {
      id: 'columbine', name: 'columbine', form: 'bell', height: [0.55, 0.95], head: 0.075, petals: 5, len: 0.1, width: 0.05, leaves: 2,
      sets: [['#e86a8a', '#ffd08a'], ['#6a7ce0', '#b8c8ff'], ['#9a5ad0', '#e0b8ff']],
      cores: ['#ffe9c8', '#ffd9a8'], stem: '#42704a', glow: 0
    },
    {
      id: 'hollyhock', name: 'hollyhock', form: 'spike', height: [1.6, 2.4], head: 0.1, petals: 12, len: 0.09, width: 0.07, leaves: 3,
      sets: [['#c4485f', '#eda0b0'], ['#a04878', '#dca0c4'], ['#d07048', '#f0b08a'], ['#f4e6d8', '#f8efe4']],
      cores: ['#ffe9b0', '#f4d090'], stem: '#44703a', glow: 0
    },
    {
      id: 'thistle', name: 'globe thistle', form: 'orb', height: [0.8, 1.3], head: 0.11, petals: 26, len: 0.05, width: 0.028, leaves: 2,
      sets: [['#7a9ad8', '#b0c8ec'], ['#8a7ad0', '#c0b4e8']],
      cores: ['#e8f0ff', '#c8d8f4'], stem: '#4e7a50', glow: 0
    },
    {
      id: 'daffodil', name: 'daffodil', form: 'trumpet', height: [0.45, 0.85], head: 0.1, petals: 6, len: 0.11, width: 0.05, leaves: 2,
      sets: [['#fdf3d8', '#f5e3a0'], ['#fbe9b8', '#f2d488']],
      cores: ['#ffc23d', '#ffd76a'], stem: '#3f7a38', glow: 0.04
    },
    {
      id: 'queenanne', name: "queen anne's lace", form: 'umbel', height: [0.6, 1.1], head: 0.13, petals: 9, len: 0.045, width: 0.02, leaves: 2,
      sets: [['#f8f6ee', '#ffffff'], ['#f2efe4', '#faf8f0']],
      cores: ['#e8f4dd', '#f4f8e8'], stem: '#4e8045', glow: 0
    }
  ];
  for (const s of SPECIES) {
    s.setRGB = s.sets.map(([a, b]) => [hexRGB(a), hexRGB(b)]);
    s.coreRGB = s.cores.map(hexRGB);
    s.stemRGB = hexRGB(s.stem);
  }

  /* ------------------------------------------------------------------ */
  /*  STATE                                                              */
  /* ------------------------------------------------------------------ */
  const world = {
    flowers: [], grass: [], reeds: [], trees: [], bushes: [], rocks: [], lanterns: [],
    arches: [], stones: [], butterflies: [], fireflies: [], pollen: [], petals: [],
    props: [], bees: [], birds: [], koi: [],
    dressing: [], skitter: [], rises: [], striders: [], midges: [], mist: [],
    planted: 0, seed: 20260407
  };
  const player = {
    x: 2, z: -6, y: 0, yaw: -1.862, pitch: 0.045,
    vx: 0, vz: 0, bob: 0, step: 0, eye: 1.62, ground: 0, inWater: false, wade: 0,
    speed: 3.5, run: 1.0, fovKick: 0
  };
  const NAV = typeof navigator !== 'undefined' ? navigator : null;
  const TOUCH_DEVICE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    || !!(NAV && NAV.maxTouchPoints > 0);
  const DEVICE_MEM = NAV && NAV.deviceMemory ? NAV.deviceMemory : 4;
  const DEVICE_CORES = NAV && NAV.hardwareConcurrency ? NAV.hardwareConcurrency : 4;
  const LOW_END = TOUCH_DEVICE && (DEVICE_MEM <= 2 || DEVICE_CORES <= 4);
  const state = {
    started: false, paused: false, locked: false, time: 7.35, dayLength: 540, day: 1,
    foundCount: 0, bloomCount: 0, toastTimer: 0, hintTimer: 0, lastFrame: performance.now(),
    fps: 60, qualityAuto: true, tier: LOW_END ? 0 : TOUCH_DEVICE ? 1 : 2,
    reduced: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    mute: false, touch: TOUCH_DEVICE, needsRender: true,
    timeWarp: 0, nearPlantable: false, windPhase: 0, gust: 0, frame: 0
  };

  // Three detail tiers per device class. `cell` is the target CSS pixels per
  // character; the pixel-ratio cap and maxCells keep the CPU rasteriser and
  // the two WebGL passes inside a phone's frame budget.
  const PROFILES = {
    mobile: [
      { id: 'low', dpr: 1.15, cell: 6.0, minCols: 56, maxCols: 120, maxRows: 96, maxCells: 7000,
        terrainStep: 0.04, flowerFar: 44, flowerStep: 2, grassFar: 34, grassStep: 2, grassBlades: 3,
        treeFar: 96, leafCap: 1, bushFar: 54, rockFar: 60, propFar: 34, lampFar: 66, waterFar: 48,
        archFar: 50, dressFar: 44, bugFar: 32, fireflyFar: 38, airStride: 2, starStride: 2,
        mist: false, glow: false },
      { id: 'medium', dpr: 1.5, cell: 5.1, minCols: 64, maxCols: 180, maxRows: 116, maxCells: 11800,
        terrainStep: 0.032, flowerFar: 52, flowerStep: 1, grassFar: 38, grassStep: 1, grassBlades: 3,
        treeFar: 114, leafCap: 2, bushFar: 62, rockFar: 68, propFar: 38, lampFar: 78, waterFar: 58,
        archFar: 58, dressFar: 52, bugFar: 36, fireflyFar: 46, airStride: 1, starStride: 1,
        mist: true, glow: true },
      { id: 'high', dpr: 2, cell: 4.6, minCols: 76, maxCols: 240, maxRows: 140, maxCells: 16500,
        terrainStep: 0.026, flowerFar: 60, flowerStep: 1, grassFar: 44, grassStep: 1, grassBlades: 4,
        treeFar: 130, leafCap: 3, bushFar: 72, rockFar: 80, propFar: 46, lampFar: 88, waterFar: 68,
        archFar: 62, dressFar: 58, bugFar: 44, fireflyFar: 52, airStride: 1, starStride: 1,
        mist: true, glow: true }
    ],
    desktop: [
      { id: 'low', dpr: 1.25, cell: 9.0, minCols: 112, maxCols: 196, maxRows: 124, maxCells: 18000,
        terrainStep: 0.038, flowerFar: 54, flowerStep: 2, grassFar: 38, grassStep: 2, grassBlades: 4,
        treeFar: 104, leafCap: 2, bushFar: 58, rockFar: 64, propFar: 40, lampFar: 72, waterFar: 52,
        archFar: 52, dressFar: 50, bugFar: 34, fireflyFar: 42, airStride: 2, starStride: 2,
        mist: true, glow: false },
      { id: 'medium', dpr: 1.6, cell: 8.3, minCols: 124, maxCols: 248, maxRows: 150, maxCells: 26000,
        terrainStep: 0.03, flowerFar: 58, flowerStep: 1, grassFar: 40, grassStep: 1, grassBlades: 3,
        treeFar: 122, leafCap: 2, bushFar: 68, rockFar: 74, propFar: 42, lampFar: 84, waterFar: 62,
        archFar: 60, dressFar: 56, bugFar: 40, fireflyFar: 50, airStride: 1, starStride: 1,
        mist: true, glow: true },
      { id: 'high', dpr: 2, cell: 7.4, minCols: 138, maxCols: 288, maxRows: 168, maxCells: 38000,
        terrainStep: 0.026, flowerFar: 62, flowerStep: 1, grassFar: 44, grassStep: 1, grassBlades: 4,
        treeFar: 132, leafCap: 3, bushFar: 76, rockFar: 84, propFar: 48, lampFar: 92, waterFar: 72,
        archFar: 66, dressFar: 62, bugFar: 46, fireflyFar: 56, airStride: 1, starStride: 1,
        mist: true, glow: true }
    ]
  };
  // restore a manual choice from a previous visit
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('wildweave.quality') : null;
    const tier = { low: 0, medium: 1, high: 2 }[saved];
    if (saved === 'auto') state.qualityAuto = true;
    else if (tier !== undefined) { state.qualityAuto = false; state.tier = tier; }
  } catch (e) { /* private mode */ }
  function activeProfile() { return (state.touch ? PROFILES.mobile : PROFILES.desktop)[state.tier]; }
  let Q = activeProfile();
  function saveQualityPref() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem('wildweave.quality', state.qualityAuto ? 'auto' : Q.id);
    } catch (e) { /* ignore */ }
  }
  const keys = Object.create(null);
  let W, H, COLS, ROWS, cellW, cellH;
  let timeNow = 0;

  function windAt() {
    const t = timeNow;
    // gusts: long lulls, then rushes that sweep the whole garden
    const gust = Math.pow(Math.max(0, Math.sin(t * 0.21 + 1.2)), 6) * 0.5
      + Math.pow(Math.max(0, Math.sin(t * 0.113 + 4)), 9) * 0.65;
    return {
      x: Math.cos(0.33 + Math.sin(t * 0.07) * 0.8),
      z: Math.sin(0.33 + Math.sin(t * 0.07) * 0.8),
      strength: 0.55 + 0.45 * Math.sin(t * 0.19) * Math.sin(t * 0.073 + 1.1) + state.gust + gust,
      gust
    };
  }

  function daylightInfo() {
    const th = (state.time / 24 - 0.25) * TAU;
    const sunY = Math.sin(th);
    const sun = [Math.cos(th) * 0.94, Math.sin(th), 0.34];
    const l = Math.hypot(sun[0], sun[1], sun[2]); sun[0] /= l; sun[1] /= l; sun[2] /= l;
    const day = smoothstep(-0.16, 0.20, sunY);
    const dusk = smoothstep(0.35, 0.0, Math.abs(sunY)) * (0.4 + 0.6 * smoothstep(-0.25, 0.12, sunY));
    const warm = smoothstep(0.55, 0.02, sunY);
    const lightCol = mix3([1.0, 0.52, 0.26], [1.0, 0.97, 0.86], smoothstep(0.0, 0.55, sunY));
    const moon = [-sun[0], -sun[1], -sun[2]];
    const night = 1 - day;
    // the night is lit, not switched off: a cool moon-wash keeps shapes readable
    const ambient = [
      0.10 + day * 0.52 + dusk * 0.28 + night * 0.10 * (1 - dusk * 0.5),
      0.12 + day * 0.60 + dusk * 0.19 + night * 0.13 * (1 - dusk * 0.5),
      0.16 + day * 0.54 + dusk * 0.14 + night * 0.23 * (1 - dusk * 0.5)
    ];
    const light = [lightCol[0] * day * 1.3, lightCol[1] * day * 1.3, lightCol[2] * day * 1.15];
    light[0] += moon[1] * night * 0.50 + 0.02;
    light[1] += moon[1] * night * 0.60 + 0.025;
    light[2] += moon[1] * night * 0.95 + 0.04;
    const phase = state.time < 5 ? 'night' : state.time < 8 ? 'dawn' : state.time < 12 ? 'morning' : state.time < 17 ? 'afternoon' : state.time < 20 ? 'dusk' : 'night';
    return { th, sunY, sun, moon, day, night, dusk, warm, lightCol, ambient, light, phase, stars: 1 - smoothstep(-0.12, 0.16, sunY) };
  }

  /* ------------------------------------------------------------------ */
  /*  WORLD BUILDING                                                     */
  /* ------------------------------------------------------------------ */
  const TREE_TYPES = {
    oak: { leaf: ['#1d4a2c', '#2a6237', '#3a8646', '#58ad58', '#92d87c'], trunk: '#5a4632', trunkHi: '#8a6e4e', crown: 0.68, spread: 1, droop: 0 },
    birch: { leaf: ['#2f4f26', '#4f7c31', '#7ba641', '#b3d36a', '#e6f5a2'], trunk: '#d2cbb2', trunkHi: '#f4efdd', crown: 0.73, spread: 0.72, droop: 0 },
    willow: { leaf: ['#185247', '#25735b', '#379a75', '#60c592', '#abeabd'], trunk: '#5b4632', trunkHi: '#8f7453', crown: 0.63, spread: 1.16, droop: 0.55 },
    blossom: { leaf: ['#5a2947', '#9b446f', '#d96a9d', '#ff9dc6', '#ffd9e8'], trunk: '#4a2f33', trunkHi: '#80515a', crown: 0.61, spread: 1.08, droop: 0.12 },
    elder: { leaf: ['#4a2c12', '#7a4a1c', '#b06b28', '#e29a45', '#ffd08a'], trunk: '#5c3c24', trunkHi: '#94683c', crown: 0.64, spread: 1.0, droop: 0.05 },
    border: { leaf: ['#10301c', '#17492c', '#1f6238', '#2a7c44', '#389a52'], trunk: '#241d15', trunkHi: '#3d3122', crown: 0.64, spread: 0.95, droop: 0.18 }
  };
  for (const k in TREE_TYPES) {
    const T = TREE_TYPES[k];
    T.leafRGB = T.leaf.map(hexRGB);
    T.trunkRGB = hexRGB(T.trunk);
    T.trunkHiRGB = hexRGB(T.trunkHi);
  }

  const rng = mulberry32(world.seed);

  function groundValid(x, z, margin) {
    if (Math.hypot(x, z) > 90) return false;
    const pi = pathInfo(x, z);
    if (pi.d < pi.w * 0.9 + margin) return false;
    if (inPond(x, z)) return false;
    const np = nearestPond(x, z);
    if (np.d < np.pond.r * 1.08 && sampleHeight(x, z) < np.pond.level + 0.04) return false;
    return true;
  }
  function nearTrunk(x, z, pad) {
    for (const t of world.trees) {
      if (Math.hypot(x - t.x, z - t.z) < t.trunkR + pad) return true;
    }
    return false;
  }

  function addFlower(x, z, sp, scale, variant, grow) {
    const y = sampleHeight(x, z);
    const v = variant !== undefined ? variant : (rng() * 999) | 0;
    world.flowers.push({
      x, z, y, sp, scale: scale || (0.82 + rng() * 0.34), variant: v % sp.setRGB.length,
      variant2: (v * 7 + 3) % sp.coreRGB.length,
      phase: rng() * TAU, yaw: rng() * TAU, leanX: (rng() - 0.5) * 0.22, leanZ: (rng() - 0.5) * 0.22,
      tilt: (rng() - 0.5) * 0.24, glow: sp.glow, grow: grow === undefined ? 1 : grow, sway: 0.75 + rng() * 0.6
    });
  }

  function gladeSpecies(g, rng, tall) {
    const r = rng();
    if (g && g.id === 'moon') return r < 0.48 ? SPECIES[8] : r < 0.78 ? SPECIES[10] : SPECIES[4];
    if (g && g.id === 'ember') return r < 0.36 ? SPECIES[9] : r < 0.62 ? SPECIES[1] : r < 0.82 ? SPECIES[7] : SPECIES[2];
    if (g && g.id === 'arch') return r < 0.4 ? SPECIES[4] : r < 0.68 ? SPECIES[13] : r < 0.88 ? SPECIES[10] : SPECIES[2];
    if (g && g.id === 'star') return r < 0.46 ? SPECIES[11] : r < 0.72 ? SPECIES[12] : r < 0.9 ? SPECIES[10] : SPECIES[2];
    if (g && g.id === 'willow') return r < 0.35 ? SPECIES[12] : r < 0.62 ? SPECIES[4] : r < 0.82 ? SPECIES[0] : SPECIES[3];
    if (tall && r < 0.34) return pick(rng, [SPECIES[7], SPECIES[6], SPECIES[12], SPECIES[5], SPECIES[24]]);
    return pick(rng, [SPECIES[0], SPECIES[0], SPECIES[1], SPECIES[2], SPECIES[3], SPECIES[4], SPECIES[5], SPECIES[6], SPECIES[7], SPECIES[13], SPECIES[10], SPECIES[12],
      SPECIES[14], SPECIES[15], SPECIES[16], SPECIES[17], SPECIES[18], SPECIES[19],
      SPECIES[20], SPECIES[21], SPECIES[21], SPECIES[22], SPECIES[23], SPECIES[25], SPECIES[26], SPECIES[27]]);
  }

  function plantFlowerBed(x, z, radius, count, glade, tallChance) {
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * radius;
      const fx = x + Math.cos(a) * r, fz = z + Math.sin(a) * r;
      if (!groundValid(fx, fz, 0.25) || nearTrunk(fx, fz, 0.3)) continue;
      const sp = gladeSpecies(glade, rng, rng() < tallChance);
      let sc = 0.82 + rng() * 0.42;
      if (rng() < 0.12) sc *= 1.35;
      addFlower(fx, fz, sp, sc);
    }
  }

  function buildFlowers() {
    // dense beds that hug the path
    for (const path of PATHS) {
      for (let si = 0; si < path.pts.length - 1; si++) {
        const a = path.pts[si], b = path.pts[si + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const steps = Math.max(1, Math.floor(len / 1.35));
        for (let k = 0; k < steps; k++) {
          const t = (k + 0.5) / steps;
          const px = a[0] + dx * t, pz = a[1] + dz * t;
          const nx = -dz / len, nz = dx / len;
          for (const side of [-1, 1]) {
            if (rng() < 0.08) continue;
            const off = path.width + 0.75 + rng() * 3.8;
            const fx = px + nx * off * side, fz = pz + nz * off * side;
            if (!groundValid(fx, fz, 0.15) || nearTrunk(fx, fz, 0.2)) continue;
            const g = nearGlade(fx, fz, 3);
            const sp = gladeSpecies(g, rng, rng() < 0.3);
            addFlower(fx, fz, sp, 0.85 + rng() * 0.45);
            if (rng() < 0.8) {
              const fx2 = fx + nx * side * (0.4 + rng() * 1.4) + (rng() - 0.5) * 1.4;
              const fz2 = fz + nz * side * (0.4 + rng() * 1.4) + (rng() - 0.5) * 1.4;
              if (groundValid(fx2, fz2, 0.1)) addFlower(fx2, fz2, gladeSpecies(g, rng, true), 0.85 + rng() * 0.5);
            }
            if (rng() < 0.45) {
              const fx3 = fx - nx * side * (0.3 + rng() * 1.2) + (rng() - 0.5) * 1.8;
              const fz3 = fz - nz * side * (0.3 + rng() * 1.2) + (rng() - 0.5) * 1.8;
              if (groundValid(fx3, fz3, 0.1)) addFlower(fx3, fz3, gladeSpecies(g, rng, rng() < 0.4), 0.8 + rng() * 0.5);
            }
          }
        }
      }
    }
    // free-standing meadow drifts
    for (let c = 0; c < 165; c++) {
      let tries = 0, cx = 0, cz = 0;
      do {
        cx = (rng() * 2 - 1) * 82; cz = (rng() * 2 - 1) * 82; tries++;
      } while ((!groundValid(cx, cz, 0.5) || nearTrunk(cx, cz, 1.2) || Math.hypot(cx - player.x, cz - player.z) < 4) && tries < 40);
      if (tries >= 40) continue;
      const g = nearGlade(cx, cz, 10);
      plantFlowerBed(cx, cz, 1.4 + rng() * 2.6, 6 + (rng() * 10 | 0), g, 0.18);
    }
    // glade gardens
    for (const g of GLADES) {
      const ringCount = g.id === 'willow' ? 38 : 34;
      for (let i = 0; i < ringCount; i++) {
        const a = (i / ringCount) * TAU + rng() * 0.3;
        const rr = g.r * (0.38 + rng() * 0.52);
        const fx = g.x + Math.cos(a) * rr, fz = g.z + Math.sin(a) * rr;
        if (inPond(fx, fz)) continue;
        if (!groundValid(fx, fz, 0.05)) continue;
        const sp = gladeSpecies(g, rng, rng() < 0.3);
        addFlower(fx, fz, sp, 0.9 + rng() * 0.45);
      }
      // a few oversized signature blooms
      const sig = g.id === 'moon' ? SPECIES[8] : g.id === 'ember' ? SPECIES[7] : g.id === 'arch' ? SPECIES[4] : g.id === 'star' ? SPECIES[11] : SPECIES[12];
      for (let i = 0; i < 8; i++) {
        const a = rng() * TAU, rr = 1.2 + rng() * (g.r * 0.62);
        const fx = g.x + Math.cos(a) * rr, fz = g.z + Math.sin(a) * rr;
        if (groundValid(fx, fz, 0) && !inPond(fx, fz)) addFlower(fx, fz, sig, 1.35 + rng() * 0.4);
      }
    }
    // start clearing: keep a little breathing room but a ring of welcome
    for (let i = 0; i < 115; i++) {
      const a = rng() * TAU, rr = 2.6 + Math.sqrt(rng()) * 7.5;
      const fx = player.x + Math.cos(a) * rr, fz = player.z + Math.sin(a) * rr;
      if (groundValid(fx, fz, 0.2)) addFlower(fx, fz, gladeSpecies(null, rng, rng() < 0.35), 0.85 + rng() * 0.45);
    }
    // framing blooms along the opening path
    const fx0 = 0.958, fz0 = 0.287, nx0 = -0.287, nz0 = 0.958;
    for (let i = 0; i < 26; i++) {
      const ahead = 3 + rng() * 10;
      const side = (i % 2 ? 1 : -1) * (1.5 + rng() * 2.4);
      const fx = player.x + fx0 * ahead + nx0 * side;
      const fz = player.z + fz0 * ahead + nz0 * side;
      if (!groundValid(fx, fz, 0.1)) continue;
      const sp = pick(rng, [SPECIES[6], SPECIES[12], SPECIES[5], SPECIES[7], SPECIES[9]]);
      addFlower(fx, fz, sp, 1.0 + rng() * 0.4);
    }
  }

  function makeTuft(x, z, opts) {
    const y = sampleHeight(x, z);
    const fresh = opts && opts.reed;
    const blades = [];
    const n = fresh ? 7 + (rng() * 5 | 0) : 5 + (rng() * 4 | 0);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU;
      blades.push({
        dx: Math.cos(a) * (fresh ? 0.06 : 0.14) * rng(), dz: Math.sin(a) * (fresh ? 0.06 : 0.14) * rng(),
        h: (fresh ? 1.1 + rng() * 1.1 : 0.3 + rng() * 0.62) * (opts && opts.hMul ? opts.hMul : 1),
        lean: (rng() - 0.5) * 0.42, phase: rng() * TAU,
        shade: rng(), tip: rng() < 0.12
      });
    }
    world.grass.push({ x, z, y, blades, phase: rng() * TAU, reed: !!fresh, hMul: (opts && opts.hMul) || 1 });
  }

  function buildGrass() {
    const accepted = [];
    let tries = 0;
    while (accepted.length < 8800 && tries < 38000) {
      tries++;
      const x = (rng() * 2 - 1) * 88, z = (rng() * 2 - 1) * 88;
      const pi = pathInfo(x, z);
      if (pi.d < pi.w * 0.78) continue;
      if (inPond(x, z)) continue;
      if (Math.hypot(x, z) > 92) continue;
      accepted.push([x, z]);
    }
    for (const [x, z] of accepted) makeTuft(x, z, { hMul: 0.85 + rng() * 0.5 });
    // ornamental fringe along the paths
    for (const path of PATHS) {
      for (let si = 0; si < path.pts.length - 1; si++) {
        const a = path.pts[si], b = path.pts[si + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        const nx = -dz / len, nz = dx / len;
        const steps = Math.floor(len / 0.9);
        for (let k = 0; k < steps; k++) {
          if (rng() < 0.16) continue;
          const t = (k + rng()) / steps;
          const side = rng() < 0.5 ? -1 : 1;
          const off = path.width * 0.72 + rng() * 1.25;
          const fx = a[0] + dx * t + nx * off * side, fz = a[1] + dz * t + nz * off * side;
          if (inPond(fx, fz)) continue;
          makeTuft(fx, fz, { hMul: 1.0 + rng() * 0.6 });
        }
      }
    }
    // reeds around the water
    for (const p of PONDS) {
      for (let i = 0; i < 95; i++) {
        const a = rng() * TAU, rr = p.r * (0.98 + rng() * 0.2);
        const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        if (sampleHeight(x, z) < p.level + 0.02) continue;
        makeTuft(x, z, { reed: true, hMul: 0.8 + rng() * 0.55 });
        if (rng() < 0.24) {
          const tx = p.x + Math.cos(a + 0.05) * rr * 1.02, tz = p.z + Math.sin(a + 0.05) * rr * 1.02;
          if (sampleHeight(tx, tz) >= p.level) makeTuft(tx, tz, { reed: true, hMul: 0.7 + rng() * 0.4 });
        }
      }
    }
  }

  function addTree(x, z, type, height, spread, trunkR, border) {
    const T = TREE_TYPES[type];
    const tr = { x, z, y: sampleHeight(x, z), type, height, spread, trunkR, border: !!border, phase: rng() * TAU, leanX: (rng() - 0.5) * 0.8, leanZ: (rng() - 0.5) * 0.8, leaves: [], branches: [] };
    const lobeCount = border ? 6 : 11 + (rng() * 5 | 0);
    const perLobe = border ? 8 : 7;
    const crownY = height * T.crown;
    for (let l = 0; l < lobeCount; l++) {
      const ang = rng() * TAU, rad = Math.sqrt(rng()) * spread * 0.66;
      const lx = Math.cos(ang) * rad, lz = Math.sin(ang) * rad;
      const ly = crownY + (rng() - 0.45) * height * 0.34;
      const lobeR = spread * (0.25 + rng() * 0.24);
      for (let p = 0; p < perLobe; p++) {
        const u = rng() * TAU, v = Math.acos(2 * rng() - 1), rr = Math.cbrt(rng()) * lobeR;
        let ox = Math.sin(v) * Math.cos(u) * rr;
        let oy = Math.cos(v) * rr * 0.8;
        let oz = Math.sin(v) * Math.sin(u) * rr;
        if (T.droop > 0 && rng() < T.droop) { oy -= (0.6 + rng() * 1.8); ox *= 1.05; oz *= 1.05; }
        const outR = Math.hypot(ox, oz) / Math.max(0.1, spread);
        const hi = clamp(0.5 + oy / Math.max(1, spread) * 0.5 + outR * 0.5 + (rng() - 0.5) * 0.32, 0, 0.999);
        const idx = Math.min(T.leafRGB.length - 1, Math.floor(hi * T.leafRGB.length));
        tr.leaves.push({
          x: lx + ox, y: ly + oy, z: lz + oz,
          s: spread * (0.072 + rng() * 0.09) * (border ? 1.5 : 1),
          ci: idx, jitter: 0.78 + rng() * 0.44, phase: rng() * TAU
        });
      }
    }
    for (let b = 0; b < (border ? 3 : 6); b++) {
      const ang = rng() * TAU, bh = height * (0.42 + rng() * 0.28);
      const ex = Math.cos(ang) * spread * (0.42 + rng() * 0.3);
      const ez = Math.sin(ang) * spread * (0.42 + rng() * 0.3);
      tr.branches.push({ x0: tr.leanX * 0.2, y0: bh, z0: tr.leanZ * 0.2, x1: ex, y1: bh + height * 0.2, z1: ez, r: trunkR * (0.35 + rng() * 0.25) });
    }
    // elder trees carry amber berry clusters
    if (type === 'elder') {
      tr.berries = [];
      for (let bi = 0; bi < 14; bi++) {
        const lf = tr.leaves[(rng() * tr.leaves.length) | 0];
        tr.berries.push({ x: lf.x + (rng() - 0.5) * 0.22, y: lf.y - 0.08 - rng() * 0.22, z: lf.z + (rng() - 0.5) * 0.22 });
      }
    }
    world.trees.push(tr);
  }

  function buildTrees() {
    // signature trees
    addTree(-27.8, 18.3, 'willow', 7.4, 4.6, 0.36);
    addTree(55.5, -25.5, 'blossom', 7.8, 5.1, 0.38);
    addTree(64.5, 53.6, 'elder', 8.4, 4.3, 0.34);
    addTree(-61.5, -63.5, 'birch', 7.2, 3.1, 0.24);
    addTree(6.5, 64.8, 'birch', 6.4, 2.8, 0.22);
    addTree(-44, 48, 'oak', 8.8, 5.4, 0.46);
    addTree(11.8, 3.1, 'oak', 7.6, 4.2, 0.4);
    addTree(15.6, -8.6, 'blossom', 6.8, 3.6, 0.3);
    // wandering specimen trees
    let placed = 0, tries = 0;
    while (placed < 27 && tries < 380) {
      tries++;
      const x = (rng() * 2 - 1) * 74, z = (rng() * 2 - 1) * 74;
      const pi = pathInfo(x, z);
      if (pi.d < 4.2 || inPond(x, z)) continue;
      if (Math.hypot(x - player.x, z - player.z) < 9) continue;
      if (nearestPond(x, z).d < 9) continue;
      if (nearGlade(x, z, 3.5)) continue;
      if (world.trees.some(t => Math.hypot(t.x - x, t.z - z) < 7.2)) continue;
      const type = pick(rng, ['oak', 'oak', 'birch', 'blossom', 'elder', 'willow']);
      addTree(x, z, type, 5.8 + rng() * 3.4, 3.2 + rng() * 2.4, 0.28 + rng() * 0.16);
      placed++;
    }
    // the hedge that holds the world
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * TAU + rng() * 0.06;
      const r = 92 + rng() * 8;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      addTree(x, z, 'border', 7 + rng() * 5, 3.8 + rng() * 2.8, 0.5, true);
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU + rng() * 0.1;
      const r = 99 + rng() * 7;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      addTree(x, z, 'border', 9 + rng() * 6, 4 + rng() * 3, 0.5, true);
    }
  }

  function addBush(x, z, type, scale) {
    const T = TREE_TYPES[type];
    const b = { x, z, y: sampleHeight(x, z), type, scale, phase: rng() * TAU, leaves: [] };
    const count = 15 + (rng() * 9 | 0);
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU, rr = Math.sqrt(rng()) * scale;
      b.leaves.push({
        dx: Math.cos(a) * rr, dz: Math.sin(a) * rr,
        dy: 0.25 + rng() * scale * 0.75,
        s: 0.17 * scale + rng() * 0.18 * scale,
        ci: Math.min(4, Math.floor(clamp(0.35 + rng() * 0.65, 0, 0.999) * 5)),
        jitter: 0.75 + rng() * 0.45
      });
    }
    world.bushes.push(b);
  }

  function addRock(x, z, scale, mossy) {
    const y = sampleHeight(x, z);
    const pts = [];
    const count = 9 + (rng() * 7 | 0);
    for (let i = 0; i < count; i++) {
      const a = rng() * TAU, rr = Math.sqrt(rng()) * scale;
      pts.push({
        dx: Math.cos(a) * rr, dz: Math.sin(a) * rr,
        dy: rng() * scale * 0.75,
        s: scale * (0.28 + rng() * 0.5),
        shade: 0.3 + rng() * 0.6, moss: mossy && rng() < 0.35
      });
    }
    world.rocks.push({ x, z, y, scale, pts });
  }

  function buildUnderstory() {
    for (let i = 0; i < 125; i++) {
      let x, z, ok = false;
      for (let k = 0; k < 30 && !ok; k++) {
        x = (rng() * 2 - 1) * 78; z = (rng() * 2 - 1) * 78;
        const pi = pathInfo(x, z);
        ok = pi.d > 2.2 && !inPond(x, z) && !world.trees.some(t => Math.hypot(t.x - x, t.z - z) < 3.4);
      }
      if (!ok) continue;
      addBush(x, z, pick(rng, ['oak', 'birch', 'blossom', 'willow']), 0.9 + rng() * 0.9);
    }
    for (let i = 0; i < 58; i++) {
      let x, z, ok = false;
      for (let k = 0; k < 26 && !ok; k++) {
        x = (rng() * 2 - 1) * 82; z = (rng() * 2 - 1) * 82;
        const pi = pathInfo(x, z);
        ok = pi.d > 1.6 && !inPond(x, z);
      }
      if (ok) addRock(x, z, 0.45 + rng() * 1.15, rng() < 0.6);
    }
    // stones circling Moonpetal Hollow
    const moon = gladeById('moon');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      addRock(moon.x + Math.cos(a) * 4.7, moon.z + Math.sin(a) * 4.7, 0.55 + (i % 3) * 0.12, true);
    }
    const star = gladeById('star');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      addRock(star.x + Math.cos(a) * 3.8, star.z + Math.sin(a) * 3.8, 0.8 + (i % 2) * 0.35, false);
    }
    // lily pads
    world.pads = [];
    const wg = gladeById('willow');
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU, rr = Math.sqrt(rng()) * wg.r * 0.8;
      const x = wg.x + Math.cos(a) * rr, z = wg.z + Math.sin(a) * rr;
      if (!inPond(x, z)) continue;
      world.pads.push({ x, z, r: 0.3 + rng() * 0.5, phase: rng() * TAU });
    }
    for (let i = 0; i < 12; i++) {
      const p = PONDS[1];
      const a = rng() * TAU, rr = Math.sqrt(rng()) * p.r * 0.7;
      const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
      if (inPond(x, z)) world.pads.push({ x, z, r: 0.25 + rng() * 0.4, phase: rng() * TAU });
    }
    world.lotuses = [];
    for (let i = 0; i < 10; i++) {
      if (!world.pads.length) break;
      const pad = world.pads[(rng() * world.pads.length) | 0];
      world.lotuses.push({ x: pad.x + (rng() - 0.5) * 0.15, z: pad.z + (rng() - 0.5) * 0.15, phase: rng() * TAU, scale: 0.8 + rng() * 0.6 });
    }
  }

  function buildLanterns() {
    for (const path of PATHS) {
      let acc = 0, next = 7;
      for (let si = 0; si < path.pts.length - 1; si++) {
        const a = path.pts[si], b = path.pts[si + 1];
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        while (acc + len > next) {
          const t = (next - acc) / len;
          const nx = -dz / len, nz = dx / len;
          const side = ((next / 17) | 0) % 2 === 0 ? 1 : -1;
          const off = path.width + 0.9;
          const x = a[0] + dx * t + nx * off * side, z = a[1] + dz * t + nz * off * side;
          if (groundValid(x, z, 0.1) && !inPond(x, z)) {
            const nearOther = world.lanterns.some(l => Math.hypot(l.x - x, l.z - z) < 8);
            if (!nearOther) world.lanterns.push({ x, z, y: sampleHeight(x, z), phase: rng() * TAU, h: 1.5 + rng() * 0.2 });
          }
          next += 17;
        }
        acc += len;
      }
    }
  }

  function buildArches() {
    const g = gladeById('arch');
    world.arches.push({ x: g.x, z: g.z, yaw: 0.55, w: 2.5, h: 3.2, color: hexRGB('#f6e9ff'), accent: hexRGB('#ffc2de') });
  }

  function buildWildlife() {
    const homes = [
      ...GLADES.map(g => ({ x: g.x, z: g.z, g })),
      { x: PONDS[0].x, z: PONDS[0].z }, { x: PONDS[1].x, z: PONDS[1].z },
      { x: 0, z: 0 }, { x: 20, z: 20 }, { x: -40, z: -10 }, { x: 30, z: -30 }
    ];
    for (let i = 0; i < 38; i++) {
      const h = homes[(rng() * homes.length) | 0];
      world.butterflies.push({
        hx: h.x + (rng() - 0.5) * 14, hz: h.z + (rng() - 0.5) * 14,
        r: 1.5 + rng() * 4, speed: 0.25 + rng() * 0.5, phase: rng() * TAU, yOff: 0.55 + rng() * 1.6,
        size: 0.05 + rng() * 0.045, flap: 8 + rng() * 8,
        col: pick(rng, [[1, 0.62, 0.2], [0.55, 0.78, 1], [1, 0.8, 0.25], [0.85, 0.45, 0.9], [1, 0.45, 0.35]])
      });
    }
    for (let i = 0; i < 210; i++) {
      const h = homes[(rng() * homes.length) | 0];
      const duskHome = rng() < 0.65;
      world.fireflies.push({
        hx: h.x + (rng() - 0.5) * 20, hz: h.z + (rng() - 0.5) * 20,
        r: 0.8 + rng() * 5.5, phase: rng() * TAU, speed: 0.1 + rng() * 0.24,
        yOff: 0.35 + rng() * 2.3, size: 0.022 + rng() * 0.02,
        blink: 0.5 + rng() * 2.2, hue: rng() < 0.74 ? [0.82, 1, 0.55] : [0.55, 0.9, 1], nightOnly: duskHome
      });
    }
    for (let i = 0; i < 8; i++) {
      const p = PONDS[i % 2];
      world.dragonflies = world.dragonflies || [];
      world.dragonflies.push({ p, phase: rng() * TAU, speed: 0.5 + rng() * 0.6, r: 2.2 + rng() * 2.5, yOff: 0.4 + rng() * 0.8 });
    }
  }

  function buildDetail() {
    const addProp = (kind, x, z, extra) => {
      if (Math.hypot(x, z) > 88 || inPond(x, z)) return;
      world.props.push(Object.assign({
        kind, x, z, y: sampleHeight(x, z), phase: rng() * TAU, rot: rng() * TAU, scale: 0.7 + rng() * 0.7
      }, extra || {}));
    };
    for (let i = 0; i < 380; i++) {
      const tr = world.trees[(rng() * world.trees.length) | 0];
      const a = rng() * TAU, rr = tr.trunkR + 0.5 + rng() * 4.2;
      const cap = pick(rng, ['#c9502e', '#d97a33', '#e8dcc0', '#b03a5a', '#8a6a3a']);
      addProp('mushroom', tr.x + Math.cos(a) * rr, tr.z + Math.sin(a) * rr, {
        capRGB: hexRGB(cap), size: 0.55 + rng() * 0.95
      });
    }
    for (let i = 0; i < 580; i++) {
      let x, z;
      if (i % 3 === 0) {
        const p = PONDS[i % 2], a = rng() * TAU, rr = p.r * (1.04 + rng() * 0.5);
        x = p.x + Math.cos(a) * rr; z = p.z + Math.sin(a) * rr;
      } else {
        const tr = world.trees[(rng() * world.trees.length) | 0];
        const a = rng() * TAU, rr = tr.trunkR + 0.35 + rng() * 3.2;
        x = tr.x + Math.cos(a) * rr; z = tr.z + Math.sin(a) * rr;
      }
      addProp('fern', x, z, { size: 0.6 + rng() * 0.8 });
    }
    for (let i = 0; i < 440; i++) {
      const x = (rng() * 2 - 1) * 82, z = (rng() * 2 - 1) * 82;
      addProp(rng() < 0.72 ? 'clover' : 'pebble', x, z, { size: 0.5 + rng() * 0.9 });
    }
    for (let i = 0; i < 42; i++) {
      const x = (rng() * 2 - 1) * 72, z = (rng() * 2 - 1) * 72;
      if (pathInfo(x, z).d < 2.2) continue;
      addProp('log', x, z, { len: 1.4 + rng() * 1.9, ang: rng() * TAU, size: 0.8 + rng() * 0.6 });
    }
    // cattails standing in the shallows
    for (const p of PONDS) {
      for (let i = 0; i < 24; i++) {
        const a = rng() * TAU, rr = p.r * (0.84 + rng() * 0.18);
        const x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
        if (Math.hypot(x, z) > 88) continue;
        world.props.push({
          kind: 'cattail', x, z, y: p.level - 0.18, phase: rng() * TAU, rot: 0, scale: 1,
          h: 1.15 + rng() * 0.75, headL: 0.26 + rng() * 0.14
        });
      }
    }
    // fairy rings of mushrooms in open meadow
    for (let ring = 0; ring < 9; ring++) {
      let cx = 0, cz = 0, ok = false;
      for (let k = 0; k < 30 && !ok; k++) {
        cx = (rng() * 2 - 1) * 70; cz = (rng() * 2 - 1) * 70;
        ok = groundValid(cx, cz, 0.6) && pathInfo(cx, cz).d > 3 && !nearTrunk(cx, cz, 2.5) && !nearGlade(cx, cz, 2);
      }
      if (!ok) continue;
      const rr = 1.0 + rng() * 1.4, n = 6 + (rng() * 4 | 0);
      const cap = pick(rng, ['#c9502e', '#d97a33', '#b03a5a', '#e8dcc0']);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng() * 0.3;
        addProp('mushroom', cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, { capRGB: hexRGB(cap), size: 0.45 + rng() * 0.5 });
      }
    }
  }

  function buildCritters() {
    for (let i = 0; i < 48; i++) {
      const g = GLADES[(rng() * GLADES.length) | 0];
      const a = rng() * TAU, rr = Math.sqrt(rng()) * g.r;
      world.bees.push({
        hx: g.x + Math.cos(a) * rr, hz: g.z + Math.sin(a) * rr, r: 0.5 + rng() * 2.2,
        speed: 0.8 + rng() * 1.8, phase: rng() * TAU, yOff: 0.4 + rng() * 1.1
      });
    }
    for (let i = 0; i < 14; i++) {
      world.birds.push({
        r: 22 + rng() * 50, speed: 0.012 + rng() * 0.03, phase: rng() * TAU,
        y: 13 + rng() * 16, scale: 0.7 + rng() * 0.6
      });
    }
    for (const p of PONDS) {
      for (let i = 0; i < 4; i++) {
        world.koi.push({
          pond: p, r: 1 + rng() * (p.r * 0.55), speed: 0.15 + rng() * 0.35, phase: rng() * TAU,
          col: pick(rng, [[1, 0.55, 0.2], [1, 0.85, 0.7], [0.95, 0.3, 0.25], [0.9, 0.9, 0.85]]),
          size: 0.8 + rng() * 0.6
        });
      }
    }
    // the duck of the big pond
    world.duck = { pond: PONDS[0], r: PONDS[0].r * 0.42, speed: 0.14, phase: rng() * TAU };
    // water striders skating the surface
    for (let i = 0; i < 7; i++) {
      const p = PONDS[i % 2];
      world.striders.push({ p, r: 0.8 + rng() * p.r * 0.55, speed: 0.5 + rng() * 0.8, phase: rng() * TAU });
    }
    // a shy white hare for Moonpetal Hollow
    const moonG = gladeById('moon');
    world.hare = { cx: moonG.x, cz: moonG.z, r: moonG.r * 0.52, a: rng() * TAU };
    // midge swarms over the meadows
    world.midges.push({ x: PONDS[0].x + 4, z: PONDS[0].z - 3, r: 0.9, phase: rng() * TAU });
    world.midges.push({ x: 6, z: 6, r: 1.1, phase: rng() * TAU });
    world.midges.push({ x: -34, z: -20, r: 0.8, phase: rng() * TAU });
  }

  function buildParticles() {
    for (let i = 0; i < 170; i++) {
      world.pollen.push({
        ox: (rng() * 2 - 1) * 16, oy: (rng() * 2 - 1) * 7 + 2, oz: (rng() * 2 - 1) * 16,
        phase: rng() * TAU, drift: 0.3 + rng() * 0.7, size: 0.6 + rng() * 1.2,
        warm: rng() < 0.65
      });
    }
    for (let i = 0; i < 90; i++) {
      world.petals.push({
        ox: (rng() * 2 - 1) * 12, oy: 2 + rng() * 4, oz: (rng() * 2 - 1) * 12,
        phase: rng() * TAU, vy: 0.16 + rng() * 0.35, rot: rng() * TAU,
        col: pick(rng, [[1, 0.7, 0.85], [1, 0.86, 0.65], [0.8, 0.72, 1], [1, 0.95, 0.88], [1, 0.55, 0.65]])
      });
    }
  }

  function buildDressing() {
    const D = world.dressing;
    const add = (kind, x, z, extra) => {
      D.push(Object.assign({ kind, x, z, y: sampleHeight(x, z), phase: rng() * TAU }, extra || {}));
    };
    // a stone brazier burns in the ember glade
    const ember = gladeById('ember');
    add('brazier', ember.x + 1.3, ember.z + 0.9, { h: 1.15 });
    // a fallen star still glows where it landed
    const star = gladeById('star');
    add('fallstar', star.x + 0.7, star.z - 1.0, {});
    // a basin of still water that holds the moon
    const moon = gladeById('moon');
    add('basin', moon.x - 0.9, moon.z + 0.7, { r: 0.85 });
    // bells hang in the hushed arch
    const arch = world.arches[0];
    for (let i = 0; i < 5; i++) {
      const u = (i - 2) * 0.55;
      const bx = arch.x + Math.cos(arch.yaw) * u, bz = arch.z + Math.sin(arch.yaw) * u;
      const v = arch.h * Math.sqrt(Math.max(0.05, 1 - (u / arch.w) * (u / arch.w)));
      add('bell', bx, bz, { topY: sampleHeight(bx, bz) + v, len: 0.55 + rng() * 0.5 });
    }
    // a rowboat moored at the willowmere edge
    const pond0 = PONDS[0];
    const a0 = 0.8;
    add('boat', pond0.x + Math.cos(a0) * (pond0.r - 1.7), pond0.z + Math.sin(a0) * (pond0.r - 1.7),
      { ang: a0 + 1.6, waterY: pond0.level });
    // a rail fence wanders with the grand loop
    const p0 = PATHS[0];
    const posts = [];
    for (let si = 0; si < p0.pts.length - 1; si++) {
      const a = p0.pts[si], b = p0.pts[si + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      const steps = Math.floor(len / 3.4);
      for (let k = 0; k <= steps; k++) {
        const t = k / Math.max(1, steps);
        const nx = -dz / len, nz = dx / len;
        const side = (posts.length % 6 < 3) ? 1 : -1;
        const off = p0.width + 0.62;
        const x = a[0] + dx * t + nx * off * side, z = a[1] + dz * t + nz * off * side;
        if (!groundValid(x, z, 0.05) || inPond(x, z)) { posts.push(null); continue; }
        posts.push([x, z]);
      }
    }
    for (let i = 0; i < posts.length; i++) {
      if (!posts[i]) continue;
      add('fencepost', posts[i][0], posts[i][1], { h: 0.62 });
      if (i > 0 && posts[i - 1] && Math.hypot(posts[i][0] - posts[i - 1][0], posts[i][1] - posts[i - 1][1]) < 4.6) {
        add('rail', 0, 0, {
          ax: posts[i - 1][0], az: posts[i - 1][1],
          bx: posts[i][0], bz: posts[i][1],
          ry: (sampleHeight(posts[i - 1][0], posts[i - 1][1]) + sampleHeight(posts[i][0], posts[i][1])) * 0.5 + 0.44
        });
      }
    }
    // a weathered signpost where the path begins
    add('signpost', 4.4, -3.2, { yaw: 0.8 });
    // squat stone lanterns
    const stoneSpots = [[-8, 2], [26, 4], [36, 22], [-16, 40], [-46, -30], [50, 48]];
    for (const [sx, sz] of stoneSpots) {
      if (groundValid(sx, sz, 0.1) && !inPond(sx, sz)) add('stonelantern', sx, sz, { h: 0.95 });
    }
    // bee skeps in the quiet meadows
    const skepSpots = [[-12, -14], [30, 26], [-52, 24]];
    for (const [sx, sz] of skepSpots) {
      if (groundValid(sx, sz, 0.1) && !inPond(sx, sz)) add('skep', sx, sz, { h: 0.72 });
    }
    // dawn mist pools in the low places
    for (const p of PONDS) for (let i = 0; i < 5; i++) {
      const a = rng() * TAU, rr = p.r * (1.1 + rng() * 1.4);
      world.mist.push({ x: p.x + Math.cos(a) * rr, z: p.z + Math.sin(a) * rr, r: 2.6 + rng() * 3, phase: rng() * TAU });
    }
    for (const g of GLADES) world.mist.push({ x: g.x + (rng() - 0.5) * 6, z: g.z + (rng() - 0.5) * 6, r: 2.2 + rng() * 2.6, phase: rng() * TAU });
    for (let i = 0; i < 7; i++) {
      const x = (rng() * 2 - 1) * 60, z = (rng() * 2 - 1) * 60;
      if (groundValid(x, z, 1)) world.mist.push({ x, z, r: 2.4 + rng() * 3.4, phase: rng() * TAU });
    }
  }

  function buildWorld() {
    buildHeights();
    player.y = sampleHeight(player.x, player.z);
    buildTrees();
    buildLitterMap();
    buildFlowers();
    buildGrass();
    buildUnderstory();
    buildLanterns();
    buildArches();
    buildDressing();
    buildDetail();
    buildCritters();
    buildWildlife();
    buildParticles();
  }

  /* ------------------------------------------------------------------ */
  /*  GLYPHS & MATERIALS                                                 */
  /* ------------------------------------------------------------------ */
  const M = {
    EMPTY: 0, SKY: 1, STAR: 2, SUN: 3, MOON: 4, GROUND: 5, PATH: 6, WATER: 7,
    GRASS: 8, LEAF: 9, STEM: 10, PETAL: 11, CORE: 12, GLOW: 13, WOOD: 14,
    STONE: 15, PAD: 16, BUG: 17, SPARK: 18, LOTUS: 19, HAZE: 20, FISH: 21, CLOUD: 22, CLOUD2: 23, FOREST: 24
  };
  const CHAR_SETS = {
    [M.GROUND]: ".:;~=+*",
    [M.PATH]: ".,:;_+=",
    [M.GRASS]: "'`,.il|!/\\",
    [M.LEAF]: "..,'oO*&%#@",
    [M.STEM]: "|l i!/\\",
    [M.PETAL]: "+xXoO8%&@#",
    [M.CORE]: "oO*@%&#",
    [M.WATER]: ".,-~=_~-~",
    [M.STONE]: ".:oO%#@&",
    [M.WOOD]: "|/\\=#[",
    [M.PAD]: "()oO@=",
    [M.GLOW]: ".+*oO@",
    [M.BUG]: ".xX*o<>",
    [M.STAR]: ".'+*",
    [M.SUN]: "#%@&",
    [M.MOON]: "O@%#",
    [M.SPARK]: ".+*",
    [M.LOTUS]: "*oO@%",
    [M.HAZE]: ".'`",
    [M.FISH]: ">~-<o",
    [M.CLOUD]: "~-:=+",
    [M.CLOUD2]: "oO*@",
    [M.FOREST]: "#%&@*"
  };
  const ATLAS_CW = 48, ATLAS_CH = 80, ATLAS_COLS = 16, ATLAS_ROWS = 6;
  const atlasChars = [' '];
  const atlasIndex = { ' ': 0 };
  const allChars = new Set();
  for (const k in CHAR_SETS) for (const c of CHAR_SETS[k]) allChars.add(c);
  for (const c of allChars) {
    if (c === ' ') continue;
    if (!(c in atlasIndex)) { atlasIndex[c] = atlasChars.length; atlasChars.push(c); }
  }
  if (atlasChars.length > ATLAS_COLS * ATLAS_ROWS) throw new Error('glyph atlas overflow');
  const MATCHARS = {};
  for (const k in CHAR_SETS) MATCHARS[k] = Array.from(CHAR_SETS[k], c => atlasIndex[c]);
  const HINT_SLASH = atlasIndex['/'], HINT_BACK = atlasIndex['\\'], HINT_PIPE = atlasIndex['|'];

  /* ------------------------------------------------------------------ */
  /*  WEBGL RENDERER                                                     */
  /* ------------------------------------------------------------------ */
  const buf = {
    depth: null, mat: null, hint: null, r: null, g: null, b: null,
    color: null, glyph: null, count: 0
  };
  let gl = null, prog = null, vao = null, quadVBO = null, colorVBO = null, glyphVBO = null;
  let bgProg = null, bgVao = null, bgVBO = null, BG = {};
  let atlasTex = null, atlasCanvas = null;
  let U = {};
  let cellPxW = 9, cellPxH = 15;

  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aColor;
layout(location=2) in float aGlyph;
uniform vec2 uGrid;
uniform vec2 uCellPx;
uniform vec2 uViewportPx;
uniform vec2 uAtlasGrid;
uniform float uGlow;
out vec4 vColor;
out vec2 vUv;
out vec2 vCorner;
void main(){
  float col = mod(float(gl_InstanceID), uGrid.x);
  float row = floor(float(gl_InstanceID) / uGrid.x);
  vec2 corner = aCorner;
  if (uGlow > 0.5) corner = (corner - 0.5) * 2.8 + 0.5;
  vec2 px = vec2((col + corner.x) * uCellPx.x, (row + corner.y) * uCellPx.y);
  vec2 ndc = vec2(px.x / uViewportPx.x * 2.0 - 1.0, 1.0 - px.y / uViewportPx.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  float glyph = floor(aGlyph * 255.0 + 0.5);
  float gx = mod(glyph, uAtlasGrid.x);
  float gy = floor(glyph / uAtlasGrid.x);
  vUv = vec2((gx + aCorner.x) / uAtlasGrid.x, (gy + aCorner.y) / uAtlasGrid.y);
  vColor = aColor;
  vCorner = aCorner;
}`;

  const FS = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vUv;
in vec2 vCorner;
uniform sampler2D uAtlas;
uniform float uGlow;
out vec4 outColor;
void main(){
  if (uGlow > 0.5) {
    float a = vColor.a;
    if (a < 0.025) discard;
    vec2 p = vCorner - 0.5;
    float d = length(p) * 2.0;
    float f = smoothstep(1.0, 0.0, d);
    f *= f;
    outColor = vec4(vColor.rgb * a * f * 0.36, 1.0);
  } else {
    vec4 t = texture(uAtlas, vUv);
    if (t.a < 0.025) discard;
    outColor = vec4(vColor.rgb, t.a);
  }
}`;

  // the wash of light behind every glyph: sky above eye level, haze at the horizon, ground below
  const BG_VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 aCorner;
  out float vY;
  void main(){
    vY = 1.0 - aCorner.y;
    gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const BG_FS = `#version 300 es
  precision highp float;
  in float vY;
  uniform vec3 uTop;
  uniform vec3 uHor;
  uniform vec3 uGround;
  uniform float uHorizon;
  uniform float uSpan;
  out vec4 outColor;
  void main(){
    float d = vY - uHorizon;
    vec3 sky = mix(uHor, uTop, smoothstep(0.0, 1.0, -d / uSpan));
    vec3 land = mix(uHor, uGround, smoothstep(0.0, 1.0, d / uSpan));
    outColor = vec4(d < 0.0 ? sky : land, 1.0);
  }`;

  function makeAtlas() {
    atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = ATLAS_CW * ATLAS_COLS;
    atlasCanvas.height = ATLAS_CH * ATLAS_ROWS;
    const c = atlasCanvas.getContext('2d');
    c.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 62px Consolas, "Courier New", monospace';
    for (let i = 1; i < atlasChars.length; i++) {
      const x = (i % ATLAS_COLS) * ATLAS_CW + ATLAS_CW * 0.5;
      const y = Math.floor(i / ATLAS_COLS) * ATLAS_CH + ATLAS_CH * 0.5 + 2;
      c.fillText(atlasChars[i], x, y);
    }
  }

  function initGL() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) { fatal('This garden needs WebGL2.\\nPlease try a current version of Chrome, Edge, Firefox or Safari.'); return false; }
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    try {
      const vs = compile(gl.VERTEX_SHADER, VS);
      const fs = compile(gl.FRAGMENT_SHADER, FS);
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.deleteShader(vs); gl.deleteShader(fs);
    } catch (e) { fatal('The letterpress failed: ' + e.message); return false; }
    U = {};
    for (const n of ['uGrid', 'uCellPx', 'uViewportPx', 'uAtlasGrid', 'uGlow', 'uAtlas']) U[n] = gl.getUniformLocation(prog, n);
    // the background wash is optional: without it the garden simply sits on black
    try {
      const bvs = compile(gl.VERTEX_SHADER, BG_VS), bfs = compile(gl.FRAGMENT_SHADER, BG_FS);
      bgProg = gl.createProgram();
      gl.attachShader(bgProg, bvs); gl.attachShader(bgProg, bfs); gl.linkProgram(bgProg);
      if (!gl.getProgramParameter(bgProg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(bgProg));
      gl.deleteShader(bvs); gl.deleteShader(bfs);
      BG = {};
      for (const n of ['uTop', 'uHor', 'uGround', 'uHorizon', 'uSpan']) BG[n] = gl.getUniformLocation(bgProg, n);
      bgVao = gl.createVertexArray();
      gl.bindVertexArray(bgVao);
      bgVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bgVBO);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    } catch (e) { bgProg = null; }
    makeAtlas();
    atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    colorVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, colorVBO);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 4, 0);
    gl.vertexAttribDivisor(1, 1);
    glyphVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, glyphVBO);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 1, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
    return true;
  }

  function resize() {
    const q = Q || activeProfile();
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    const cssW = Math.max(280, window.innerWidth);
    const cssH = Math.max(280, window.innerHeight);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    let cols = clamp(Math.round(cssW / q.cell), q.minCols, q.maxCols);
    let cw = canvas.width / cols;
    let rows = Math.max(32, Math.floor(canvas.height / (cw / 0.6)));
    rows = clamp(rows, 32, q.maxRows);
    if (cols * rows > q.maxCells) {
      const k = Math.sqrt(q.maxCells / (cols * rows));
      cols = Math.max(q.minCols, Math.floor(cols * k));
      rows = Math.max(32, Math.floor(rows * k));
    }
    COLS = cols; ROWS = rows;
    cellPxW = canvas.width / COLS;
    cellPxH = canvas.height / ROWS;
    cellW = cssW / COLS;
    cellH = cssH / ROWS;
    W = cssW; H = cssH;
    const count = COLS * ROWS;
    if (!buf.depth || buf.depth.length !== count) {
      buf.depth = new Float32Array(count);
      buf.mat = new Uint8Array(count);
      buf.hint = new Uint8Array(count);
      buf.r = new Uint8Array(count);
      buf.g = new Uint8Array(count);
      buf.b = new Uint8Array(count);
      buf.glow = new Uint8Array(count);
      buf.color = new Uint8Array(count * 4);
      buf.glyph = new Uint8Array(count);
      buf.count = count;
      if (gl) {
        gl.bindBuffer(gl.ARRAY_BUFFER, colorVBO);
        gl.bufferData(gl.ARRAY_BUFFER, buf.color.byteLength, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, glyphVBO);
        gl.bufferData(gl.ARRAY_BUFFER, buf.glyph.byteLength, gl.DYNAMIC_DRAW);
      }
    }
    state.needsRender = true;
    if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function chooseGlyph(mat, lum, seed, hint) {
    if (hint && (mat === M.GRASS || mat === M.STEM || mat === M.WOOD)) return hint;
    const set = MATCHARS[mat];
    if (!set || set.length === 0) return 0;
    if (mat === M.SUN || mat === M.MOON) return set[(seed * set.length) | 0];
    let t = lum * 1.2 + (seed - 0.5) * 0.7;
      if (mat === M.GROUND) t = 0.12 + lum * 1.25 + (seed - 0.5) * 1.05;
      else if (mat === M.PATH) t = 0.1 + lum * 1.15 + (seed - 0.5) * 0.8;
    else if (mat === M.PETAL || mat === M.CORE) t = lum * 1.12 + (seed - 0.5) * 0.8;
    t = clamp(t, 0, 0.999);
    return set[(t * set.length) | 0];
  }

  function resolveGlyphs() {
    const t = timeNow;
    const frameJitter = (state.frame * 7919) | 0;
    for (let i = 0; i < buf.count; i++) {
      const mat = buf.mat[i];
      let g = 0;
      if (mat !== M.EMPTY && mat !== M.SKY) {
        const r = buf.r[i], gg = buf.g[i], b = buf.b[i];
        const l = (r * 0.3 + gg * 0.59 + b * 0.11) / 255;
        let seed = hash2(i * 17 + frameJitter % 509, 91);
        // the soil twinkles slowly instead of strobing, now that its glyphs carry more ink
        if (mat === M.GROUND || mat === M.PATH) seed = hash2(i * 17 + ((state.frame / 14) | 0) * 131, 91);
        else if (mat === M.WATER || mat === M.SPARK) seed = hash2(i * 13 + ((t * 2.5) | 0), 57);
        if (mat === M.GLOW || mat === M.STAR) seed = hash2(i + ((t * 4) | 0) * 131, 23);
        g = chooseGlyph(mat, l, seed, buf.hint[i]);
      }
      buf.glyph[i] = g;
      const o = i * 4;
      buf.color[o] = buf.r[i];
      buf.color[o + 1] = buf.g[i];
      buf.color[o + 2] = buf.b[i];
      buf.color[o + 3] = buf.glow ? buf.glow[i] : 0;
    }
  }

  function drawFrame() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (bgProg) {
      gl.useProgram(bgProg);
      gl.bindVertexArray(bgVao);
      gl.uniform3f(BG.uTop, F.skyTop[0], F.skyTop[1], F.skyTop[2]);
      gl.uniform3f(BG.uHor, F.skyHor[0], F.skyHor[1], F.skyHor[2]);
      gl.uniform3f(BG.uGround, F.ground[0], F.ground[1], F.ground[2]);
      gl.uniform1f(BG.uHorizon, F.horizon);
      gl.uniform1f(BG.uSpan, 0.46);
      gl.blendFunc(gl.ONE, gl.ZERO);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(U.uAtlas, 0);
    gl.uniform2f(U.uGrid, COLS, ROWS);
    gl.uniform2f(U.uCellPx, cellPxW, cellPxH);
    gl.uniform2f(U.uViewportPx, canvas.width, canvas.height);
    gl.uniform2f(U.uAtlasGrid, ATLAS_COLS, ATLAS_ROWS);
    gl.bindBuffer(gl.ARRAY_BUFFER, colorVBO);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.color);
    gl.bindBuffer(gl.ARRAY_BUFFER, glyphVBO);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.glyph);
    if (Q.glow) {
      gl.uniform1f(U.uGlow, 1);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, buf.count);
    }
    gl.uniform1f(U.uGlow, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, buf.count);
    gl.bindVertexArray(null);
  }

  /* ------------------------------------------------------------------ */
  /*  SCENE RENDER                                                       */
  /* ------------------------------------------------------------------ */
  const cam = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0, ux: 0, uy: 0, uz: 0 };
  const F = {
    kx: 1, ky: 1, cx: 0, cy: 0, light: [0, 0, 0], amb: [0, 0, 0], info: null, wind: null, t: 0,
    fog: [20, 30, 48], fogC: [0.08, 0.12, 0.19], skyTop: [0.01, 0.02, 0.06], skyHor: [0.03, 0.05, 0.12],
    ground: [0.02, 0.03, 0.015], horizon: 0.5
  };

  function setupCamera() {
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    const cyw = Math.cos(player.yaw), syw = Math.sin(player.yaw);
    cam.fx = -syw * cp; cam.fy = sp; cam.fz = -cyw * cp;
    cam.rx = cyw; cam.ry = 0; cam.rz = -syw;
    cam.ux = syw * sp; cam.uy = cp; cam.uz = cyw * sp;
    cam.x = player.x; cam.y = player.y + player.eye + player.bob; cam.z = player.z;
    const focal = (H * 0.5) / Math.tan(0.55);
    F.kx = focal / Math.max(0.5, cellW);
    F.ky = focal / Math.max(0.5, cellH);
    F.cx = COLS * 0.5;
    F.cy = ROWS * 0.515;
  }

  function project(wx, wy, wz) {
    const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (zc < 0.22) return null;
    const xc = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    const yc = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    return [F.cx + (xc / zc) * F.kx, F.cy - (yc / zc) * F.ky, zc, xc / zc, yc / zc];
  }

  // No global brightness lift: the garden is meant to sit on black, with the
  // palette carrying the light. A soft shoulder keeps the hottest highlights
  // from clipping to white, so the sun and glow keep their colour.
  const EXPOSURE = 1.06;
  const TONE_KNEE = 180, TONE_SPAN = 78;
  function tone(v) {
    if (v <= TONE_KNEE) return v < 0 ? 0 : v;
    const x = v - TONE_KNEE;
    const out = TONE_KNEE + TONE_SPAN * x / (x + TONE_SPAN);
    return out > 255 ? 255 : out;
  }
  // distance haze: far things dissolve into the colour of the air, not into black
  const FOG_TABLE = new Float32Array(2400);
  for (let i = 0; i < FOG_TABLE.length; i++) FOG_TABLE[i] = clamp(1 - Math.exp(-(i / 8) * 0.0105), 0, 0.80);

  function put(col, row, mat, depth, r, g, b, glow, hint) {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
    const i = row * COLS + col;
    if (depth > buf.depth[i]) return false;
    if (depth < 300) {
      const f = FOG_TABLE[depth > 0 ? (depth * 8) | 0 : 0], k = 1 - f, h = F.fog;
      r = (r * k + h[0] * f) * EXPOSURE;
      g = (g * k + h[1] * f) * EXPOSURE;
      b = (b * k + h[2] * f) * EXPOSURE;
    } else { r *= EXPOSURE; g *= EXPOSURE; b *= EXPOSURE; }
    buf.depth[i] = depth;
    buf.mat[i] = mat;
    buf.r[i] = tone(r);
    buf.g[i] = tone(g);
    buf.b[i] = tone(b);
    buf.glow[i] = glow || 0;
    buf.hint[i] = hint || 0;
    return true;
  }

  const LIGHT_TMP = [0, 0, 0];
  const SHADE_GAIN = 0.74;
  function shade(color, nx, ny, nz, boost) {
    const L = F.light, A = F.amb;
    let ndl = nx * L[0] + ny * L[1] + nz * L[2];
    if (ndl < 0) ndl = 0;
    const b = boost || 1;
    LIGHT_TMP[0] = (A[0] + L[0] * ndl * 0.9 * b) * SHADE_GAIN;
    LIGHT_TMP[1] = (A[1] + L[1] * ndl * 0.9 * b) * SHADE_GAIN;
    LIGHT_TMP[2] = (A[2] + L[2] * ndl * 0.9 * b) * SHADE_GAIN;
    return LIGHT_TMP;
  }

  function fogAmount(dist) {
    return dist < 300 ? FOG_TABLE[dist > 0 ? (dist * 8) | 0 : 0] : 0.80;
  }

  function writeWorldColor(idx, col3, nx, ny, nz, dist, boost, extraGlow) {
    const lit = shade(col3, nx, ny, nz, boost);
    const f = fogAmount(dist);
    const r = lit[0] * col3[0] * 255 * (1 - f);
    const g = lit[1] * col3[1] * 255 * (1 - f);
    const b = lit[2] * col3[2] * 255 * (1 - f);
    return [r, g, b];
  }

  // the fixed heavens: a star catalog built once, anchored to world directions
  const SKY_RNG = mulberry32(991);
  const STARS = [];
  const MILKY_N = [Math.cos(0.9), 0.55, Math.sin(0.9)];
  {
    const ml = Math.hypot(MILKY_N[0], MILKY_N[1], MILKY_N[2]);
    MILKY_N[0] /= ml; MILKY_N[1] /= ml; MILKY_N[2] /= ml;
    for (let i = 0; i < 560 && STARS.length < 360; i++) {
      const az = SKY_RNG() * TAU;
      const alt = Math.asin(SKY_RNG() * 0.96 + 0.03);
      const dir = [Math.cos(az) * Math.cos(alt), Math.sin(alt), Math.sin(az) * Math.cos(alt)];
      const band = Math.abs(dir[0] * MILKY_N[0] + dir[1] * MILKY_N[1] + dir[2] * MILKY_N[2]);
      const inBand = band < 0.28;
      if (!inBand && SKY_RNG() < 0.45) continue;
      STARS.push({
        dir, inBand,
        size: inBand && SKY_RNG() < 0.72 ? 0 : (SKY_RNG() < 0.08 ? 2 : SKY_RNG() < 0.3 ? 1 : 0),
        bright: 0.5 + SKY_RNG() * 0.5,
        tw: 0.5 + SKY_RNG() * 2.5,
        ph: SKY_RNG() * TAU,
        warm: SKY_RNG() < 0.2
      });
    }
  }
  const CONSTELLATIONS = [
    [[0.55, 0.72], [0.62, 0.84], [0.72, 0.92], [0.83, 0.90], [0.90, 0.80], [0.86, 0.68]],
    [[2.30, 0.55], [2.38, 0.72], [2.52, 0.82], [2.66, 0.76], [2.72, 0.60], [2.64, 0.48], [2.48, 0.44]],
    [[3.80, 0.90], [3.92, 1.02], [4.05, 1.06], [4.18, 1.00], [4.26, 0.88]]
  ];
  const meteors = [];
  // cloud banks anchored to the sky, not to the screen: they stay put as you turn
  const CLOUDS = [];
  {
    const CR = mulberry32(8123);
    for (let i = 0; i < 15; i++) {
      const band = i % 3;
      // separate cumulus banks instead of one continuous strip: low ones clear the
      // tree line, mid ones fill the open sky, high ones crown it
      const c = {
        az: (i / 15) * TAU + (CR() - 0.5) * 0.40,
        alt: band === 0 ? 0.175 + CR() * 0.055 : band === 1 ? 0.300 + CR() * 0.075 : 0.440 + CR() * 0.075,
        w: band === 0 ? 0.052 + CR() * 0.032 : band === 1 ? 0.058 + CR() * 0.036 : 0.048 + CR() * 0.028,
        h: band === 0 ? 0.040 + CR() * 0.020 : band === 1 ? 0.050 + CR() * 0.024 : 0.038 + CR() * 0.018,
        a: 0.66 + CR() * 0.28, drift: (CR() - 0.5) * 0.010, puffs: []
      };
      const pn = 7 + (CR() * 3 | 0);
      for (let p = 0; p < pn; p++) {
        // taper puffs mildly toward the edges so banks read as lumpy cumulus, not rectangles
        const du = (CR() - 0.5) * 1.2;
        const taper = Math.max(0.25, 1 - Math.abs(du) / 0.85);
        c.puffs.push({
          du,
          dv: (CR() - 0.5) * 0.9 * (0.65 + 0.5 * taper) - (1 - taper) * 0.08,
          s: (0.50 + CR() * 0.55) * (0.8 + 0.3 * taper),
          a: (0.28 + CR() * 0.30) * (0.75 + 0.35 * taper)
        });
      }
      CLOUDS.push(c);
    }
  }

  function renderSky() {
    const info = F.info;
    const t = F.t;
    const sunP = project(cam.x + info.sun[0] * 90, cam.y + info.sun[1] * 90, cam.z + info.sun[2] * 90);
    const moonP = project(cam.x + info.moon[0] * 90, cam.y + info.moon[1] * 90, cam.z + info.moon[2] * 90);
    // eye level: everything above it is sky, below it the land runs out into haze
    const hzP = project(cam.x + cam.fx * 200, cam.y, cam.z + cam.fz * 200);
    const horizon = hzP ? Math.round(clamp(hzP[1], -60, ROWS + 60)) : Math.floor(F.cy);
    F.horizon = clamp(hzP ? hzP[1] / ROWS : 0.515, -0.6, 1.6);
    // the colour of the air, as it ends up on screen: far things dissolve into this instead of into black
    let fog = mix3([0.052, 0.082, 0.17], [0.33, 0.43, 0.55], info.day);
    fog = mix3(fog, [0.58, 0.35, 0.32], info.dusk * 0.35);
    fog = mix3(fog, info.lightCol, info.warm * 0.14 * info.day);
    F.fogC = fog;
    F.fog = [fog[0] * 255 / EXPOSURE, fog[1] * 255 / EXPOSURE, fog[2] * 255 / EXPOSURE];
    // the wash drawn behind every glyph: a deep sky, and a faint lift under the meadow
    let skyHor = mix3([0.085, 0.13, 0.25], mix3([0.52, 0.38, 0.30], [0.40, 0.54, 0.70], clamp(info.sunY * 2.2, 0, 1)), info.day);
    skyHor = mix3(skyHor, [0.48, 0.26, 0.30], info.dusk * 0.60);
    F.skyHor = skyHor;
    F.skyTop = mix3(mix3([0.012, 0.020, 0.052], [0.075, 0.058, 0.135], info.dusk * 0.72), [0.085, 0.18, 0.38], info.day);
    const groundLight = info.ambient[1] + info.light[1] * 0.35;
    F.ground = [0.30 * groundLight * 0.66, 0.52 * groundLight * 0.66, 0.24 * groundLight * 0.66];
    // the wash under the meadow is a shadow, not a lawn: the glyphs carry the green
    F.ground = mix3(F.ground, [0.006, 0.011, 0.016], info.day * 0.82);
    F.ground = mix3(F.ground, [0.145, 0.085, 0.070], info.dusk * 0.62);
    F.ground = mix3(F.ground, [0.024, 0.046, 0.078], info.night * 0.78 * (1 - info.dusk * 0.62));
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const i = row * COLS + col;
        buf.depth[i] = 1e9;
        buf.mat[i] = M.SKY;
        buf.r[i] = 0;
        buf.g[i] = 0;
        buf.b[i] = 0;
        buf.glow[i] = 0;
        buf.hint[i] = 0;
      }
    }
    // drifting cloud banks, anchored to the sky
    const hazeC = mix3([0.55, 0.62, 0.78], [1.0, 0.72, 0.56], info.warm * (1 - info.day * 0.6));
    const cloudC = mix3(hazeC, [1.0, 1.0, 1.0], info.day * 0.92);
    const cloudAlpha = 0.16 + info.day * 0.95 + info.dusk * 0.25;
    // scratch sized for this frame's grid: COLS only exists after the first resize
    const colAz = new Float32Array(COLS);
    const colD = new Float32Array(COLS);
    const colI = new Int16Array(COLS);
    for (let col = 0; col < COLS; col++) {
      const sx = (col + 0.5 - F.cx) / F.kx;
      colAz[col] = Math.atan2(cam.fx + cam.rx * sx, cam.fz + cam.rz * sx);
    }
    for (const c of CLOUDS) {
      const caz = c.az + t * c.drift;
      const topAlt = c.alt + c.h * 2.0, botAlt = c.alt - c.h * 2.0;
      let r0 = Math.floor(F.cy - Math.tan(topAlt - player.pitch) * F.ky);
      let r1 = Math.ceil(F.cy - Math.tan(botAlt - player.pitch) * F.ky);
      if (r0 < 0) r0 = 0;
      if (r1 > horizon - 1) r1 = horizon - 1;
      if (r1 < 0 || r0 > r1) continue;
      const maxHw = c.w * 2.1;
      // gather the screen columns this bank can occupy once, instead of re-wrapping
      // the azimuth for every cell of every row
      let nCols = 0;
      for (let col = 0; col < COLS; col++) {
        let dAz = colAz[col] - caz;
        dAz = Math.atan2(Math.sin(dAz), Math.cos(dAz));
        if (Math.abs(dAz) > maxHw * 1.5) continue;
        colI[nCols] = col;
        colD[nCols] = dAz;
        nCols++;
      }
      if (!nCols) continue;
      for (let row = r0; row <= r1; row++) {
        const alt = player.pitch + Math.atan((F.cy - row - 0.5) / F.ky);
        // the wash behind this row, so cloud edges dissolve into sky instead of black
        const sk = smoothstep(0, 1, (F.horizon - (row + 0.5) / ROWS) / 0.46);
        const skyR = (F.skyHor[0] + (F.skyTop[0] - F.skyHor[0]) * sk) * 255;
        const skyG = (F.skyHor[1] + (F.skyTop[1] - F.skyHor[1]) * sk) * 255;
        const skyB = (F.skyHor[2] + (F.skyTop[2] - F.skyHor[2]) * sk) * 255;
        for (let ci = 0; ci < nCols; ci++) {
          const col = colI[ci], dAz = colD[ci];
          let cellA = 0, sumW = 0, sumV = 0;
          for (const p of c.puffs) {
            const s = c.h * p.s;
            const dv = (alt - (c.alt + c.h * p.dv)) / s;
            const du = dAz / (c.w * p.s) - p.du;
            const d2 = du * du + dv * dv;
            if (d2 >= 1) continue;
            const wgt = 1 - d2;
            const w2 = p.a * wgt * wgt;
            cellA += w2;
            sumW += w2;
            sumV += w2 * dv;
          }
          if (cellA < 0.04) continue;
          const idx = row * COLS + col;
          if (buf.mat[idx] !== M.SKY) continue;
          // continuous volume shading: lit crown, cool shaded base
          const topness = clamp(0.5 - (sumV / sumW) * 0.6, 0, 1);
          const a = clamp(cellA, 0, 1) * c.a * cloudAlpha * (0.78 + hash2(col + 3, row * 7) * 0.22);
          if (a < 0.09) continue;
          // scatter the fringe instead of drawing a hard glyph row
          if (a < 0.34 && hash2(col * 7 + 1, row * 11 + 3) > a / 0.34) continue;
          const lit = 0.56 + topness * 0.54;
          const cr = cloudC[0] * 255 * lit, cg = cloudC[1] * 255 * lit, cb = cloudC[2] * 255 * (lit + 0.06);
          const inv = 1 - a;
          const mat = cellA > 0.46 ? M.CLOUD2 : M.CLOUD;
          put(col, row, mat, 1e8, skyR * inv + cr * a, skyG * inv + cg * a, skyB * inv + cb * a);
        }
      }
    }
    // horizon glow, dithered
    for (let row = Math.max(0, horizon - 8); row < horizon; row++) {
      const k = 1 - (horizon - row) / 8;
      for (let col = 0; col < COLS; col++) {
        if (hash2(col, row + 999) > 0.15 + k * 0.55) continue;
        const idx = row * COLS + col;
        if (buf.mat[idx] !== M.SKY) continue;
        const a = k * (0.10 + info.day * 0.3 + info.dusk * 0.4);
        put(col, row, M.HAZE, 1e8, hazeC[0] * 255 * a, hazeC[1] * 255 * a, hazeC[2] * 255 * a);
      }
    }
    // stars: fixed to the world, so they wheel as you turn
    const starVis = info.stars;
    if (starVis > 0.02) {
      for (let si = 0; si < STARS.length; si += Q.starStride) {
        const s = STARS[si];
        const p = project(cam.x + s.dir[0] * 90, cam.y + s.dir[1] * 90, cam.z + s.dir[2] * 90);
        if (!p || p[1] < 0 || p[1] >= horizon) continue;
        const tw = 0.62 + 0.38 * Math.sin(t * s.tw + s.ph);
        let b = s.bright * tw * starVis;
        if (s.size === 0 && s.inBand) b *= 0.7;
        const col = Math.round(p[0]), row = Math.round(p[1]);
        if (buf.mat[row * COLS + col] !== M.SKY) continue;
        const tint = s.warm ? [1, 0.85, 0.7] : [0.85, 0.92, 1];
        put(col, row, M.STAR, 1e8, 255 * tint[0] * b, 255 * tint[1] * b, 255 * tint[2] * b, 90 * b);
        if (s.size >= 1) {
          put(col + 1, row, M.STAR, 1e8, 160 * tint[0] * b, 175 * tint[1] * b, 200 * tint[2] * b, 60 * b);
          put(col, row + 1, M.STAR, 1e8, 160 * tint[0] * b, 175 * tint[1] * b, 200 * tint[2] * b, 60 * b);
        }
        if (s.size >= 2 && starVis > 0.5) {
          put(col - 1, row, M.STAR, 1e8, 120 * b, 135 * b, 170 * b, 40 * b);
          put(col, row - 1, M.STAR, 1e8, 120 * b, 135 * b, 170 * b, 40 * b);
        }
        // the slow river of the milky way
        if (s.inBand && s.size === 0 && starVis > 0.4) {
          put(col + 1, row + 1, M.HAZE, 1e8, 55 * b, 68 * b, 102 * b);
        }
      }
      // constellations: bright stars joined by faint threads
      if (starVis > 0.35) {
        const lineA = 105 * starVis, lineB = 125 * starVis, lineC = 165 * starVis;
        for (const con of CONSTELLATIONS) {
          let prev = null;
          for (const [az, alt] of con) {
            const dir = [Math.cos(az) * Math.cos(alt), Math.sin(alt), Math.sin(az) * Math.cos(alt)];
            const p = project(cam.x + dir[0] * 90, cam.y + dir[1] * 90, cam.z + dir[2] * 90);
            const vis = p && p[1] >= 0 && p[1] < horizon && buf.mat[Math.round(p[1]) * COLS + Math.round(p[0])] === M.SKY;
            if (vis) {
              put(Math.round(p[0]), Math.round(p[1]), M.STAR, 1e8, 235 * starVis, 242 * starVis, 255 * starVis, 140 * starVis);
            }
            if (prev && p) {
              const steps = Math.max(2, Math.ceil(Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 1.6));
              for (let k = 1; k < steps; k++) {
                const tt = k / steps;
                const c = Math.round(lerp(prev[0], p[0], tt)), r2 = Math.round(lerp(prev[1], p[1], tt));
                if (r2 < 0 || r2 >= horizon || buf.mat[r2 * COLS + c] !== M.SKY) continue;
                put(c, r2, M.HAZE, 1e8, lineA, lineB, lineC);
              }
            }
            prev = p || null;
          }
        }
      }
      // shooting stars, rare and brief
      if (starVis > 0.5) {
        if (meteors.length < 2 && hash2(Math.floor(t * 0.35), 77) > 0.988) {
          meteors.push({
            t0: t, dur: 0.55 + hash2(Math.floor(t * 7), 3) * 0.5,
            az: hash2(Math.floor(t * 11), 5) * TAU, alt: 0.5 + hash2(Math.floor(t * 13), 9) * 0.8,
            dAz: (hash2(Math.floor(t * 17), 4) - 0.5) * 0.7, dAlt: -(0.35 + hash2(Math.floor(t * 19), 8) * 0.4)
          });
        }
        for (let mi = meteors.length - 1; mi >= 0; mi--) {
          const m = meteors[mi];
          const u = (t - m.t0) / m.dur;
          if (u > 1) { meteors.splice(mi, 1); continue; }
          for (let k = 0; k < 7; k++) {
            const uu = clamp(u - k * 0.045, 0, 1);
            const az2 = m.az + m.dAz * uu, alt2 = Math.max(0.05, m.alt + m.dAlt * uu);
            const p = project(cam.x + Math.cos(az2) * Math.cos(alt2) * 90, cam.y + Math.sin(alt2) * 90, cam.z + Math.sin(az2) * Math.cos(alt2) * 90);
            if (!p || p[1] < 0 || p[1] >= horizon) continue;
            const fadeM = (1 - k / 7) * Math.sin(u * Math.PI);
            if (fadeM <= 0.03) continue;
            put(Math.round(p[0]), Math.round(p[1]), k === 0 ? M.STAR : M.SPARK, 1e8,
              255 * fadeM, 250 * fadeM, 235 * fadeM, 200 * fadeM);
          }
        }
      }
    }
    // sun
    if (sunP && sunP[1] < ROWS && sunP[1] > -5 && info.sunY > -0.2) {
      const warm = mix3([1, 0.5, 0.25], [1, 0.96, 0.82], clamp(info.sunY * 2, 0, 1));
      splatDisc(sunP[0], sunP[1], 2.4, M.SUN, warm, 1e8, 170);
      if (sunP[1] > -10) {
        const R = Math.round(5 + info.day * 8);
        for (let dy = -R; dy <= R; dy++) {
          for (let dx = -R; dx <= R; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > R * R) continue;
            if (hash2(Math.round(sunP[0]) + dx * 7, Math.round(sunP[1]) + dy * 5) > 0.5) continue;
            const a = (1 - Math.sqrt(d2) / R) * 0.42 * (0.4 + info.day * 0.6);
            put(Math.round(sunP[0]) + dx, Math.round(sunP[1]) + dy, M.HAZE, 1.05e8,
              warm[0] * 240 * a, warm[1] * 235 * a, warm[2] * 215 * a);
          }
        }
      }
    }
    // moon
    if (moonP && moonP[1] < ROWS && moonP[1] > -5 && info.sunY < 0.3) {
      const vis = clamp(0.35 + info.night * 0.8, 0, 1);
      splatDisc(moonP[0], moonP[1], 2.7, M.MOON, [0.82, 0.89, 1], 1e8, 180 * vis);
      if (moonP[1] > -10) {
        const R = 9;
        for (let dy = -R; dy <= R; dy++) {
          for (let dx = -R; dx <= R; dx++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > R * R || d2 < 9) continue;
            if (hash2(Math.round(moonP[0]) + dx * 3, Math.round(moonP[1]) + dy * 5) > 0.55) continue;
            const a = Math.pow(1 - Math.sqrt(d2) / R, 1.5) * 0.46 * vis;
            put(Math.round(moonP[0]) + dx, Math.round(moonP[1]) + dy, M.HAZE, 1.05e8, 200 * a, 220 * a, 255 * a);
          }
        }
      }
    }
    // the far edge of the world: hazy hills behind a dark, serrated tree line
    drawSkyline(info, horizon);
  }

  function drawSkyline(info, horizonRow) {
    // Three planes of land: a faint ridge, a mid forest, and a near serrated tree line.
    // They are fixed to the azimuth, so the horizon stays put while you turn.
    const layers = [
      { base: 0.055, amp: 0.060, freqs: [1, 3, 8], dens: 0.40, seed: 11, kind: 'hills' },
      { base: 0.100, amp: 0.095, freqs: [2, 5, 12], dens: 0.54, seed: 37, kind: 'trees' },
      { base: 0.135, amp: 0.115, freqs: [3, 7, 17], dens: 0.64, seed: 71, kind: 'near' }
    ];
    for (const layer of layers) {
      let colC, rimC;
      if (layer.kind === 'hills') {
        colC = mix3(F.fogC, [0.20, 0.28, 0.32], 0.46 + info.day * 0.10);
        colC = mix3(colC, info.lightCol, info.warm * 0.30);
        colC = mix3(colC, F.fogC, 0.26);
        rimC = mix3(colC, F.fogC, 0.45);
      } else {
        const dark = layer.kind === 'near' ? [0.010, 0.022, 0.024] : [0.018, 0.034, 0.040];
        const lit = layer.kind === 'near' ? [0.032, 0.075, 0.058] : [0.045, 0.100, 0.078];
        colC = mix3(dark, lit, info.day);
        colC = mix3(colC, info.lightCol, info.warm * 0.14 * info.day);
        colC = mix3(colC, F.fogC, layer.kind === 'near' ? 0.14 + info.night * 0.08 : 0.24);
        rimC = mix3(colC, info.lightCol, 0.20 * info.day + 0.10);
      }
      for (let col = 0; col < COLS; col++) {
        const sx = (col + 0.5 - F.cx) / F.kx;
        const az = Math.atan2(cam.fx + cam.rx * sx, cam.fz + cam.rz * sx);
        const fr = layer.freqs;
        const n = Math.sin(az * fr[0] + 1.7) * 0.55 + Math.sin(az * fr[1] + 4.2) * 0.30 + Math.sin(az * fr[2] + 2.1) * 0.15;
        let elev = layer.base + Math.pow(clamp(0.5 + 0.5 * n, 0, 1), 1.7) * layer.amp;
        if (layer.kind !== 'hills') {
          // a serrated crown: some columns carry a taller conifer tip
          elev += (hash2(col * 3 + 7, layer.seed) - 0.5) * 0.020;
          if (hash2(col + 23, layer.seed * 3 + 5) > 0.84) elev += 0.016 + hash2(col, layer.seed + 9) * 0.012;
        }
        const rise = Math.max(0, Math.round(Math.tan(elev) * F.ky));
        const top = Math.round(horizonRow) - rise;
        const last = Math.min(ROWS - 1, Math.round(horizonRow));
        for (let row = Math.max(0, top); row <= last; row++) {
          const fall = 1 - clamp((row - top) / Math.max(2, rise + 2), 0, 1);
          const dens = clamp(layer.dens * (1.18 - 0.28 * fall), 0, 0.98);
          if (hash2(col * 7 + ((az * 23) | 0) + layer.seed, row * 13 + 3) > dens) continue;
          const sh = 0.82 + fall * (layer.kind === 'hills' ? 0.10 : 0.30);
          const cc = fall > 0.86 ? rimC : colC;
          put(col, row, layer.kind === 'hills' ? M.CLOUD : M.FOREST, 9e7,
            cc[0] * 255 * sh, cc[1] * 255 * sh, cc[2] * 255 * sh, 0);
        }
      }
    }
  }

  function splatDisc(sx, sy, radius, mat, color, depth, glow) {
    const cx = Math.round(sx), cy = Math.round(sy);
    const rr = Math.max(1, Math.round(radius));
    for (let dy = -rr; dy <= rr; dy++) {
      for (let dx = -rr; dx <= rr; dx++) {
        if (dx * dx + dy * dy > rr * rr + rr * 0.6) continue;
        const fall = 1 - Math.hypot(dx, dy) / (rr + 0.8);
        const r = color[0] * (0.55 + fall * 0.45) * 255;
        const g = color[1] * (0.55 + fall * 0.45) * 255;
        const b = color[2] * (0.55 + fall * 0.45) * 255;
        put(cx + dx, cy + dy, mat, depth, r, g, b, glow ? glow * fall : 0);
      }
    }
  }

  function terrainSample(wx, wz, gy, col, row, r, info, t) {
    const pi = pathInfo(wx, wz);
    const pond = inPond(wx, wz);
    let nx = 0, ny = 1, nz = 0;
    let mat = M.GROUND, glow = 0;
    let col3;
    if (pond) {
      const rip = Math.sin(Math.hypot(wx - pond.x, wz - pond.z) * 2.6 - t * 1.8);
      const shimmer = 0.5 + 0.5 * Math.sin(t * 1.3 + wx * 0.9 + wz * 1.3 + rip * 0.8);
      const wave = Math.sin(wz * 1.7 + t * 1.4 + Math.sin(wx * 0.62) * 1.3) * 0.5
        + Math.sin(wx * 2.15 - t * 0.95 + wz * 0.35) * 0.5;
      const crest = clamp(wave * 0.5 + 0.5, 0, 1);
      const dpt = clamp((pond.level - gy) * 0.9, 0, 1);
      // dark, cool depths with a lit skin where the ripples catch the sky
      col3 = mix3([0.020, 0.072, 0.105], [0.105, 0.275, 0.295], (1 - dpt) * 0.9);
      col3 = mix3(col3, [0.33, 0.52, 0.54], shimmer * 0.18 * (1 - dpt * 0.35));
      col3 = mix3(col3, [0.34, 0.60, 0.62], crest * 0.20 * (0.35 + info.day * 0.65));
      col3 = mix3(col3, [0.015, 0.040, 0.060], (1 - crest) * 0.16);
      // still water is a mirror first: at grazing angles it carries the sky, close up it is deep
      const grazing = clamp((r - 2.5) / 18, 0, 1);
      col3 = mix3(col3, F.skyHor, 0.20 + grazing * 0.36 + shimmer * 0.10);
      col3 = mix3(col3, info.lightCol, clamp(lum3(info.light) * 0.10, 0, 0.18));
      col3 = mix3(col3, [0.10, 0.16, 0.27], info.night * 0.26);
      // a dark, reflected edge where the far bank meets the water
      const bank = clamp(((Math.hypot(wx - pond.x, wz - pond.z) / pond.r) - 0.78) / 0.22, 0, 1);
      col3 = mix3(col3, [0.040, 0.085, 0.062], bank * 0.38 * (0.35 + info.day * 0.65));
      // a pale wet line where the bank meets the water
      const shore = Math.abs(Math.hypot(wx - pond.x, wz - pond.z) - pond.r * 0.94);
      const rim = clamp(1 - shore / 1.15, 0, 1);
      col3 = mix3(col3, mix3([0.34, 0.48, 0.42], [0.55, 0.72, 0.70], info.day), rim * rim * 0.52 * (0.45 + info.day * 0.55));
      const toSun = Math.atan2(info.sun[0], info.sun[2]);
      const ang = Math.atan2(wx - cam.x, wz - cam.z);
      const nightGlint = info.night > 0.45;
      const toLight = nightGlint ? Math.atan2(info.moon[0], info.moon[2]) : toSun;
      const glint = Math.pow(Math.max(0, Math.cos(ang - toLight)), nightGlint ? 16 : 10);
      const glintC = nightGlint ? [0.62, 0.76, 1.0] : info.lightCol;
      col3 = mix3(col3, glintC, glint * (nightGlint ? 0.55 * info.night : 0.34 * (0.25 + info.day * 0.75)));
      // scattered points of light on the ripples keep the plane from reading as fog
      const sparkle = hash2(col * 2 + 5, row * 7 + ((t * 1.7) | 0));
      let sparkleGlow = 0;
      if (sparkle > 0.958) {
        const sg = 0.30 + info.day * 0.70;
        col3 = mix3(col3, [0.58, 0.74, 0.80], 0.42 * sg);
        sparkleGlow = 26 * sg;
      }
      mat = M.WATER;
      glow = 16 + glint * 30 + rim * 8 + sparkleGlow;
    } else if (pi.d < pi.w * (0.85 + hash2(col, row) * 0.25)) {
      mat = M.PATH;
      col3 = mix3([0.56, 0.47, 0.32], [0.38, 0.40, 0.23], hash2(col + 3, row) * 0.35);
    } else {
      const e = 0.55;
      const hL = sampleHeight(wx - e, wz), hR = sampleHeight(wx + e, wz);
      const hD = sampleHeight(wx, wz - e), hU = sampleHeight(wx, wz + e);
      nx = (hL - hR) / (2 * e); ny = 1; nz = (hD - hU) / (2 * e);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const slope = 1 - clamp((hR - hL) * 2.2 + 0.5, 0, 1);
      const n = hash2(col * 3 + ((r * 2) | 0), row * 5);
      const patch = clamp((Math.sin(wx * 0.085 + 1.3) * Math.cos(wz * 0.07 - 0.6) + Math.sin((wx + wz) * 0.045 + 2.1)) * 0.3 + 0.5, 0, 1);
      col3 = mix3([0.20, 0.46, 0.22], [0.40, 0.45, 0.20], clamp(patch * 1.35 - 0.2, 0, 1));
      col3 = mix3(col3, [0.11, 0.27, 0.14], n * 0.4);
      col3 = mix3(col3, [0.36, 0.50, 0.20], slope * 0.3);
      if (n > 0.975) {
        mat = M.PETAL;
        const fleck = [[1, 0.72, 0.84], [1, 0.9, 0.5], [0.7, 0.8, 1], [1, 1, 0.92], [1, 0.6, 0.45]][(n * 9973 | 0) % 5];
        col3 = fleck;
        glow = 5;
      } else if (n > 0.9) {
        mat = M.GRASS;
        col3 = mix3(col3, [0.33, 0.56, 0.24], 0.55);
      }
      // world-anchored clutter: blossom drift, leaf litter, moss, wet soil, pebbles
      const cxq = Math.round(wx * 2), czq = Math.round(wz * 2);
      const droll = hash2(cxq * 3 + 7, czq * 5 + 13);
      const droll2 = hash2(cxq * 13 + 5, czq * 7 + 29);
      const ltr = litterAt(wx, wz), blm = blossomAt(wx, wz);
      const npd = nearestPond(wx, wz);
      const moist = 1 - smoothstep(npd.pond.r, npd.pond.r * 1.7, npd.d);
      if (blm > 0.14 && droll2 < blm * 0.42) {
        mat = M.PETAL;
        col3 = mix3(col3, droll2 * 997 % 1 < 0.5 ? [0.98, 0.78, 0.86] : [0.93, 0.6, 0.76], 0.85);
        glow = 3;
      } else if (ltr > 0.1 && droll < ltr * 0.5) {
        const litterC = [[0.34, 0.24, 0.12], [0.45, 0.32, 0.16], [0.30, 0.28, 0.14], [0.50, 0.40, 0.18]][(droll * 991 | 0) % 4];
        col3 = mix3(col3, litterC, 0.78);
      } else if (moist > 0.3 && droll2 > 1 - moist * 0.4) {
        col3 = mix3(col3, [0.10, 0.25, 0.11], 0.62);
      } else if (moist > 0.45 && droll > 0.82) {
        col3 = mix3(col3, [0.19, 0.16, 0.10], 0.55);
      } else if (droll > 0.985) {
        col3 = mix3(col3, [0.42, 0.42, 0.38], 0.7);
      }
    }
    const lit = shade(col3, nx, ny, nz, 1);
    let rr = lit[0] * col3[0] * 255, gg = lit[1] * col3[1] * 255, bb = lit[2] * col3[2] * 255;
    if (mat === M.WATER) {
      // water takes its light from the open sky, not from the warm sun on the grass
      const wl = [info.ambient[0] * 0.85 + 0.16, info.ambient[1] * 0.85 + 0.19, info.ambient[2] * 0.85 + 0.24];
      rr = col3[0] * wl[0] * 255 * 1.45;
      gg = col3[1] * wl[1] * 255 * 1.45;
      bb = col3[2] * wl[2] * 255 * 1.45;
    } else { rr *= 1.03; gg *= 1.03; bb *= 1.03; }
    return { mat, r: rr, g: gg, b: bb, glow };
  }

  function renderTerrain() {
    const info = F.info;
    const t = F.t;
    const maxR = 100;
    for (let col = 0; col < COLS; col++) {
      const sx = (col + 0.5 - F.cx) / F.kx;
      const lateral = Math.sqrt(1 + sx * sx);
      let r = 0.5;
      let prev = null;
      while (r < maxR) {
        const wx = cam.x + (cam.fx + cam.rx * sx) * r;
        const wz = cam.z + (cam.fz + cam.rz * sx) * r;
        const gy = sampleHeight(wx, wz);
        const pondHere = inPond(wx, wz);
        const p = project(wx, pondHere ? Math.max(gy, pondHere.level) : gy, wz);
        const stepR = Math.max(0.22, r * Q.terrainStep);
        if (!p) { r += stepR; continue; }
        const row = Math.round(p[1]);
        if (row >= 0 && row < ROWS && (!prev || row < prev.row)) {
          const dist = r * lateral;
          const s = terrainSample(wx, wz, gy, col, row, dist, info, t);
          if (!prev) {
            for (let k = row; k < ROWS; k++) put(col, k, s.mat, dist + (k - row) * 0.12, s.r, s.g, s.b, s.glow);
          } else {
            const span = prev.row - row;
            for (let k = 1; k <= span; k++) {
              const tt = k / span;
              const pd = lerp(prev.dist, dist, tt);
              put(col, prev.row - k, k === span ? s.mat : prev.mat, pd,
                lerp(prev.r, s.r, tt), lerp(prev.g, s.g, tt), lerp(prev.b, s.b, tt), k === span ? s.glow : prev.glow);
            }
          }
          prev = { row, dist, mat: s.mat, r: s.r, g: s.g, b: s.b, glow: s.glow };
        }
        r += stepR;
      }
    }
  }

  function drawSegment(ax, ay, az, bx, by, bz, mat, ca, cb, depthA, depthB) {
    const pa = project(ax, ay, az), pb = project(bx, by, bz);
    if (!pa || !pb) return;
    const dc = pb[0] - pa[0], dr = pb[1] - pa[1];
    const steps = Math.min(48, Math.max(1, Math.ceil(Math.max(Math.abs(dc), Math.abs(dr)))));
    let hint = 0;
    if (Math.abs(dc) > Math.abs(dr) * 1.8) hint = 0;
    else if (Math.abs(dr) < Math.abs(dc) * 0.35) hint = HINT_PIPE;
    else hint = dc > 0 ? HINT_SLASH : HINT_BACK;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      const col = Math.round(lerp(pa[0], pb[0], s));
      const row = Math.round(lerp(pa[1], pb[1], s));
      const depth = lerp(depthA, depthB, s);
      const c = mix3(ca, cb, s);
      put(col, row, mat, depth, c[0], c[1], c[2], 0, hint);
    }
  }

  function domeNormal(ox, oy, out) {
    let nx = cam.rx * ox + cam.ux * oy - cam.fx * 0.85;
    let ny = cam.ry * ox + cam.uy * oy - cam.fy * 0.85;
    let nz = cam.rz * ox + cam.uz * oy - cam.fz * 0.85;
    const l = Math.hypot(nx, ny, nz) || 1;
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    return out;
  }

  function partOffset(x, z) {
    const dx = x - player.x, dz = z - player.z;
    const d = Math.hypot(dx, dz);
    const R = 1.2;
    if (d > R || d < 0.0001) return null;
    const push = (R - d) / R;
    return [dx / d * push * 0.6, dz / d * push * 0.6, push];
  }

  function windSway(phase, sway, h) {
    const w = F.wind;
    const s = Math.sin(F.t * 1.55 + phase) * 0.6 + Math.sin(F.t * 2.9 + phase * 1.73) * 0.26;
    return [w.x * s * sway * h * 0.085 * w.strength, w.z * s * sway * h * 0.085 * w.strength, s];
  }

  const NORMAL_TMP = [0, 0, 0];

  function drawFlower(f, idx) {
    const dx = f.x - cam.x, dz = f.z - cam.z;
    const dist = Math.hypot(dx, dz);
    if (dist > Q.flowerFar) return;
    if (Q.flowerStep > 1 && dist > 24 && ((idx | 0) % Q.flowerStep)) return;
    if (dx * cam.fx + dz * cam.fz < -2.5 && dist > 5) return;
    if (dist < 0.9) return;
    const sp = f.sp;
    const grow = f.grow === undefined ? 1 : f.grow;
    if (grow < 0.04) return;
    const h = sp.height[0] + (sp.height[1] - sp.height[0]) * ((f.phase * 997) % 1) * 0.4 + 0.2;
    const hh = h * f.scale * grow;
    const sway = windSway(f.phase + (f.x + f.z) * 0.22, f.sway, hh);
    const part = partOffset(f.x, f.z);
    const px = part ? part[0] : 0, pz = part ? part[1] : 0;
    const baseX = f.x + f.leanX * 0.4, baseZ = f.z + f.leanZ * 0.4;
    const headX = f.x + f.leanX * hh * 0.35 + sway[0] + px;
    const headZ = f.z + f.leanZ * hh * 0.35 + sway[1] + pz;
    const headY = f.y + hh;
    const midX = lerp(f.x, headX, 0.55), midZ = lerp(f.z, headZ, 0.55), midY = f.y + hh * 0.55;

    const night = F.info.night;
    const petalA = sp.setRGB[f.variant][0], petalB = sp.setRGB[f.variant][1];
    const core = sp.coreRGB[f.variant2];
    const glowAmt = clamp(sp.glow * (0.35 + night * 0.9) * 255, 0, 255);

    const fade = 1 - fogAmount(dist) * 0.75;
    // stem
    const stemLit = shade(sp.stemRGB, cam.rx, cam.ry, cam.rz, 0.9);
    const stemC = [stemLit[0] * sp.stemRGB[0] * 255 * fade, stemLit[1] * sp.stemRGB[1] * 255 * fade, stemLit[2] * sp.stemRGB[2] * 255 * fade];
    // far blooms are a coloured head only: stems and leaves are sub-cell out there
    if (dist < 42) {
      drawSegment(baseX, f.y, baseZ, midX, midY, midZ, M.STEM, stemC, stemC, dist + 0.3, dist + 0.22);
      drawSegment(midX, midY, midZ, headX, headY - sp.head * f.scale * 0.6, headZ, M.STEM, stemC, stemC, dist + 0.22, dist + 0.1);
    }

    // leaves
    const leafH = f.y + hh * 0.32;
    for (let li = 0; dist < 42 && li < sp.leaves; li++) {
      const a = f.yaw + li * 2.2 + 0.6;
      const lx = f.x + Math.cos(a) * 0.16 * f.scale + px * 0.5;
      const lz = f.z + Math.sin(a) * 0.16 * f.scale + pz * 0.5;
      const ly = leafH + li * hh * 0.09;
      const p = project(lx, ly, lz);
      if (!p) continue;
      const lc = shade(sp.stemRGB, Math.cos(a), 0.6, Math.sin(a), 1.1);
      put(Math.round(p[0]), Math.round(p[1]), M.LEAF, dist,
        lc[0] * sp.stemRGB[0] * 220 * fade, lc[1] * sp.stemRGB[1] * 260 * fade, lc[2] * sp.stemRGB[2] * 200 * fade);
    }

    // head
    const headSize = sp.head * f.scale * grow;
    const forms = sp.form;
    const blobs = [];
    if (forms === 'spike') {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        blobs.push({
          x: lerp(midX, headX, 0.75 + t * 0.32), y: lerp(midY, headY, 0.8 + t * 0.28),
          z: lerp(midZ, headZ, 0.75 + t * 0.32),
          s: headSize * (1.25 - t * 0.55), core: i === n - 1
        });
      }
    } else if (forms === 'bell') {
      blobs.push({ x: headX, y: headY - headSize * 0.6, z: headZ, s: headSize * 1.1, core: false, bell: true });
    } else if (forms === 'trumpet') {
      blobs.push({ x: headX, y: headY, z: headZ, s: headSize, core: false });
      blobs.push({ x: headX, y: headY + headSize * 0.16, z: headZ, s: headSize * 0.48, core: true, trumpet: true });
    } else if (forms === 'umbel') {
      const nU = 6;
      for (let i = 0; i < nU; i++) {
        const a = (i / nU) * TAU + f.yaw;
        blobs.push({ x: headX + Math.cos(a) * headSize * 0.85, y: headY + Math.sin(a * 2.1) * headSize * 0.14, z: headZ + Math.sin(a) * headSize * 0.85, s: headSize * 0.4, core: i === 0 });
      }
      blobs.push({ x: headX, y: headY - headSize * 0.12, z: headZ, s: headSize * 0.46, core: false });
    } else if (forms === 'orb') {
      for (let i = 0; i < 3; i++) {
        const a = f.phase + i * 2.1;
        blobs.push({ x: headX + Math.cos(a) * headSize * 0.5, y: headY + Math.sin(a * 1.3) * headSize * 0.4, z: headZ + Math.sin(a) * headSize * 0.5, s: headSize * (0.75 - i * 0.1), core: i === 0 });
      }
    } else if (forms === 'star') {
      blobs.push({ x: headX, y: headY, z: headZ, s: headSize * 1.6, core: true, flat: true });
    } else if (forms === 'rose') {
      blobs.push({ x: headX, y: headY, z: headZ, s: headSize, core: true });
    } else {
      blobs.push({ x: headX, y: headY, z: headZ, s: headSize, core: true });
    }

    for (const b of blobs) {
      const p = project(b.x, b.y, b.z);
      if (!p) continue;
      const rx = Math.max(0.5, (b.s / p[2]) * F.kx * (forms === 'spike' ? 0.7 : 1) * (b.flat ? 1.35 : 1));
      const ry = Math.max(0.5, (b.s / p[2]) * F.ky * (forms === 'spike' ? 0.95 : 0.8) * (b.bell ? 1.25 : 1) * (b.flat ? 0.65 : 1));
      const irx = Math.ceil(rx), iry = Math.ceil(ry);
      const depthBase = dist - 0.05;
      for (let oy = -iry; oy <= iry; oy++) {
        for (let ox = -irx; ox <= irx; ox++) {
          const nx = ox / (rx + 0.35), ny = oy / (ry + 0.35);
          const dd = nx * nx + ny * ny;
          if (dd > 1) continue;
          const rim = Math.sqrt(dd);
          const nrm = domeNormal(nx, -ny, NORMAL_TMP);
          let col3 = mix3(core, petalA, clamp(rim * 1.25, 0, 1));
          if (rim < 0.6) col3 = mix3(col3, petalB, (0.6 - rim) * 0.8);
          if (b.trumpet) col3 = core;
          const lit = shade(col3, nrm[0], nrm[1], nrm[2], b.core ? 1.12 : 1.0);
          const edgeFade = 1 - smoothstep(0.65, 1.0, rim) * 0.4;
          const glowHere = b.core ? glowAmt : glowAmt * 0.55;
          const coreCut = b.trumpet ? 0.85 : 0.4;
          put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, b.core && rim < coreCut ? M.CORE : M.PETAL, depthBase + rim * 0.12,
            lit[0] * col3[0] * 255 * edgeFade * fade, lit[1] * col3[1] * 255 * edgeFade * fade, lit[2] * col3[2] * 255 * edgeFade * fade, glowHere);
        }
      }
      // petals radiating beyond the main disc for daisy-like heads
      if (forms === 'disc' && sp.petals >= 8 && p[2] < 26) {
        const nP = Math.min(16, sp.petals);
        for (let i = 0; i < nP; i++) {
          const a = (i / nP) * TAU + f.yaw;
          const ex = Math.cos(a) * rx * 1.55, ey = Math.sin(a) * ry * 1.55;
          const col = Math.round(p[0] + ex), row = Math.round(p[1] + ey);
          const tip = mix3(petalA, petalB, 0.6);
          const lit = shade(tip, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.5, 1.05);
          put(col, row, M.PETAL, depthBase + 0.2,
            lit[0] * tip[0] * 255 * fade, lit[1] * tip[1] * 255 * fade, lit[2] * tip[2] * 255 * fade, glowAmt * 0.7);
        }
      }
    }
  }

  function drawGrass() {
    const w = F.wind;
    for (let gi = 0; gi < world.grass.length; gi++) {
      const g = world.grass[gi];
      const dx = g.x - cam.x, dz = g.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.6) continue;
      if (dist > Q.grassFar + (g.reed ? 8 : 0)) continue;
      if (Q.grassStep > 1 && dist > 26 && (gi % Q.grassStep)) continue;
      if (dx * cam.fx + dz * cam.fz < -2 && dist > 4) continue;
      const part = partOffset(g.x, g.z);
      const baseP = project(g.x, g.y, g.z);
      if (!baseP) continue;
      const maxBlades = dist > 34 ? Math.min(2, g.blades.length)
        : dist > 22 ? Math.min(Q.grassBlades, g.blades.length) : g.blades.length;
      for (let bi = 0; bi < maxBlades; bi++) {
        const b = g.blades[bi];
        const phase = g.phase + b.phase + (g.x + g.z) * 0.18;
        const s = Math.sin(F.t * 1.7 + phase) * 0.55 + Math.sin(F.t * 3.3 + phase * 1.6) * 0.28;
        const windAmt = s * w.strength * 0.3;
        const pushX = part ? part[0] * (0.4 + b.h * 0.2) : 0;
        const pushZ = part ? part[1] * (0.4 + b.h * 0.2) : 0;
        const tipX = g.x + b.dx + b.lean * 0.35 * b.h + w.x * windAmt * b.h + pushX;
        const tipZ = g.z + b.dz + b.lean * 0.2 * b.h + w.z * windAmt * b.h + pushZ;
        const tipY = g.y + b.h * (1 - Math.abs(windAmt) * 0.06);
        const baseC = g.reed ? [0.20, 0.44, 0.25] : [0.16, 0.38, 0.17];
        const tipC = g.reed ? [0.48, 0.72, 0.36] : [0.42, 0.68, 0.26];
        const lit = shade(mix3(baseC, tipC, 0.6), cam.rx, 0.6, cam.rz, 1);
        const gfade = 1 - fogAmount(dist) * 0.7;
        const ca = [lit[0] * baseC[0] * 255 * gfade, lit[1] * baseC[1] * 255 * gfade, lit[2] * baseC[2] * 255 * gfade];
        const cb = [lit[0] * tipC[0] * 255 * gfade, lit[1] * tipC[1] * 255 * gfade, lit[2] * tipC[2] * 255 * gfade];
        drawSegment(g.x + b.dx, g.y, g.z + b.dz, tipX, tipY, tipZ, M.GRASS, ca, cb, dist, dist - 0.05);
        if (b.tip && dist < 20) {
          const tp = project(tipX, tipY, tipZ);
          if (tp) put(Math.round(tp[0]), Math.round(tp[1]) - 1, M.GRASS, dist - 0.1, 220 * lit[0], 190 * lit[1], 90 * lit[2]);
        }
      }
    }
  }

  function drawTrees() {
    const t = F.t;
    const w = F.wind;
    for (let ti = 0; ti < world.trees.length; ti++) {
      const tr = world.trees[ti];
      const dx = tr.x - cam.x, dz = tr.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.treeFar) continue;
      const T = TREE_TYPES[tr.type];
      const fade = 1 - fogAmount(dist) * 0.62;
      const trunkTop = tr.height * 0.66;
      const sway = Math.sin(t * 0.8 + tr.phase + (tr.x + tr.z) * 0.04) * 0.06 * w.strength;
      const bx = tr.x, bz = tr.z, by = tr.y - 0.2;
      const tx = tr.x + tr.leanX * 0.3 + sway * trunkTop, tz = tr.z + tr.leanZ * 0.3 + sway * trunkTop * 0.4;
      const ty = tr.y + trunkTop;
      const p0 = project(bx, by, bz), p1 = project(tx, ty, tz);
      if (!p0 || !p1) continue;
      const trunkCol = shade(T.trunkRGB, cam.rx, cam.ry, cam.rz, 0.9);
      const steps = Math.min(40, Math.max(2, Math.ceil(Math.abs(p1[1] - p0[1]))));
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const wx = lerp(bx, tx, s), wy = lerp(by, ty, s), wz = lerp(bz, tz, s);
        const rad = (tr.trunkR * (1 - s * 0.62)) / Math.max(1, dist) * F.kx;
        const rr = Math.min(3, Math.max(0, Math.round(rad)));
        const col = Math.round(lerp(p0[0], p1[0], s)), row = Math.round(lerp(p0[1], p1[1], s));
        const hi = s < 0.4 ? T.trunkHiRGB : T.trunkRGB;
        for (let ox = -rr; ox <= rr; ox++) {
          const sh = 1 - Math.abs(ox) / (rr + 1) * 0.45;
          put(col + ox, row, M.WOOD, dist,
            trunkCol[0] * hi[0] * 255 * sh * fade, trunkCol[1] * hi[1] * 255 * sh * fade, trunkCol[2] * hi[2] * 255 * sh * fade, 0, ox < 0 ? HINT_SLASH : HINT_PIPE);
        }
      }
      // branches
      for (const br of tr.branches) {
        const ex = tr.x + br.x1, ez = tr.z + br.z1, ey = tr.y + br.y1;
        const pA = project(tr.x, tr.y + br.y0, tr.z), pB = project(ex, ey, ez);
        if (!pA || !pB) continue;
        const steps2 = Math.min(30, Math.max(2, Math.ceil(Math.hypot(pB[0] - pA[0], pB[1] - pA[1]))));
        for (let i = 0; i <= steps2; i++) {
          const s = i / steps2;
          const c = shade(T.trunkRGB, 0.4, 0.8, 0.3, 0.9);
          put(Math.round(lerp(pA[0], pB[0], s)), Math.round(lerp(pA[1], pB[1], s)), M.WOOD, dist + 0.4,
            c[0] * T.trunkRGB[0] * 230 * fade, c[1] * T.trunkRGB[1] * 230 * fade, c[2] * T.trunkRGB[2] * 230 * fade, 0, s < 0.5 ? HINT_BACK : HINT_SLASH);
        }
      }
      // roots
      if (dist < 45) {
        for (let ri = 0; ri < 3; ri++) {
          const a = tr.phase + ri * 2.1;
          const ex = tr.x + Math.cos(a) * (tr.trunkR + 1.1), ez = tr.z + Math.sin(a) * (tr.trunkR + 1.1);
          const pA = project(tr.x, tr.y + 0.5, tr.z), pB = project(ex, sampleHeight(ex, ez), ez);
          if (!pA || !pB) continue;
          const steps = Math.max(2, Math.ceil(Math.hypot(pB[0] - pA[0], pB[1] - pA[1])));
          const rc = shade(T.trunkRGB, 0.4, 0.6, 0.3, 0.85);
          for (let s = 0; s <= steps; s++) {
            const tt = s / steps;
            put(Math.round(lerp(pA[0], pB[0], tt)), Math.round(lerp(pA[1], pB[1], tt)), M.WOOD, dist + 0.15,
              rc[0] * T.trunkRGB[0] * 190 * fade, rc[1] * T.trunkRGB[1] * 190 * fade, rc[2] * T.trunkRGB[2] * 190 * fade, 0, HINT_BACK);
          }
        }
      }
      // crown
      const night = F.info.night;
      const crownGlow = (T === TREE_TYPES.blossom ? 20 : 0) + night * 6;
      const cap = dist > 42 ? 1 : Q.leafCap;
      for (let li = 0; li < tr.leaves.length; li++) {
        const lf = tr.leaves[li];
        const lsway = Math.sin(t * 1.2 + lf.phase + tr.phase) * 0.05 * w.strength;
        const wx = tr.x + lf.x + lsway, wy = tr.y + lf.y, wz = tr.z + lf.z + lsway * 0.6;
        const p = project(wx, wy, wz);
        if (!p) continue;
        const size = (lf.s / p[2]) * F.kx;
        const ir = Math.min(cap, Math.max(0, Math.round(size)));
        const col3 = T.leafRGB[lf.ci];
        const nrm = domeNormal(lf.x / (tr.spread + 0.01), 0.4 + lf.y / (tr.height + 0.01) * 0.4, NORMAL_TMP);
        const lit = shade(col3, nrm[0], nrm[1], nrm[2], lf.jitter);
        const tall = clamp((lf.y - tr.height * 0.48) / Math.max(1, tr.height * 0.5), 0, 1);
        for (let oy = -ir; oy <= ir; oy++) {
          for (let ox = -ir; ox <= ir; ox++) {
            const d2 = ox * ox + oy * oy;
            if (d2 > ir * ir + ir) continue;
            // ragged rim and a few holes: a canopy, not a green rectangle
            const edge = Math.sqrt(d2) / (ir + 0.7);
            if (edge > 0.62 && hash2(li * 29 + ox * 5, oy * 17 + ti) < (edge - 0.62) * 1.1) continue;
            if (ir >= 2 && hash2(li * 17 + ox * 3, oy * 11 + ti) < 0.06) continue;
            const sh = (0.72 + hash2(li * 7 + ox, oy * 13 + ti) * 0.52) * (0.80 + tall * 0.34 - oy * 0.035 / Math.max(1, ir));
            put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.LEAF, dist + 0.6 + oy * 0.01,
              lit[0] * col3[0] * 255 * sh * fade, lit[1] * col3[1] * 255 * sh * fade, lit[2] * col3[2] * 255 * sh * fade, crownGlow);
          }
        }
      }
      // amber berries tucked into elder crowns
      if (tr.berries && dist < 48) {
        for (const be of tr.berries) {
          const bp = project(tr.x + be.x, tr.y + be.y, tr.z + be.z);
          if (!bp) continue;
          const bc = [0.95, 0.55, 0.16];
          const bl = shade(bc, 0.4, 0.8, 0.3, 1.2);
          put(Math.round(bp[0]), Math.round(bp[1]), M.CORE, dist + 0.3,
            bl[0] * bc[0] * 255 * fade, bl[1] * bc[1] * 255 * fade, bl[2] * bc[2] * 255 * fade, 6);
        }
      }
    }
  }

  function drawBushes() {
    const w = F.wind;
    for (const b of world.bushes) {
      const dx = b.x - cam.x, dz = b.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.bushFar) continue;
      if (dx * cam.fx + dz * cam.fz < -2 && dist > 5) continue;
      const T = TREE_TYPES[b.type];
      for (let i = 0; i < b.leaves.length; i++) {
        const lf = b.leaves[i];
        const sway = Math.sin(F.t * 1.5 + b.phase + i) * 0.03 * w.strength;
        const p = project(b.x + lf.dx + sway, b.y + lf.dy, b.z + lf.dz + sway);
        if (!p) continue;
        const ir = Math.min(2, Math.round((lf.s / p[2]) * F.kx));
        const col3 = T.leafRGB[lf.ci];
        const lit = shade(col3, cam.rx * 0.5, 0.7, cam.rz * 0.5, lf.jitter);
        for (let oy = -ir; oy <= ir; oy++) for (let ox = -ir; ox <= ir; ox++) {
          if (ox * ox + oy * oy > ir * ir + ir) continue;
          const sh = 0.75 + hash2(i + ox, oy) * 0.4;
          put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.LEAF, dist + 0.3,
            lit[0] * col3[0] * 255 * sh, lit[1] * col3[1] * 255 * sh, lit[2] * col3[2] * 255 * sh);
        }
      }
    }
  }

  function drawRocks() {
    for (const r of world.rocks) {
      const dx = r.x - cam.x, dz = r.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.rockFar) continue;
      if (dx * cam.fx + dz * cam.fz < -2 && dist > 5) continue;
      for (let i = 0; i < r.pts.length; i++) {
        const pt = r.pts[i];
        const p = project(r.x + pt.dx, r.y + pt.dy, r.z + pt.dz);
        if (!p) continue;
        const ir = Math.min(3, Math.max(0, Math.round((pt.s / p[2]) * F.kx)));
        const base = pt.moss ? [0.18, 0.32, 0.16] : [0.34, 0.35, 0.32];
        const lit = shade(base, 0.3, 0.8, 0.4, pt.shade + 0.4);
        for (let oy = -ir; oy <= ir; oy++) for (let ox = -ir; ox <= ir; ox++) {
          if (ox * ox + oy * oy > ir * ir + ir) continue;
          const sh = 0.7 + hash2(i * 5 + ox, oy * 3) * 0.5;
          put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.STONE, dist + 0.2,
            lit[0] * base[0] * 255 * sh * 1.5, lit[1] * base[1] * 255 * sh * 1.5, lit[2] * base[2] * 255 * sh * 1.5);
        }
      }
    }
  }

  function drawLanterns() {
    const night = F.info.night;
    for (const l of world.lanterns) {
      const dx = l.x - cam.x, dz = l.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.lampFar) continue;
      const p0 = project(l.x, l.y, l.z);
      const p1 = project(l.x, l.y + l.h, l.z);
      if (!p0 || !p1) continue;
      const woodC = shade([0.32, 0.26, 0.2], cam.rx, cam.ry, cam.rz, 1);
      const steps = Math.max(2, Math.ceil(Math.abs(p1[1] - p0[1])));
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        put(Math.round(lerp(p0[0], p1[0], s)), Math.round(lerp(p0[1], p1[1], s)), M.WOOD, dist,
          woodC[0] * 90, woodC[1] * 72, woodC[2] * 55, 0, HINT_PIPE);
      }
      const flick = 0.75 + 0.25 * Math.sin(F.t * 6 + l.phase) * Math.sin(F.t * 2.3 + l.phase * 2);
      const warm = [1.0, 0.78, 0.42];
      const bulbGlow = (0.25 + night * 0.9) * flick * 255;
      splatDisc(p1[0], p1[1] - 1, Math.max(1, Math.min(2.5, 2.2 / Math.sqrt(Math.max(1, dist * 0.15)))), M.GLOW, warm, dist - 0.2, bulbGlow);
      if (night > 0.15) {
        for (let k = 0; k < 5; k++) {
          const a = hash2(k, l.x | 0) * TAU + F.t * 0.2;
          const rr = 1 + hash2(k, l.z | 0) * 3;
          const px = p1[0] + Math.cos(a) * rr, py = p1[1] - 1 + Math.sin(a) * rr * 0.6;
          put(Math.round(px), Math.round(py), M.GLOW, dist - 0.3, 180 * night * flick, 140 * night * flick, 70 * night * flick, 90 * night);
        }
      }
    }
  }

  function drawArch() {
    for (const a of world.arches) {
      const dx = a.x - cam.x, dz = a.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.archFar) continue;
      const rightX = Math.cos(a.yaw), rightZ = Math.sin(a.yaw);
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const ang = Math.PI * s;
        const u = Math.cos(ang) * a.w, v = Math.sin(ang) * a.h;
        const wx = a.x + rightX * u, wz = a.z + rightZ * u, wy = sampleHeight(wx, wz) + v;
        const p = project(wx, wy, wz);
        if (!p) continue;
        const col3 = mix3(a.color, a.accent, hash2(i, 7) * 0.55);
        const lit = shade(col3, cam.rx * 0.5, 0.5, cam.rz * 0.5, 1.1);
        const ir = p[2] < 12 ? 1 : 0;
        for (let oy = -ir; oy <= ir; oy++) for (let ox = -ir; ox <= ir; ox++) {
          put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.PETAL, dist,
            lit[0] * col3[0] * 255, lit[1] * col3[1] * 255, lit[2] * col3[2] * 255, 8);
        }
        if (i % 3 === 0) {
          const pv = project(wx + rightZ * 0.12, wy - 0.2, wz - rightX * 0.12);
          if (pv) {
            const lc = shade([0.14, 0.34, 0.18], 0.4, 0.6, 0.3, 1);
            put(Math.round(pv[0]), Math.round(pv[1]), M.LEAF, dist + 0.1, lc[0] * 40, lc[1] * 110, lc[2] * 55);
          }
        }
      }
    }
  }

  function drawWaterPlants() {
    const info = F.info;
    for (const pad of (world.pads || [])) {
      const dx = pad.x - cam.x, dz = pad.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.waterFar) continue;
      let pond = null;
      for (const p of PONDS) if (Math.hypot(pad.x - p.x, pad.z - p.z) < p.r * 1.2) pond = p;
      if (!pond) continue;
      const bob = Math.sin(F.t * 1.2 + pad.phase) * 0.015;
      const p = project(pad.x, pond.level + 0.015 + bob, pad.z);
      if (!p) continue;
      const rx = Math.max(0.5, (pad.r / p[2]) * F.kx);
      const ry = Math.max(0.3, (pad.r * 0.45 / p[2]) * F.ky);
      const col3 = [0.20, 0.38, 0.22];
      const lit = shade(col3, 0.2, 0.95, 0.2, 1);
      for (let oy = -Math.ceil(ry); oy <= Math.ceil(ry); oy++) for (let ox = -Math.ceil(rx); ox <= Math.ceil(rx); ox++) {
        const nx = ox / (rx + 0.4), ny = oy / (ry + 0.4);
        if (nx * nx + ny * ny > 1 || (nx < -0.1 && Math.abs(ny) < 0.28)) continue;
        put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.PAD, dist,
          lit[0] * col3[0] * 255, lit[1] * col3[1] * 255, lit[2] * col3[2] * 255);
      }
    }
    for (const lo of (world.lotuses || [])) {
      const dx = lo.x - cam.x, dz = lo.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Q.waterFar * 0.7) continue;
      let pond = null;
      for (const p of PONDS) if (Math.hypot(lo.x - p.x, lo.z - p.z) < p.r * 1.2) pond = p;
      if (!pond) continue;
      const p = project(lo.x, pond.level + 0.16, lo.z);
      if (!p) continue;
      const glow = 40 * info.night;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > 1) continue;
        const col3 = mix3([1, 0.55, 0.75], [1, 0.9, 0.85], hash2(ox + 5, oy + 9));
        const lit = shade(col3, 0.5, 0.6, 0.4, 1.1);
        put(Math.round(p[0]) + ox, Math.round(p[1]) + oy, M.LOTUS, dist,
          lit[0] * col3[0] * 255, lit[1] * col3[1] * 255, lit[2] * col3[2] * 255, glow);
      }
    }
  }

  function drawCritters() {
    const t = F.t;
    const info = F.info;
    const night = info.night;
    // butterflies
    if (night < 0.7) {
      const bVis = 1 - night * 0.8;
      const scatter = smoothstep(1.0, 1.35, F.wind.strength);
      let bi = 0;
      for (const b of world.butterflies) {
        if (Q.bugFar < 30 && ((bi++) & 1)) continue;
        const ang = (t * b.speed + b.phase) * (1 + scatter * 0.6);
        const x = b.hx + Math.cos(ang) * b.r, z = b.hz + Math.sin(ang * 0.8 + 1.3) * b.r * 0.7;
        const y = sampleHeight(x, z) + b.yOff + Math.sin(t * 1.7 + b.phase) * 0.28 + scatter * Math.sin(t * 6 + b.phase) * 0.5;
        const dx = x - cam.x, dz = z - cam.z;
        const dist = Math.hypot(dx, dz);
        if (dist > Q.bugFar) continue;
        const p = project(x, y, z);
        if (!p) continue;
        const flap = Math.sin(t * b.flap + b.phase);
        const wing = Math.max(1, Math.round(0.6 + Math.abs(flap) * 1.2));
        const col3 = b.col;
        const lit = shade(col3, 0.4, 0.6, 0.3, 1.3);
        const rr = lit[0] * col3[0] * 255 * bVis, gg = lit[1] * col3[1] * 255 * bVis, bb = lit[2] * col3[2] * 255 * bVis;
        put(Math.round(p[0]), Math.round(p[1]), M.BUG, dist, rr, gg, bb, 20);
        put(Math.round(p[0]) - wing, Math.round(p[1]) - (flap > 0 ? 1 : 0), M.BUG, dist + 0.05, rr * 0.75, gg * 0.75, bb * 0.75, 10);
        put(Math.round(p[0]) + wing, Math.round(p[1]) - (flap > 0 ? 1 : 0), M.BUG, dist + 0.05, rr * 0.75, gg * 0.75, bb * 0.75, 10);
      }
    }
    // dragonflies
    for (const d of (world.dragonflies || [])) {
      if (night > 0.8) continue;
      const ang = t * d.speed + d.phase;
      const x = d.p.x + Math.cos(ang) * d.r, z = d.p.z + Math.sin(ang * 0.9) * d.r * 0.6;
      const y = sampleHeight(x, z) + d.yOff + Math.sin(t * 3 + d.phase) * 0.12;
      const dist = Math.hypot(x - cam.x, z - cam.z);
      if (dist > Q.bugFar) continue;
      const p = project(x, y, z);
      if (!p) continue;
      const col3 = [0.5, 0.9, 1.0];
      const lit = shade(col3, 0.5, 0.7, 0.3, 1.2);
      put(Math.round(p[0]), Math.round(p[1]), M.BUG, dist, lit[0] * 120, lit[1] * 220, lit[2] * 240, 15);
      const wing = Math.sin(t * 22 + d.phase) > 0 ? 1 : 0;
      put(Math.round(p[0]) - 1, Math.round(p[1]) - wing, M.BUG, dist + 0.05, lit[0] * 90, lit[1] * 170, lit[2] * 190);
      put(Math.round(p[0]) + 1, Math.round(p[1]) - wing, M.BUG, dist + 0.05, lit[0] * 90, lit[1] * 170, lit[2] * 190);
    }
    // fireflies
    const fVis = 0.15 + night * 0.95;
    for (const f of world.fireflies) {
      if (f.nightOnly && night < 0.35) continue;
      const ang = t * f.speed + f.phase;
      const x = f.hx + Math.cos(ang) * f.r, z = f.hz + Math.sin(ang * 1.3 + 0.7) * f.r;
      const y = sampleHeight(x, z) + f.yOff + Math.sin(t * 0.9 + f.phase * 2) * 0.4;
      const dist = Math.hypot(x - cam.x, z - cam.z);
      if (dist > Q.fireflyFar) continue;
      const blink = Math.max(0, Math.sin(t * f.blink + f.phase * 3));
      const p = project(x, y, z);
      if (!p) continue;
      const a = 0.16 + blink * 0.92 * fVis;
      const hue = f.hue;
      put(Math.round(p[0]), Math.round(p[1]), M.GLOW, dist, hue[0] * 255 * a, hue[1] * 255 * a, hue[2] * 255 * a, 240 * a);
      if (blink > 0.35 && dist < 30) {
        put(Math.round(p[0]) + 1, Math.round(p[1]), M.GLOW, dist + 0.1, hue[0] * 150 * a, hue[1] * 190 * a, hue[2] * 80 * a, 110 * a);
        put(Math.round(p[0]) - 1, Math.round(p[1]) + 1, M.SPARK, dist + 0.2, hue[0] * 90 * a, hue[1] * 120 * a, hue[2] * 50 * a, 40 * a);
      }
    }
    // a local drift of motes, so the near meadow glitters even where the swarms are thin
    if (night > 0.35) {
      const cell = 5;
      const gx0 = Math.floor(cam.x / cell), gz0 = Math.floor(cam.z / cell);
      for (let gz = -2; gz <= 2; gz++) {
        for (let gx = -2; gx <= 2; gx++) {
          const h = hash2(gx0 + gx * 7 + 13, gz0 + gz * 11 + 5);
          if (h < 0.42) continue;
          const hx = (gx0 + gx) * cell + hash2(gx0 + gx, gz0 + gz) * cell;
          const hz = (gz0 + gz) * cell + hash2(gx0 + gx + 9, gz0 + gz + 3) * cell;
          const x = hx + Math.sin(t * (0.22 + h * 0.3) + h * 9) * 1.1;
          const z = hz + Math.cos(t * (0.18 + h * 0.24) + h * 7) * 1.1;
          const dist = Math.hypot(x - cam.x, z - cam.z);
          if (dist < 1.2 || dist > 15) continue;
          const y = sampleHeight(x, z) + 0.55 + (h * 53 % 1) * 1.5 + Math.sin(t * 0.7 + h * 12) * 0.3;
          const p = project(x, y, z);
          if (!p) continue;
          const bl = Math.max(0, Math.sin(t * (0.8 + h * 1.4) + h * 30));
          const a = (0.10 + bl * 0.90) * (1 - dist / 17) * clamp(night * 1.3, 0, 1);
          const warm = h > 0.7;
          const hue = warm ? [0.92, 1, 0.55] : [0.55, 0.95, 0.8];
          put(Math.round(p[0]), Math.round(p[1]), M.GLOW, dist, hue[0] * 255 * a, hue[1] * 255 * a, hue[2] * 255 * a, 260 * a);
          if (bl > 0.5) put(Math.round(p[0]) + 1, Math.round(p[1]) + 1, M.SPARK, dist + 0.1, hue[0] * 90 * a, hue[1] * 110 * a, hue[2] * 60 * a, 60 * a);
        }
      }
    }
  }

  function drawAir() {
    const t = F.t;
    const w = F.wind;
    for (let pi = 0; pi < world.pollen.length; pi += Q.airStride) {
      const p = world.pollen[pi];
      const drift = Math.sin(t * p.drift + p.phase) * 2.2 + w.x * t * 0.25;
      const x = cam.x + p.ox + drift * 0.4, z = cam.z + p.oz + Math.cos(t * p.drift * 0.8 + p.phase) * 2;
      const y = cam.y + p.oy + Math.sin(t * p.drift * 1.3 + p.phase) * 0.8;
      const pt = project(x, y, z);
      if (!pt || pt[2] > 20) continue;
      const a = clamp(1 - pt[2] / 20, 0, 1) * 0.7;
      const col = p.warm ? [1, 0.92, 0.68] : [0.8, 0.95, 0.9];
      put(Math.round(pt[0]), Math.round(pt[1]), M.SPARK, pt[2], col[0] * 200 * a, col[1] * 200 * a, col[2] * 190 * a, 30 * a);
    }
    for (let pei = 0; pei < world.petals.length; pei += Q.airStride) {
      const pe = world.petals[pei];
      const fall = (t * pe.vy + pe.phase) % 7;
      const y = cam.y + pe.oy - fall + 2.5;
      const x = cam.x + pe.ox + Math.sin(t * 0.7 + pe.phase) * 1.6;
      const z = cam.z + pe.oz + Math.cos(t * 0.5 + pe.phase * 2) * 1.2;
      const gy = sampleHeight(x, z);
      if (y < gy + 0.05) continue;
      const pt = project(x, y, z);
      if (!pt || pt[2] > 24) continue;
      const a = clamp(1 - pt[2] / 24, 0, 1);
      const col = pe.col;
      const lit = shade(col, 0.4, 0.8, 0.3, 1);
      put(Math.round(pt[0]), Math.round(pt[1]), M.PETAL, pt[2], lit[0] * col[0] * 220 * a, lit[1] * col[1] * 220 * a, lit[2] * col[2] * 220 * a, 8);
    }
  }

  function drawProps() {
    const t = F.t;
    for (let pi = 0; pi < world.props.length; pi++) {
      const p = world.props[pi];
      const dx = p.x - cam.x, dz = p.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > (p.kind === 'log' ? Q.propFar + 12 : Q.propFar)) continue;
      if (dx * cam.fx + dz * cam.fz < -2 && dist > 4) continue;
      const fade = 1 - fogAmount(dist) * 0.7;
      if (p.kind === 'mushroom') {
        const capY = p.y + 0.15 * p.size;
        const bp = project(p.x, p.y, p.z), tp = project(p.x, capY, p.z);
        if (!bp || !tp) continue;
        const rows = Math.max(1, Math.round(bp[1] - tp[1]));
        for (let k = 0; k <= rows; k++) {
          const s = k / rows;
          put(Math.round(lerp(bp[0], tp[0], s)), Math.round(lerp(bp[1], tp[1], s)), M.STEM, dist - s * 0.02,
            225 * fade, 210 * fade, 185 * fade);
        }
        const cap = p.capRGB;
        const lit = shade(cap, 0.3, 0.9, 0.2, 1.1);
        const cr = Math.max(0, Math.min(2, Math.round((0.08 * p.size / dist) * F.kx)));
        for (let oy = 0; oy <= 1; oy++) for (let ox = -cr; ox <= cr; ox++) {
          if (oy === 1 && Math.abs(ox) === cr) continue;
          const spot = hash2(pi * 7 + ox, oy) > 0.82;
          const c = spot ? [0.96, 0.93, 0.85] : cap;
          put(Math.round(tp[0]) + ox, Math.round(tp[1]) + oy, M.PETAL, dist - 0.08,
            c[0] * 255 * lit[0] * fade, c[1] * 255 * lit[1] * fade, c[2] * 255 * lit[2] * fade, spot ? 0 : 5);
        }
      } else if (p.kind === 'fern') {
        const fronds = 5;
        const len = 0.3 * p.size;
        for (let fi = 0; fi < fronds; fi++) {
          const a = p.rot + fi * 1.256;
          const sway = Math.sin(t * 1.5 + p.phase + fi * 0.9) * 0.035 * F.wind.strength;
          for (let s = 1; s <= 5; s++) {
            const tt = s / 5;
            const rr = len * tt;
            const wx = p.x + Math.cos(a) * rr + sway * tt;
            const wz = p.z + Math.sin(a) * rr;
            const wy = p.y + 0.05 + tt * len * 1.15 - tt * tt * len * 0.55;
            const pt = project(wx, wy, wz);
            if (!pt) continue;
            const st = 0.3 + tt * 0.7;
            const lit = shade([0.16, 0.4, 0.18], Math.cos(a) * 0.5, 0.75, Math.sin(a) * 0.5, 1);
            put(Math.round(pt[0]), Math.round(pt[1]), M.LEAF, dist - tt * 0.05,
              lit[0] * 46 * st * fade, lit[1] * 132 * st * fade, lit[2] * 60 * st * fade);
            if (s % 2 === 0) {
              const sx = Math.cos(a) > 0 ? 1 : -1;
              put(Math.round(pt[0]) + sx, Math.round(pt[1]), M.LEAF, dist - tt * 0.05,
                lit[0] * 32 * st * fade, lit[1] * 96 * st * fade, lit[2] * 44 * st * fade);
            }
          }
        }
      } else if (p.kind === 'clover') {
        const c = project(p.x, p.y + 0.02, p.z);
        if (!c) continue;
        const lit = shade([0.18, 0.44, 0.2], 0.3, 0.9, 0.2, 1);
        for (let k = 0; k < 4; k++) {
          const a = p.rot + k * 1.571;
          put(Math.round(c[0] + Math.cos(a) * 0.9), Math.round(c[1] + Math.sin(a) * 0.5), M.GRASS, dist - 0.03,
            lit[0] * 70 * fade, lit[1] * 170 * fade, lit[2] * 80 * fade);
        }
      } else if (p.kind === 'pebble') {
        const c = project(p.x, p.y + 0.02, p.z);
        if (!c) continue;
        const lit = shade([0.4, 0.4, 0.36], 0.3, 0.9, 0.2, 1);
        put(Math.round(c[0]), Math.round(c[1]), M.STONE, dist - 0.03, lit[0] * 110 * fade, lit[1] * 110 * fade, lit[2] * 100 * fade);
        put(Math.round(c[0]) + 1, Math.round(c[1]), M.STONE, dist - 0.03, lit[0] * 80 * fade, lit[1] * 80 * fade, lit[2] * 74 * fade);
      } else if (p.kind === 'cattail') {
        const topY = p.y + p.h;
        const sway = Math.sin(t * 1.15 + p.phase) * 0.05 * F.wind.strength;
        const bp = project(p.x, p.y, p.z), tp = project(p.x + sway, topY, p.z);
        if (!bp || !tp) continue;
        const stalkC = [0.30, 0.44, 0.20];
        const sl = shade(stalkC, cam.rx, 0.7, cam.rz, 1);
        drawSegment(p.x, p.y, p.z, p.x + sway, topY, p.z, M.GRASS,
          [sl[0] * stalkC[0] * 235 * fade, sl[1] * stalkC[1] * 235 * fade, sl[2] * stalkC[2] * 235 * fade],
          [sl[0] * stalkC[0] * 260 * fade, sl[1] * stalkC[1] * 260 * fade, sl[2] * stalkC[2] * 260 * fade],
          dist - 0.06, dist - 0.1);
        // the brown sausage head
        const headC = [0.38, 0.25, 0.13];
        const hl = shade(headC, 0.3, 0.8, 0.3, 1.1);
        const hp = project(p.x + sway * 1.2, topY + p.headL * 0.4, p.z);
        if (hp) {
          for (let oy = 0; oy <= 2; oy++) {
            put(Math.round(hp[0]), Math.round(hp[1]) - oy, M.STONE, dist - 0.12,
              hl[0] * headC[0] * 255 * fade * (1 - oy * 0.12), hl[1] * headC[1] * 255 * fade * (1 - oy * 0.12), hl[2] * headC[2] * 255 * fade * (1 - oy * 0.12));
          }
        }
      } else if (p.kind === 'log') {
        const ex = p.x + Math.cos(p.ang) * p.len, ez = p.z + Math.sin(p.ang) * p.len;
        const pA = project(p.x, p.y + 0.12 * p.size, p.z), pB = project(ex, sampleHeight(ex, ez) + 0.12 * p.size, ez);
        if (!pA || !pB) continue;
        const lit = shade([0.34, 0.26, 0.17], 0.4, 0.8, 0.3, 1);
        const steps = Math.max(2, Math.ceil(Math.hypot(pB[0] - pA[0], pB[1] - pA[1])));
        for (let s = 0; s <= steps; s++) {
          const tt = s / steps;
          const col = Math.round(lerp(pA[0], pB[0], tt)), row = Math.round(lerp(pA[1], pB[1], tt));
          put(col, row, M.WOOD, dist - 0.1, lit[0] * 150 * fade, lit[1] * 112 * fade, lit[2] * 74 * fade, 0, HINT_BACK);
          put(col, row + 1, M.WOOD, dist - 0.08, lit[0] * 96 * fade, lit[1] * 72 * fade, lit[2] * 48 * fade);
          if (hash2(s, pi) > 0.7) put(col, row - 1, M.LEAF, dist - 0.12, 20 * fade, 60 * fade, 30 * fade);
        }
      }
    }
  }

  function drawBees() {
    if (F.info.night > 0.6) return;
    const t = F.t;
    for (const b of world.bees) {
      const dx = b.hx - cam.x, dz = b.hz - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > Math.min(26, Q.bugFar)) continue;
      const ang = t * b.speed + b.phase;
      const x = b.hx + Math.cos(ang) * b.r + Math.sin(t * 7 + b.phase) * 0.15;
      const z = b.hz + Math.sin(ang * 1.3) * b.r;
      const y = sampleHeight(x, z) + b.yOff + Math.sin(t * 3.7 + b.phase) * 0.2;
      const p = project(x, y, z);
      if (!p) continue;
      const flap = Math.sin(t * 34 + b.phase) > 0;
      put(Math.round(p[0]), Math.round(p[1]), M.BUG, dist, 230, 185, 55, 10);
      if (flap) put(Math.round(p[0]) + 1, Math.round(p[1]) - 1, M.BUG, dist + 0.05, 210, 210, 190);
    }
  }

  function drawBirds() {
    if (F.info.day < 0.3) return;
    const t = F.t;
    for (const b of world.birds) {
      const ang = t * b.speed + b.phase;
      const x = Math.cos(ang) * b.r, z = Math.sin(ang) * b.r;
      const y = b.y + Math.sin(t * 0.6 + b.phase) * 1.6;
      const p = project(x, y, z);
      if (!p || p[2] > 95) continue;
      const flap = Math.sin(t * 6 + b.phase) > 0;
      const a = clamp(1 - p[2] / 95, 0, 1) * 0.9;
      put(Math.round(p[0]), Math.round(p[1]), M.BUG, p[2], 150 * a, 165 * a, 180 * a);
      put(Math.round(p[0]) - 1, Math.round(p[1]) - (flap ? 1 : 0), M.BUG, p[2], 120 * a, 135 * a, 150 * a);
      put(Math.round(p[0]) + 1, Math.round(p[1]) - (flap ? 1 : 0), M.BUG, p[2], 120 * a, 135 * a, 150 * a);
    }
  }

  function drawKoi() {
    const t = F.t;
    for (const k of world.koi) {
      const p0 = k.pond;
      const dist = Math.hypot(p0.x - cam.x, p0.z - cam.z);
      if (dist > Math.min(42, Q.waterFar)) continue;
      const ang = t * k.speed + k.phase;
      const x = p0.x + Math.cos(ang) * k.r;
      const z = p0.z + Math.sin(ang * 1.1 + 0.5) * k.r * 0.8;
      if (!inPond(x, z)) continue;
      const p = project(x, p0.level - 0.1, z);
      if (!p) continue;
      const c = k.col;
      const dir = Math.cos(ang) > 0 ? 1 : -1;
      put(Math.round(p[0]), Math.round(p[1]), M.FISH, dist, c[0] * 230, c[1] * 230, c[2] * 230, 10);
      put(Math.round(p[0]) - dir, Math.round(p[1]), M.FISH, dist + 0.02, c[0] * 160, c[1] * 160, c[2] * 160, 5);
    }
  }

  function drawDressing() {
    const t = F.t;
    const night = F.info.night;
    const w = F.wind;
    for (const d of world.dressing) {
      const dx = d.x - cam.x, dz = d.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > (d.kind === 'rail' ? Q.dressFar + 8 : Q.dressFar)) continue;
      if (d.kind !== 'rail' && dx * cam.fx + dz * cam.fz < -2 && dist > 4) continue;
      const fade = 1 - fogAmount(dist) * 0.66;
      if (d.kind === 'brazier') {
        const bp = project(d.x, d.y, d.z);
        if (!bp) continue;
        const stoneC = [0.42, 0.42, 0.40];
        const sl = shade(stoneC, 0.3, 0.85, 0.3, 1);
        for (let k = 0; k < 3; k++) put(Math.round(bp[0]) - 1 + k, Math.round(bp[1]) + 1, M.STONE, dist - 0.05, sl[0] * stoneC[0] * 255 * fade, sl[1] * stoneC[1] * 255 * fade, sl[2] * stoneC[2] * 255 * fade);
        const legC = shade([0.3, 0.3, 0.3], 0.3, 0.8, 0.3, 0.9);
        for (let k = 0; k <= 1; k++) put(Math.round(bp[0]), Math.round(bp[1]) - k, M.WOOD, dist - 0.05, legC[0] * 130 * fade, legC[1] * 130 * fade, legC[2] * 130 * fade);
        // the fire itself
        const flick = Math.sin(t * 9 + d.phase) * 0.5 + Math.sin(t * 23 + d.phase * 3) * 0.3 + 0.7;
        const flameC = [[1, 0.55, 0.15], [1, 0.78, 0.25], [1, 0.95, 0.55]];
        for (let k = 0; k < 3; k++) {
          const fh = 1 + Math.round(flick * (2 - k * 0.6));
          put(Math.round(bp[0]) + (k - 1) * (flick > 1.2 ? 1 : 0), Math.round(bp[1]) - 2 - k, M.GLOW, dist - 0.1,
            255 * flameC[k][0] * fade, 210 * flameC[k][1] * fade, 120 * flameC[k][2] * fade, (110 + night * 130) * flick * fade);
        }
        if (night > 0.2 && Math.sin(t * 3.1 + d.phase) > 0.3) {
          put(Math.round(bp[0]) + Math.sin(t * 5) * 2, Math.round(bp[1]) - 5, M.SPARK, dist - 0.2, 255 * fade, 170 * fade, 60 * fade, 120 * night);
        }
      } else if (d.kind === 'fallstar') {
        const p = project(d.x, d.y + 0.12, d.z);
        if (!p) continue;
        const pulse = 0.72 + 0.28 * Math.sin(t * 1.7 + d.phase);
        const a = (0.35 + night * 0.65) * pulse;
        const sc = [[0.88, 0.94, 1], [0.72, 0.85, 1], [1, 1, 0.95]];
        put(Math.round(p[0]), Math.round(p[1]), M.CORE, dist - 0.05, 255 * a * fade, 250 * a * fade, 240 * a * fade, 190 * a);
        for (let k = 0; k < 4; k++) {
          const a2 = k * Math.PI / 2 + 0.5;
          put(Math.round(p[0]) + Math.round(Math.cos(a2) * 1.5), Math.round(p[1]) + Math.round(Math.sin(a2) * 0.8), M.SPARK, dist - 0.03,
            200 * sc[k % 3][0] * a * fade, 205 * sc[k % 3][1] * a * fade, 230 * sc[k % 3][2] * a * fade, 130 * a);
        }
        put(Math.round(p[0]) + 1, Math.round(p[1]) + 1, M.STONE, dist - 0.04, 70 * fade, 80 * fade, 95 * fade);
      } else if (d.kind === 'basin') {
        const p = project(d.x, d.y + 0.16, d.z);
        if (!p) continue;
        const stoneC = shade([0.45, 0.45, 0.43], 0.3, 0.9, 0.3, 1);
        const rr = Math.max(1.4, (d.r / p[2]) * F.kx * 0.9);
        for (let k = 0; k < 12; k++) {
          const a2 = (k / 12) * TAU + d.phase * 0;
          put(Math.round(p[0] + Math.cos(a2) * rr), Math.round(p[1] + Math.sin(a2) * rr * 0.5), M.STONE, dist - 0.04,
            stoneC[0] * 150 * fade, stoneC[1] * 150 * fade, stoneC[2] * 148 * fade);
        }
        const wl = shade([0.35, 0.55, 0.62], 0.3, 0.9, 0.3, 1.1);
        for (let k = -1; k <= 1; k++) {
          put(Math.round(p[0] + k * rr * 0.4), Math.round(p[1] + Math.sin(t * 2 + k) * 0.6), M.WATER, dist - 0.06,
            wl[0] * 160 * fade, wl[1] * 200 * fade, wl[2] * 220 * fade, 18 + night * 30);
        }
        // the moon folded into the water
        if (night > 0.3) {
          put(Math.round(p[0]), Math.round(p[1]), M.MOON, dist - 0.08, 220 * fade, 232 * fade, 245 * fade, 130 * night);
        }
      } else if (d.kind === 'bell') {
        const sway = Math.sin(t * 1.8 + d.phase) * 0.09 * (0.6 + w.strength * 0.5);
        const p0 = project(d.x, d.topY, d.z);
        const p1 = project(d.x + sway, d.topY - d.len, d.z);
        if (!p0 || !p1) continue;
        const strC = shade([0.42, 0.38, 0.3], 0.3, 0.8, 0.3, 0.9);
        drawSegment(d.x, d.topY, d.z, d.x + sway, d.topY - d.len, d.z, M.STEM,
          [strC[0] * 110 * fade, strC[1] * 100 * fade, strC[2] * 82 * fade],
          [strC[0] * 130 * fade, strC[1] * 118 * fade, strC[2] * 96 * fade], dist, dist - 0.05);
        const bellC = shade([0.85, 0.68, 0.3], 0.4, 0.8, 0.3, 1.2);
        put(Math.round(p1[0]), Math.round(p1[1]), M.CORE, dist - 0.08,
          bellC[0] * 230 * fade, bellC[1] * 195 * fade, bellC[2] * 110 * fade, 30 + night * 55);
        put(Math.round(p1[0]), Math.round(p1[1]) + 1, M.CORE, dist - 0.08,
          bellC[0] * 150 * fade, bellC[1] * 122 * fade, bellC[2] * 70 * fade, 14);
      } else if (d.kind === 'boat') {
        const bob = Math.sin(t * 1.1 + d.phase) * 0.028;
        const cx = Math.cos(d.ang), cz = Math.sin(d.ang);
        const hullC = shade([0.40, 0.30, 0.19], 0.4, 0.85, 0.3, 1);
        for (let k = -2; k <= 2; k++) {
          const p = project(d.x + cx * k * 0.42, d.waterY + 0.12 + bob, d.z + cz * k * 0.42);
          if (!p) continue;
          const shadeB = 1 - Math.abs(k) * 0.14;
          put(Math.round(p[0]), Math.round(p[1]), M.WOOD, dist - 0.05,
            hullC[0] * 150 * shadeB * fade, hullC[1] * 112 * shadeB * fade, hullC[2] * 74 * shadeB * fade);
          if (Math.abs(k) === 1) put(Math.round(p[0]), Math.round(p[1]) - 1, M.WOOD, dist - 0.05,
            hullC[0] * 95 * fade, hullC[1] * 70 * fade, hullC[2] * 46 * fade);
        }
        const bp = project(d.x, d.waterY + 0.2 + bob, d.z);
        if (bp) put(Math.round(bp[0]), Math.round(bp[1]) - 1, M.WOOD, dist - 0.04, hullC[0] * 120 * fade, hullC[1] * 92 * fade, hullC[2] * 62 * fade);
      } else if (d.kind === 'fencepost') {
        const p = project(d.x, d.y, d.z);
        if (!p) continue;
        const woodC = shade([0.42, 0.33, 0.22], 0.4, 0.85, 0.3, 0.95);
        for (let k = 0; k <= 1; k++) {
          put(Math.round(p[0]), Math.round(p[1]) - k, M.WOOD, dist - 0.04,
            woodC[0] * (k ? 130 : 165) * fade, woodC[1] * (k ? 100 : 128) * fade, woodC[2] * (k ? 66 : 86) * fade, 0, HINT_PIPE);
        }
      } else if (d.kind === 'rail') {
        const pA = project(d.ax, d.ry, d.az), pB = project(d.bx, d.ry, d.bz);
        if (!pA || !pB) continue;
        const woodC = shade([0.44, 0.35, 0.24], 0.4, 0.85, 0.3, 0.9);
        const steps = Math.max(1, Math.ceil(Math.hypot(pB[0] - pA[0], pB[1] - pA[1])));
        for (let s = 0; s <= steps; s++) {
          const tt = s / steps;
          put(Math.round(lerp(pA[0], pB[0], tt)), Math.round(lerp(pA[1], pB[1], tt)), M.WOOD, dist - 0.02,
            woodC[0] * 120 * fade, woodC[1] * 95 * fade, woodC[2] * 64 * fade, 0, HINT_PIPE);
        }
      } else if (d.kind === 'signpost') {
        const p = project(d.x, d.y, d.z);
        if (!p) continue;
        const woodC = shade([0.45, 0.36, 0.24], 0.4, 0.85, 0.3, 1);
        for (let k = 0; k <= 2; k++) {
          put(Math.round(p[0]), Math.round(p[1]) - k, M.WOOD, dist - 0.04,
            woodC[0] * (k === 2 ? 180 : 140) * fade, woodC[1] * (k === 2 ? 142 : 110) * fade, woodC[2] * (k === 2 ? 96 : 74) * fade, 0, HINT_PIPE);
        }
        const gold = shade([0.9, 0.75, 0.4], 0.4, 0.8, 0.3, 1.1);
        for (const [rowOff, dirx] of [[2, 1], [3, -1]]) {
          for (let k = 0; k < 3; k++) {
            put(Math.round(p[0]) + dirx * (k - 1), Math.round(p[1]) - rowOff + (dirx > 0 ? 0 : 0), M.WOOD, dist - 0.05,
              gold[0] * (200 - k * 20) * fade, gold[1] * (170 - k * 16) * fade, gold[2] * (100 - k * 10) * fade, 8);
          }
        }
      } else if (d.kind === 'stonelantern') {
        const p = project(d.x, d.y, d.z);
        if (!p) continue;
        const stoneC = shade([0.44, 0.44, 0.42], 0.3, 0.85, 0.3, 1);
        for (let k = 0; k <= 2; k++) {
          put(Math.round(p[0]), Math.round(p[1]) - k, M.STONE, dist - 0.04,
            stoneC[0] * (k === 1 ? 120 : 165) * fade, stoneC[1] * (k === 1 ? 120 : 165) * fade, stoneC[2] * (k === 1 ? 118 : 160) * fade, 0, HINT_PIPE);
        }
        const flick = 0.75 + 0.25 * Math.sin(t * 6 + d.phase);
        put(Math.round(p[0]), Math.round(p[1]) - 1, M.GLOW, dist - 0.06,
          255 * (0.3 + night * 0.8) * flick * fade, 200 * (0.3 + night * 0.8) * flick * fade, 110 * (0.3 + night * 0.8) * flick * fade,
          (60 + night * 150) * flick);
      } else if (d.kind === 'skep') {
        const p = project(d.x, d.y, d.z);
        if (!p) continue;
        const woodC = shade([0.45, 0.34, 0.2], 0.4, 0.85, 0.3, 0.9);
        put(Math.round(p[0]), Math.round(p[1]), M.WOOD, dist - 0.04, woodC[0] * 120 * fade, woodC[1] * 92 * fade, woodC[2] * 60 * fade);
        const goldC = shade([0.85, 0.65, 0.3], 0.4, 0.85, 0.3, 1.05);
        put(Math.round(p[0]) - 1, Math.round(p[1]) - 1, M.STONE, dist - 0.05, goldC[0] * 150 * fade, goldC[1] * 118 * fade, goldC[2] * 62 * fade);
        put(Math.round(p[0]), Math.round(p[1]) - 1, M.STONE, dist - 0.05, goldC[0] * 190 * fade, goldC[1] * 148 * fade, goldC[2] * 76 * fade);
        put(Math.round(p[0]) + 1, Math.round(p[1]) - 1, M.STONE, dist - 0.05, goldC[0] * 150 * fade, goldC[1] * 118 * fade, goldC[2] * 62 * fade);
        put(Math.round(p[0]), Math.round(p[1]) - 2, M.STONE, dist - 0.05, goldC[0] * 140 * fade, goldC[1] * 110 * fade, goldC[2] * 58 * fade);
        put(Math.round(p[0]), Math.round(p[1]) - 1, M.CORE, dist - 0.07, 60 * fade, 40 * fade, 20 * fade);
      }
    }
  }

  function drawPondLife() {
    const t = F.t;
    const info = F.info;
    const night = info.night;
    // ripple rings: fish rising, and your own wading
    for (const rise of world.rises) {
      const u = (t - rise.t0) / 1.4;
      if (u <= 0 || u >= 1) continue;
      const rr = u * 1.4;
      const a = (1 - u) * 0.65;
      for (let k = 0; k < 10; k++) {
        const a2 = (k / 10) * TAU;
        const p = project(rise.x + Math.cos(a2) * rr, rise.level + 0.02, rise.z + Math.sin(a2) * rr);
        if (!p) continue;
        put(Math.round(p[0]), Math.round(p[1]), M.WATER, p[2] - 0.05,
          130 * a, 190 * a, 205 * a, 26 * a);
      }
    }
    // water striders skating
    for (const st of world.striders) {
      const a0 = t * st.speed + st.phase;
      const dart = Math.sin(t * 2.3 + st.phase * 3) > 0.7 ? 1.7 : 1;
      const x = st.p.x + Math.cos(a0) * st.r * dart, z = st.p.z + Math.sin(a0 * 1.3) * st.r * dart;
      if (!inPond(x, z)) continue;
      const p = project(x, st.p.level + 0.03, z);
      if (!p) continue;
      const d2 = Math.hypot(x - cam.x, z - cam.z);
      if (d2 > 30) continue;
      put(Math.round(p[0]), Math.round(p[1]), M.BUG, d2 - 0.04, 95, 82, 68, 4);
      put(Math.round(p[0]) - 1, Math.round(p[1]), M.BUG, d2 - 0.03, 70, 62, 50);
      put(Math.round(p[0]) + 1, Math.round(p[1]), M.BUG, d2 - 0.03, 70, 62, 50);
    }
    // the duck
    const duck = world.duck;
    if (duck && night < 0.92) {
      const a0 = t * duck.speed + duck.phase;
      const dab = Math.sin(t * 0.5 + duck.phase * 2) > 0.86;
      const x = duck.pond.x + Math.cos(a0) * duck.r, z = duck.pond.z + Math.sin(a0 * 0.9 + 0.4) * duck.r * 0.8;
      if (inPond(x, z)) {
        const d2 = Math.hypot(x - cam.x, z - cam.z);
        if (d2 < 45) {
          const p = project(x, duck.pond.level + 0.08 + Math.sin(t * 1.3) * 0.02, z);
          if (p) {
            const bodyC = shade([0.36, 0.27, 0.16], 0.4, 0.9, 0.3, 1.05);
            put(Math.round(p[0]), Math.round(p[1]), M.BUG, d2 - 0.02, bodyC[0] * 170, bodyC[1] * 130, bodyC[2] * 85, 3);
            put(Math.round(p[0]) - 1, Math.round(p[1]), M.BUG, d2 - 0.01, bodyC[0] * 130, bodyC[1] * 98, bodyC[2] * 62);
            const headC = dab ? [0.22, 0.3, 0.14] : [0.28, 0.34, 0.16];
            put(Math.round(p[0]) + 1, Math.round(p[1]) - (dab ? 0 : 1), M.BUG, d2 - 0.03, headC[0] * 160, headC[1] * 185, headC[2] * 95);
            if (!dab) put(Math.round(p[0]) + 2, Math.round(p[1]) - 1, M.BUG, d2 - 0.03, 200, 140, 50);
            // the wake trailing behind
            for (let k = 1; k <= 2; k++) {
              const u2 = a0 - k * 0.09;
              const wx = duck.pond.x + Math.cos(u2) * duck.r, wz = duck.pond.z + Math.sin(u2 * 0.9 + 0.4) * duck.r * 0.8;
              const wp = project(wx, duck.pond.level + 0.03, wz);
              if (wp) put(Math.round(wp[0]), Math.round(wp[1]), M.WATER, d2 + k * 0.05, 90, 150, 165, 14);
            }
          }
        }
      }
    }
    // the frog on its lily pad
    const frog = world.frog;
    if (frog && !frog.pad && world.pads.length) frog.pad = world.pads[Math.min(3, world.pads.length - 1)];
    if (frog && frog.pad) {
      const pad = frog.pad;
      const pond = nearestPond(pad.x, pad.z).pond;
      const croak = Math.sin(t * 0.9 + pad.phase) > 0.88;
      const p = project(pad.x, pond.level + 0.14, pad.z);
      if (p) {
        const d2 = Math.hypot(pad.x - cam.x, pad.z - cam.z);
        if (d2 < 34) {
          put(Math.round(p[0]), Math.round(p[1]), M.BUG, d2 - 0.03, 70, 110, 55, croak ? 40 + night * 60 : 5);
          if (croak) put(Math.round(p[0]), Math.round(p[1]) - 1, M.GLOW, d2 - 0.03, 110 + night * 60, 190, 95, 70);
        }
      }
    }
  }

  function drawAnimals() {
    const t = F.t;
    const night = F.info.night;
    // skittering leaves riding the gusts
    for (const s of world.skitter) {
      const hop = Math.abs(Math.sin(t * 6 + s.hop)) * 0.16 * (0.4 + Math.min(1, Math.hypot(s.vx, s.vz) * 0.4));
      const p = project(s.x, sampleHeight(s.x, s.z) + 0.1 + hop, s.z);
      if (!p) continue;
      const d2 = Math.hypot(s.x - cam.x, s.z - cam.z);
      if (d2 > 22) continue;
      put(Math.round(p[0]), Math.round(p[1]), M.LEAF, d2 - 0.05,
        s.col[0] * 200, s.col[1] * 170, s.col[2] * 90, 5);
    }
    // the white hare of the hollow
    const hare = world.hare;
    if (hare) {
      const hop = Math.abs(Math.sin(t * 2.7 + hare.a * 3)) * 0.2 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.4)));
      const x = hare.cx + Math.cos(hare.a) * hare.r, z = hare.cz + Math.sin(hare.a * 1.3 + 1) * hare.r * 0.7;
      const d2 = Math.hypot(x - cam.x, z - cam.z);
      if (d2 < 40) {
        const p = project(x, sampleHeight(x, z) + 0.16 + hop, z);
        if (p) {
          const furC = [0.92, 0.94, 0.98];
          const fl = shade(furC, 0.4, 0.85, 0.3, 1.25);
          put(Math.round(p[0]), Math.round(p[1]), M.BUG, d2 - 0.02, fl[0] * 235, fl[1] * 240, fl[2] * 248, 10 + night * 26);
          put(Math.round(p[0]) - 1, Math.round(p[1]) + 1, M.BUG, d2 - 0.01, fl[0] * 200, fl[1] * 206, fl[2] * 216);
          put(Math.round(p[0]) + 1, Math.round(p[1]) - 1, M.BUG, d2 - 0.04, fl[0] * 225, fl[1] * 230, fl[2] * 240);
          put(Math.round(p[0]) + 1, Math.round(p[1]) - 2, M.BUG, d2 - 0.04, fl[0] * 215, fl[1] * 222, fl[2] * 234);
          put(Math.round(p[0]) - 2, Math.round(p[1]) + 2, M.BUG, d2 - 0.005, 230, 228, 224);
        }
      }
    }
    // moths spiralling around the lanterns
    if (night > 0.35) {
      for (const l of world.lanterns) {
        const d2 = Math.hypot(l.x - cam.x, l.z - cam.z);
        if (d2 > 28) continue;
        for (let k = 0; k < 2; k++) {
          const a = t * (2.6 + k * 1.3) + l.phase * 3 + k * Math.PI;
          const mx = l.x + Math.cos(a) * (0.3 + 0.18 * Math.sin(t * 3.7 + k)), mz = l.z + Math.sin(a * 1.4) * 0.35;
          const my = l.y + l.h - 0.12 + Math.sin(a * 2.2) * 0.22;
          const p = project(mx, my, mz);
          if (!p) continue;
          const fl2 = 0.55 + 0.45 * Math.sin(t * 9 + k * 4 + l.phase);
          put(Math.round(p[0]), Math.round(p[1]), M.BUG, d2 - 0.02,
            190 * fl2, 175 * fl2, 140 * fl2, 40 * fl2 * night);
        }
      }
    }
    // midge swarms hanging over the meadows
    if (night < 0.75) {
      for (const m of world.midges) {
        const d2 = Math.hypot(m.x - cam.x, m.z - cam.z);
        if (d2 > 26) continue;
        for (let k = 0; k < 8; k++) {
          const a = t * (1.2 + k * 0.21) + k * 2.4 + m.phase;
          const rr = m.r * (0.35 + 0.65 * hash2(k, 3));
          const mx = m.x + Math.cos(a) * rr, mz = m.z + Math.sin(a * 1.7) * rr;
          const my = sampleHeight(mx, mz) + 1.1 + Math.sin(t * 2.4 + k * 1.9) * 0.3;
          const p = project(mx, my, mz);
          if (!p) continue;
          const a2 = (0.35 + 0.3 * Math.sin(t * 3 + k)) * (1 - night * 0.8);
          put(Math.round(p[0]), Math.round(p[1]), M.BUG, p[2], 120 * a2, 130 * a2, 105 * a2);
        }
      }
    }
  }

  function drawMist() {
    if (!Q.mist) return;
    const dawn = smoothstep(4.6, 6.8, state.time) * (1 - smoothstep(8.2, 10.8, state.time));
    if (dawn < 0.03) return;
    const t = F.t;
    for (const m of world.mist) {
      const d2 = Math.hypot(m.x - cam.x, m.z - cam.z);
      if (d2 > 44 || d2 < 2) continue;
      const p = project(m.x, sampleHeight(m.x, m.z) + 0.4, m.z);
      if (!p) continue;
      const drift = Math.sin(t * 0.22 + m.phase);
      const span = Math.max(2, (m.r / p[2]) * F.kx * 0.9);
      for (let k = -3; k <= 3; k++) {
        const a = dawn * 0.3 * (1 - Math.abs(k) / 4) * (0.6 + 0.4 * Math.sin(t * 0.5 + k + m.phase));
        const c = Math.round(p[0] + k * span * 0.36 + drift * 2);
        const r2 = Math.round(p[1] + (k % 2) * 0.8);
        if (r2 < 0 || r2 >= ROWS || c < 0 || c >= COLS) continue;
        if (buf.depth[r2 * COLS + c] < 80) continue;
        put(c, r2, M.HAZE, 90, 200 * a, 220 * a, 235 * a);
      }
    }
  }

  function renderScene() {
    F.t = timeNow;
    F.info = daylightInfo();
    F.light = F.info.light;
    F.amb = F.info.ambient;
    F.wind = windAt();
    setupCamera();
    renderSky();
    renderTerrain();
    for (let i = 0; i < world.flowers.length; i++) drawFlower(world.flowers[i], i);
    drawGrass();
    drawProps();
    drawDressing();
    drawBushes();
    drawRocks();
    drawTrees();
    drawLanterns();
    drawArch();
    drawWaterPlants();
    drawCritters();
    drawBees();
    drawBirds();
    drawKoi();
    drawPondLife();
    drawAnimals();
    drawAir();
    drawMist();
    resolveGlyphs();
    drawFrame();
    state.frame++;
  }

  /* ------------------------------------------------------------------ */
  /*  PLAYER, HUD & INTERACTION                                          */
  /* ------------------------------------------------------------------ */
  const ui = {
    hud: document.getElementById('hud'), clock: document.getElementById('clock'),
    phase: document.getElementById('phase'), day: document.getElementById('day'),
    glade: document.getElementById('glade-count'), bloom: document.getElementById('bloom-count'),
    crosshair: document.getElementById('crosshair'), toast: document.getElementById('toast'),
    toastKicker: document.getElementById('toast-kicker'), toastTitle: document.getElementById('toast-title'),
    toastSub: document.getElementById('toast-sub'), hint: document.getElementById('hint'),
    mode: document.getElementById('mode-tag'), journal: document.getElementById('journal'),
    title: document.getElementById('title'), pause: document.getElementById('pause'),
    touch: document.getElementById('touch'), stick: document.getElementById('stick'),
    knob: document.getElementById('stick-knob'), plantBtn: document.getElementById('plant-btn'),
    enter: document.getElementById('enter'), resume: document.getElementById('resume'),
    frieze: document.getElementById('frieze'), menuBtn: document.getElementById('menu-btn'),
    soundToggle: document.getElementById('sound-toggle'),
    qualityLabel: document.getElementById('quality-label'),
    qAuto: document.getElementById('q-auto'), qLow: document.getElementById('q-low'),
    qMedium: document.getElementById('q-medium'), qHigh: document.getElementById('q-high')
  };
  let toastOutTimer = 0, toastHideTimer = 0;
  const touchMove = { x: 0, y: 0, active: false };

  function updateQualityUI() {
    const cur = state.qualityAuto ? 'auto' : Q.id;
    if (ui.qualityLabel) {
      ui.qualityLabel.textContent = 'detail · ' + (state.qualityAuto ? 'auto · ' + Q.id : Q.id);
    }
    const map = { auto: ui.qAuto, low: ui.qLow, medium: ui.qMedium, high: ui.qHigh };
    for (const k in map) if (map[k]) map[k].classList.toggle('on', cur === k);
  }

  function updateSoundUI() {
    if (!ui.soundToggle) return;
    ui.soundToggle.textContent = state.mute ? 'snd off' : 'snd on';
    if (ui.soundToggle.setAttribute) ui.soundToggle.setAttribute('aria-label', state.mute ? 'Unmute sound' : 'Mute sound');
    ui.soundToggle.classList.toggle('off', state.mute);
  }

  function hideToast() {
    if (!ui.toast) return;
    clearTimeout(toastOutTimer); clearTimeout(toastHideTimer);
    ui.toast.classList.add('hidden');
    ui.toast.classList.remove('out');
  }

  function applyQuality() {
    Q = activeProfile();
    saveQualityPref();
    if (gl) resize();
    state.needsRender = true;
    updateQualityUI();
  }

  function setQuality(tier, auto, announce) {
    state.tier = clamp(tier | 0, 0, 2);
    state.qualityAuto = !!auto;
    applyQuality();
    if (announce && !state.paused) {
      showToast('display', Q.id + (state.qualityAuto ? ' · auto' : ''),
        state.qualityAuto ? 'the garden will balance itself' : 'detail held steady', 2.2);
    }
  }

  function cycleQuality() {
    if (state.qualityAuto) setQuality(0, false, true);
    else if (state.tier < 2) setQuality(state.tier + 1, false, true);
    else setQuality(state.tier, true, true);
  }

  function showToast(kicker, title, sub, dur) {
    if (!ui.toast) return;
    dur = dur || 4.4;
    clearTimeout(toastOutTimer); clearTimeout(toastHideTimer);
    ui.toastKicker.textContent = kicker;
    ui.toastTitle.textContent = title;
    ui.toastSub.textContent = sub || '';
    ui.toast.classList.remove('hidden', 'out');
    toastOutTimer = setTimeout(() => ui.toast.classList.add('out'), dur * 1000);
    toastHideTimer = setTimeout(() => { ui.toast.classList.add('hidden'); ui.toast.classList.remove('out'); }, dur * 1000 + 900);
  }

  function phaseName(h) {
    if (h < 5) return 'deep night';
    if (h < 7.5) return 'dawn';
    if (h < 11.5) return 'morning';
    if (h < 16) return 'afternoon';
    if (h < 19) return 'dusk';
    if (h < 21.5) return 'evening';
    return 'night';
  }

  function updateHUD() {
    if (!ui.clock) return;
    const h = Math.floor(state.time) % 24, m = Math.floor((state.time % 1) * 60);
    ui.clock.textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    ui.phase.textContent = phaseName(state.time);
    ui.day.textContent = 'day ' + state.day;
    ui.glade.textContent = 'glades ' + state.foundCount + '/' + GLADES.length;
    ui.bloom.textContent = 'blooms ' + state.bloomCount;
    if (ui.crosshair) ui.crosshair.classList.toggle('ready', !!state.nearPlantable);
    if (ui.mode) {
      if (player.inWater) { ui.mode.classList.remove('hidden'); ui.mode.textContent = 'wading'; }
      else ui.mode.classList.add('hidden');
    }
  }

  function updateJournal() {
    if (!ui.journal) return;
    ui.journal.innerHTML = GLADES.map(g =>
      '<div class="jrow ' + (g.found ? 'found' : 'unfound') + '"><span>' + (g.found ? '✻ ' + g.name : '· a hidden glade') + '</span><span>' + (g.found ? g.sub : '???') + '</span></div>'
    ).join('');
  }

  function groundAt(x, z) {
    let g = sampleHeight(x, z);
    let water = false, pond = null;
    const p = inPond(x, z);
    if (p && g < p.level - 0.05) {
      pond = p; water = true;
      g = Math.max(g, p.level - 0.34);
    }
    return { g, water, pond };
  }

  function updatePlayer(dt) {
    let fwd = 0, strafe = 0;
    if (keys['w'] || keys['arrowup']) fwd += 1;
    if (keys['s'] || keys['arrowdown']) fwd -= 1;
    if (keys['d'] || keys['arrowright']) strafe += 1;
    if (keys['a'] || keys['arrowleft']) strafe -= 1;
    if (touchMove.active) {
      fwd -= touchMove.y;
      strafe += touchMove.x;
    }
    const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
    let dirX = -sinY * fwd + cosY * strafe;
    let dirZ = -cosY * fwd - sinY * strafe;
    const dl = Math.hypot(dirX, dirZ);
    if (dl > 1) { dirX /= dl; dirZ /= dl; }
    const gInfo = groundAt(player.x, player.z);
    player.inWater = gInfo.water;
    player.ground = gInfo.g;
    const run = keys['shift'] ? 1.65 : 1;
    const speed = player.speed * run * (gInfo.water ? 0.52 : 1);
    const accel = 1 - Math.exp(-dt * (dl > 0.01 ? 11 : 13));
    player.vx += (dirX * speed - player.vx) * accel;
    player.vz += (dirZ * speed - player.vz) * accel;
    let nx = player.x + player.vx * dt;
    let nz = player.z + player.vz * dt;
    const rr = Math.hypot(nx, nz);
    if (rr > 86) { nx = nx / rr * 86; nz = nz / rr * 86; }
    for (const tr of world.trees) {
      const tx = nx - tr.x, tz = nz - tr.z;
      const d = Math.hypot(tx, tz);
      const minD = tr.trunkR + 0.42;
      if (d < minD && d > 0.0001) {
        nx = tr.x + tx / d * minD;
        nz = tr.z + tz / d * minD;
      }
    }
    player.x = nx; player.z = nz;
    const g2 = groundAt(player.x, player.z);
    player.y = g2.g;
    player.ground = g2.g;
    const spd = Math.hypot(player.vx, player.vz);
    if (spd > 0.25) {
      player.step += spd * dt * 2.2;
      player.bob = Math.sin(player.step) * 0.032 * clamp(spd / 3.2, 0.3, 1);
    } else {
      player.bob *= Math.max(0, 1 - dt * 6);
    }
    player.fovKick = lerp(player.fovKick, clamp(spd / 6, 0, 1), dt * 4);
    player.pitch = clamp(player.pitch, -1.2, 1.2);
    // interaction target
    const px = player.x - Math.sin(player.yaw) * 1.7;
    const pz = player.z - Math.cos(player.yaw) * 1.7;
    state.nearPlantable = canPlantAt(px, pz);
  }

  function canPlantAt(x, z) {
    if (Math.hypot(x, z) > 85) return false;
    if (inPond(x, z)) return false;
    for (const tr of world.trees) if (Math.hypot(x - tr.x, z - tr.z) < tr.trunkR + 0.5) return false;
    return true;
  }

  function plantFlower() {
    if (!state.started || state.paused) return;
    const fx = player.x - Math.sin(player.yaw) * 1.7;
    const fz = player.z - Math.cos(player.yaw) * 1.7;
    if (!canPlantAt(fx, fz)) {
      showToast('the earth declines', 'not here', 'try open soil away from the water', 2.6);
      chime('soft');
      return;
    }
    const sp = pick(rng, SPECIES);
    addFlower(fx, fz, sp, 0.92 + rng() * 0.4, (rng() * 9999) | 0, 0);
    world.planted++;
    state.bloomCount++;
    chime('plant');
    showToast('planted', sp.name, 'a new bloom takes root', 2.8);
    updateHUD();
  }

  function bloomGlade(g) {
    const sig = g.id === 'moon' ? SPECIES[8] : g.id === 'ember' ? SPECIES[7] : g.id === 'arch' ? SPECIES[4] : g.id === 'star' ? SPECIES[11] : SPECIES[12];
    for (let i = 0; i < 8; i++) {
      const a = rng() * TAU, rr = 1 + rng() * g.r * 0.5;
      const fx = g.x + Math.cos(a) * rr, fz = g.z + Math.sin(a) * rr;
      if (inPond(fx, fz)) continue;
      addFlower(fx, fz, rng() < 0.5 ? sig : gladeSpecies(g, rng, true), 1.2 + rng() * 0.4, (rng() * 999) | 0, 0.05);
    }
  }

  function checkGlades() {
    for (const g of GLADES) {
      if (g.found) continue;
      if (Math.hypot(player.x - g.x, player.z - g.z) < g.r) {
        g.found = true;
        state.foundCount++;
        bloomGlade(g);
        chime('glade');
        showToast('a hidden glade', g.name, g.sub, 5.2);
        updateJournal();
        updateHUD();
        if (state.foundCount === GLADES.length) {
          setTimeout(() => showToast('the whole garden', 'EVERY GLADE FOUND', 'the flowers will remember your footsteps', 7), 5600);
        }
      }
    }
    // let planted blooms grow
    for (const f of world.flowers) {
      if (f.grow < 1) f.grow = Math.min(1, f.grow + 0.008 + f.grow * 0.02);
    }
  }

  /* ------------------------------------------------------------------ */
  /*  SOUND (procedural, no assets)                                       */
  /* ------------------------------------------------------------------ */
  const audio = { ctx: null, master: null, filter: null, windFilter: null, windGain: null };

  function initAudio() {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 640; filter.Q.value = 0.7;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    filter.connect(padGain); padGain.connect(master);
    [110, 164.81, 220, 277.18, 329.63].forEach((fr, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'sine' : 'triangle';
      o.frequency.value = fr;
      o.detune.value = (i - 2) * 3;
      const g = ctx.createGain();
      g.gain.value = 0.22 / (1 + i * 0.4);
      o.connect(g); g.connect(filter); o.start();
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 200;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const wn = Math.random() * 2 - 1;
      last = (last + wn * 0.06) * 0.985;
      data[i] = last * 3;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.045;
    noise.connect(bp); bp.connect(windGain); windGain.connect(master); noise.start();
    audio.ctx = ctx; audio.master = master; audio.filter = filter; audio.windFilter = bp; audio.windGain = windGain;
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(state.mute ? 0 : 0.6, ctx.currentTime + 4);
  }

  function chime(kind) {
    if (!audio.ctx || state.mute) return;
    const ctx = audio.ctx;
    const notes = kind === 'glade' ? [523.25, 659.25, 783.99, 1046.5]
      : kind === 'plant' ? [440, 554.37, 659.25]
        : [293.66, 349.23];
    notes.forEach((fr, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = fr;
      const g = ctx.createGain();
      o.connect(g); g.connect(audio.master);
      const t0 = ctx.currentTime + i * 0.085;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.11 / (1 + i * 0.2), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.7);
      o.start(t0); o.stop(t0 + 1.8);
    });
  }

  function toggleMute() {
    state.mute = !state.mute;
    if (audio.ctx) {
      const t = audio.ctx.currentTime;
      audio.master.gain.cancelScheduledValues(t);
      audio.master.gain.setValueAtTime(audio.master.gain.value, t);
      audio.master.gain.linearRampToValueAtTime(state.mute ? 0 : 0.6, t + 0.35);
    }
    updateSoundUI();
    showToast('sound', state.mute ? 'hushed' : 'the garden sings again', '', 2.2);
  }

  function updateAudio() {
    if (!audio.ctx) return;
    const info = F.info || daylightInfo();
    const t = audio.ctx.currentTime;
    const target = 420 + info.day * 620 + Math.sin(t * 0.05) * 140;
    audio.filter.frequency.setTargetAtTime(target, t, 0.6);
    audio.windGain.gain.setTargetAtTime(0.025 + (F.wind ? Math.max(0, F.wind.strength) : 0.4) * 0.035, t, 0.5);
  }

  /* ------------------------------------------------------------------ */
  /*  INPUT                                                              */
  /* ------------------------------------------------------------------ */
  function look(mx, my) {
    player.yaw -= mx * 0.0023;
    player.pitch = clamp(player.pitch - my * 0.0021, -1.2, 1.2);
  }

  function lockPointer() {
    if (!canvas.requestPointerLock) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* drag-look fallback */ }
  }

  function pauseForMenu() {
    if (!state.started || state.paused) return;
    state.paused = true;
    for (const k in keys) keys[k] = false;
    touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
    hideToast();
    if (ui.pause) ui.pause.classList.remove('hidden');
    if (ui.touch) ui.touch.classList.add('hidden');
    updateJournal();
    updateQualityUI();
    updateSoundUI();
  }

  function bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ') e.preventDefault();
      if (keys[k]) return;
      keys[k] = true;
      if (!state.started) {
        if (k === 'enter') ui.enter && ui.enter.click();
        return;
      }
      if (k === 'e') plantFlower();
      if (k === 'm') toggleMute();
      if (k === 'q') cycleQuality();
    });
    window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

    document.addEventListener('pointerlockchange', () => {
      state.locked = document.pointerLockElement === canvas;
      if (!state.started || state.touch) return;
      state.paused = !state.locked;
      if (ui.pause) ui.pause.classList.toggle('hidden', !state.paused);
      if (state.paused) { hideToast(); updateJournal(); updateQualityUI(); updateSoundUI(); }
    });

    canvas.addEventListener('click', () => {
      if (!state.started || state.touch) return;
      if (!state.locked) lockPointer();
    });

    document.addEventListener('mousemove', (e) => {
      if (state.locked) look(e.movementX, e.movementY);
    });

    let dragging = false;
    canvas.addEventListener('mousedown', () => { if (state.started && !state.locked && !state.touch) dragging = true; });
    window.addEventListener('mouseup', () => { dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (dragging && !state.locked) look(e.movementX, e.movementY);
    });

    // touch look: one finger on the field, the stick and buttons keep their own
    let lookPointer = null;
    const endLook = (e) => { if (lookPointer && e.pointerId === lookPointer.id) lookPointer = null; };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || lookPointer) return;
      lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browser */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!lookPointer || e.pointerId !== lookPointer.id) return;
      look((e.clientX - lookPointer.x) * 2.1, (e.clientY - lookPointer.y) * 2.1);
      lookPointer.x = e.clientX; lookPointer.y = e.clientY;
      if (e.cancelable) e.preventDefault();
    });
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);
    canvas.addEventListener('lostpointercapture', endLook);

    // touch stick
    if (ui.stick) {
      let stickId = null;
      const updateStick = (e) => {
        const rect = ui.stick.getBoundingClientRect();
        let dx = e.clientX - (rect.left + rect.width / 2);
        let dy = e.clientY - (rect.top + rect.height / 2);
        const max = rect.width * 0.36;
        let len = Math.hypot(dx, dy);
        if (len > max) { dx *= max / len; dy *= max / len; len = max; }
        // small dead zone so a resting thumb does not drift
        const dead = max * 0.12;
        let nx = dx / max, ny = dy / max;
        if (len < dead) { nx = 0; ny = 0; }
        else {
          const k = (len - dead) / (max - dead);
          nx *= k; ny *= k;
        }
        ui.knob.style.transform = 'translate(' + (nx * max) + 'px,' + (ny * max) + 'px)';
        touchMove.x = nx; touchMove.y = ny; touchMove.active = nx !== 0 || ny !== 0;
      };
      ui.stick.addEventListener('pointerdown', (e) => {
        stickId = e.pointerId;
        try { ui.stick.setPointerCapture(e.pointerId); } catch (err) { /* older browser */ }
        updateStick(e);
        e.preventDefault();
      });
      ui.stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) updateStick(e); });
      const endStick = (e) => {
        if (e.pointerId !== stickId) return;
        stickId = null;
        touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
        ui.knob.style.transform = 'translate(0,0)';
      };
      ui.stick.addEventListener('pointerup', endStick);
      ui.stick.addEventListener('pointercancel', endStick);
    }
    if (ui.plantBtn) {
      ui.plantBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); plantFlower(); });
    }
    if (ui.menuBtn) {
      ui.menuBtn.addEventListener('click', (e) => { e.preventDefault(); pauseForMenu(); });
    }
    if (ui.soundToggle) {
      ui.soundToggle.addEventListener('click', (e) => { e.preventDefault(); toggleMute(); });
    }
    if (ui.qAuto) ui.qAuto.addEventListener('click', () => setQuality(state.tier, true, true));
    if (ui.qLow) ui.qLow.addEventListener('click', () => setQuality(0, false, true));
    if (ui.qMedium) ui.qMedium.addEventListener('click', () => setQuality(1, false, true));
    if (ui.qHigh) ui.qHigh.addEventListener('click', () => setQuality(2, false, true));

    if (ui.enter) ui.enter.addEventListener('click', () => {
      ui.title.classList.add('hidden');
      ui.hud.classList.remove('hidden');
      state.started = true;
      state.needsRender = true;
      initAudio();
      updateQualityUI();
      updateSoundUI();
      if (state.touch) ui.touch.classList.remove('hidden');
      else lockPointer();
      ui.hint.classList.remove('hidden');
      setTimeout(() => ui.hint.classList.add('fade'), 14000);
      showToast('welcome, wanderer', 'the garden is awake', 'walk into the flowers · they will part for you', 5.2);
    });
    if (ui.resume) ui.resume.addEventListener('click', () => {
      ui.pause.classList.add('hidden');
      state.paused = false;
      state.needsRender = true;
      if (state.touch) {
        if (ui.touch) ui.touch.classList.remove('hidden');
        return;
      }
      lockPointer();
    });

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    document.addEventListener('contextmenu', (e) => { if (state.touch) e.preventDefault(); });
    window.addEventListener('gesturestart', (e) => { if (e.cancelable) e.preventDefault(); });
    if (document.hidden !== undefined) {
      document.addEventListener('visibilitychange', () => {
        state.lastFrame = performance.now();
        for (const k in keys) keys[k] = false;
        touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
        if (document.hidden) {
          if (state.started && state.touch && !state.paused) pauseForMenu();
        } else {
          state.needsRender = true;
        }
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /*  MAIN LOOP & BOOT                                                   */
  /* ------------------------------------------------------------------ */
  let hudAcc = 0;
  const perfTune = { acc: 0, cool: 2.0, good: 0 };

  function tuneQuality(dt) {
    if (!state.qualityAuto || state.paused) return;
    if (perfTune.cool > 0) { perfTune.cool -= dt; perfTune.acc = 0; return; }
    perfTune.acc += dt;
    if (perfTune.acc < 1.2) return;
    perfTune.acc = 0;
    if (state.fps < 47 && state.tier > 0) {
      setQuality(state.tier - 1, true, false);
      perfTune.cool = 2.6; perfTune.good = 0;
    } else if (state.fps > 57.5 && state.tier < 2) {
      perfTune.good++;
      if (perfTune.good >= 6) {
        setQuality(state.tier + 1, true, false);
        perfTune.cool = 6; perfTune.good = 0;
      }
    } else {
      perfTune.good = 0;
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    let dtMs = now - state.lastFrame;
    // phones with 120/144 Hz panels should not burn twice the battery for
    // a grid that is capped at 60 anyway; 90 Hz screens keep their cadence.
    if (state.touch && state.started && !state.paused && dtMs > 0 && dtMs < 9 && state.fps > 49) return;
    state.lastFrame = now;
    if (!isFinite(dtMs) || dtMs < 0) dtMs = 16.7;
    const dt = Math.min(0.05, dtMs / 1000);
    timeNow = now / 1000;
    if (dtMs < 100) state.fps = state.fps * 0.96 + (1000 / Math.max(1, dtMs)) * 0.04;
    const active = state.started && !state.paused;
    if (active) {
      const warp = keys['t'] ? 26 : 1;
      state.time += dt * (24 / state.dayLength) * warp;
      if (state.time >= 24) { state.time -= 24; state.day++; }
      updatePlayer(dt);
      checkGlades();
      tuneQuality(dt);
    }
    if (active || state.needsRender) {
      const __t0 = performance.now();
      renderScene();
      state.profileMs = (state.profileMs || 0) * 0.9 + (performance.now() - __t0) * 0.1;
      state.needsRender = false;
    }
    hudAcc += dt;
    if (hudAcc > 0.2) {
      hudAcc = 0;
      updateHUD();
      if (audio.ctx) updateAudio();
    }
  }

  function makeFrieze() {
    if (!ui.frieze) return;
    const motifs = ['✻', '❀', '✿', '⚘', '❁', '✾'];
    let s = '';
    for (let i = 0; i < 24; i++) {
      s += (i % 2 ? '\\|/' : '/|\\') + ' ' + motifs[i % motifs.length] + '  ';
    }
    ui.frieze.textContent = s;
  }

  function init() {
    if (!initGL()) return;
    resize();
    buildWorld();
    bindInput();
    updateJournal();
    makeFrieze();
    updateHUD();
    requestAnimationFrame(loop);
  }

  window.__ww = { player, state, world, GLADES, PONDS, F, buf, clouds: CLOUDS, render: renderScene, step: (ms) => loop(state.lastFrame + ms), COLS: () => COLS, ROWS: () => ROWS,
    setQuality, quality: () => ({ tier: state.tier, auto: state.qualityAuto, id: Q.id, cols: COLS, rows: ROWS, glow: Q.glow, mist: Q.mist }),
    glInfo: () => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } };
  init();
})();
