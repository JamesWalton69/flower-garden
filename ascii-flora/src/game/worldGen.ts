import {
  BUCKET_SIZE,
  ButterflyEntity,
  ClearingRegion,
  FireflyEntity,
  FlowerEntity,
  GardenWorld,
  GrassTuft,
  LanternArch,
  PollenParticle,
  PondBridge,
  TreeEntity,
  WATER_LEVEL,
  WildSpeciesId,
  WORLD_RADIUS,
} from './types';
import {
  bucketKey,
  clamp,
  createRng,
  distPointToSegment2D,
  fbm2D,
  smoothstep,
} from './math';
import { computeLightingPalette } from './simulation';

export const CLEARINGS: ClearingRegion[] = [
  {
    id: 'meadow',
    name: 'Sunlit Entry Meadow',
    subtitle: 'Limestone walk among sunflowers and wild lavender',
    x: 0,
    z: 16,
    radius: 12,
    hidden: false,
  },
  {
    id: 'pond',
    name: 'Whispering Lotus Pond',
    subtitle: 'Cedar footbridge over glowing koi waters',
    x: 0,
    z: -10,
    radius: 12.5,
    hidden: false,
  },
  {
    id: 'giants',
    name: 'Cathedral of Giants',
    subtitle: 'Towering grove of sky-high sunflowers and delphiniums',
    x: 24,
    z: -16,
    radius: 12,
    hidden: true,
  },
  {
    id: 'conservatory',
    name: 'Lantern Arch Conservatory',
    subtitle: 'Secret stone pergola ringed by velvet poppies',
    x: -25,
    z: -5,
    radius: 11,
    hidden: true,
  },
  {
    id: 'sanctum',
    name: 'Moonrise Willow Sanctum',
    subtitle: 'Secluded hill of starlight orchids and dancing fireflies',
    x: -16,
    z: -33,
    radius: 11.5,
    hidden: true,
  },
];

export const POND_CENTER = { x: 0, z: -10, rx: 11.2, rz: 8.6 };

export const POND_BRIDGE: PondBridge = {
  x: 0,
  zStart: -1.5,
  zEnd: -18.5,
  width: 2.8,
  archHeight: 0.92,
};

// Connected winding limestone pathways linking the clearings
const PATH_POLYLINES: Array<Array<[number, number]>> = [
  // Main South-to-North axis from Sunlit Meadow across Bridge toward Sanctum
  [
    [0, 26],
    [0, 18],
    [1.1, 11],
    [-0.5, 4],
    [0, -1.5],
    [0, -18.5],
    [-2.5, -24],
    [-9.5, -29],
    [-16, -33],
  ],
  // East branch curving into Cathedral of Giants
  [
    [0.5, 6],
    [9, 4],
    [17, -1],
    [22, -8],
    [24, -16],
    [17, -23],
    [6, -22],
    [-2.5, -24],
  ],
  // West winding trail through poppy curtain to Lantern Arch Conservatory
  [
    [-0.5, 8],
    [-9, 7],
    [-17, 3],
    [-23, -1],
    [-25, -5],
    [-24, -16],
    [-21, -26],
    [-16, -33],
  ],
];

export function getDistanceToPath(x: number, z: number): number {
  let best = 999;
  for (let p = 0; p < PATH_POLYLINES.length; p++) {
    const pts = PATH_POLYLINES[p];
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distPointToSegment2D(
        x,
        z,
        pts[i][0],
        pts[i][1],
        pts[i + 1][0],
        pts[i + 1][1]
      );
      if (d < best) best = d;
    }
  }
  return best;
}

export function getPathFactor(x: number, z: number): number {
  const d = getDistanceToPath(x, z);
  const wobble = (fbm2D(x * 0.25, z * 0.25) - 0.5) * 0.45;
  return 1 - smoothstep(1.35, 2.35, d + wobble);
}

export function getPondFactor(x: number, z: number): number {
  const dx = (x - POND_CENTER.x) / POND_CENTER.rx;
  const dz = (z - POND_CENTER.z) / POND_CENTER.rz;
  const angle = Math.atan2(dz, dx);
  const organicRim = 1 + 0.14 * Math.sin(angle * 3 + 0.5) + 0.08 * Math.cos(angle * 5 - 1.1);
  const r = Math.hypot(dx, dz) / organicRim;
  return 1 - smoothstep(0.68, 1.06, r);
}

export function getBridgeSurfaceHeight(x: number, z: number): number | null {
  if (
    Math.abs(x - POND_BRIDGE.x) <= POND_BRIDGE.width * 0.5 &&
    z <= POND_BRIDGE.zStart &&
    z >= POND_BRIDGE.zEnd
  ) {
    const t = (POND_BRIDGE.zStart - z) / (POND_BRIDGE.zStart - POND_BRIDGE.zEnd);
    const arch = Math.sin(t * Math.PI) * POND_BRIDGE.archHeight;
    return WATER_LEVEL + 0.44 + arch;
  }
  return null;
}

export function getTerrainHeight(x: number, z: number): number {
  // Base gentle garden hills
  const n1 = fbm2D(x * 0.032 + 12.4, z * 0.032 - 8.2);
  const n2 = fbm2D(x * 0.085 - 4.1, z * 0.085 + 19.7);
  let h = (n1 - 0.48) * 3.1 + (n2 - 0.5) * 0.65;

  // Elevate gentle sanctuary hill in the NW
  const sanctumDist = Math.hypot(x + 16, z + 33);
  h += (1 - smoothstep(4, 18, sanctumDist)) * 1.65;

  // Elevate eastern terrace slightly
  const giantDist = Math.hypot(x - 24, z + 16);
  h += (1 - smoothstep(6, 20, giantDist)) * 0.95;

  // Outer valley natural rising rim beyond playable radius
  const centerDist = Math.hypot(x, z + 8);
  const rim = smoothstep(WORLD_RADIUS - 4, WORLD_RADIUS + 20, centerDist);
  h += rim * 7.2;

  // Flatten spawn meadow & main path gently for comfortable walking
  const pathF = getPathFactor(x, z);
  h = h * (1 - pathF * 0.35);

  // Carve sunken pond basin
  const pondF = getPondFactor(x, z);
  if (pondF > 0) {
    const pondFloor = WATER_LEVEL - 0.95 * pondF;
    h = h * (1 - pondF) + pondFloor * pondF;
  }

  return h;
}

export function getWalkableHeight(x: number, z: number): number {
  const bridgeH = getBridgeSurfaceHeight(x, z);
  if (bridgeH !== null) {
    return bridgeH;
  }
  const terrainH = getTerrainHeight(x, z);
  // Shallow wadeable pond edge or floating step height
  return Math.max(terrainH, WATER_LEVEL - 0.14);
}

export function registerFlowerInBuckets(
  buckets: Map<number, number[]>,
  flowerIdx: number,
  x: number,
  z: number
): void {
  const bx = Math.floor(x / BUCKET_SIZE);
  const bz = Math.floor(z / BUCKET_SIZE);
  const key = bucketKey(bx, bz);
  let list = buckets.get(key);
  if (!list) {
    list = [];
    buckets.set(key, list);
  }
  list.push(flowerIdx);
}

function registerGrassInBuckets(
  buckets: Map<number, number[]>,
  idx: number,
  x: number,
  z: number
): void {
  const bx = Math.floor(x / BUCKET_SIZE);
  const bz = Math.floor(z / BUCKET_SIZE);
  const key = bucketKey(bx, bz);
  let list = buckets.get(key);
  if (!list) {
    list = [];
    buckets.set(key, list);
  }
  list.push(idx);
}

function pickSpeciesForLocation(x: number, z: number, rng: () => number): WildSpeciesId {
  const pondDist = Math.hypot(x - POND_CENTER.x, z - POND_CENTER.z);
  const giantDist = Math.hypot(x - 24, z + 16);
  const consDist = Math.hypot(x + 25, z + 5);
  const sanctumDist = Math.hypot(x + 16, z + 33);
  const pathDist = getDistanceToPath(x, z);

  // Pond banks: Moonlight Lotuses + Delphiniums
  if (pondDist < 14.5) {
    const r = rng();
    if (r < 0.52) return 'lotus';
    if (r < 0.78) return 'delphinium';
    return 'lavender';
  }

  // Cathedral of Giants: towering sunflowers, delphiniums, foxgloves
  if (giantDist < 15.5) {
    const r = rng();
    if (r < 0.45) return 'sunflower';
    if (r < 0.74) return 'delphinium';
    if (r < 0.92) return 'foxglove';
    return 'marigold';
  }

  // Lantern Arch Conservatory: scarlet poppies, lavender, starlight orchids
  if (consDist < 14.5) {
    const r = rng();
    if (r < 0.42) return 'poppy';
    if (r < 0.72) return 'orchid';
    if (r < 0.9) return 'lavender';
    return 'foxglove';
  }

  // Moonrise Willow Sanctum: starlight orchids, moon lotuses, royal delphiniums
  if (sanctumDist < 14.5) {
    const r = rng();
    if (r < 0.46) return 'orchid';
    if (r < 0.78) return 'lotus';
    return 'delphinium';
  }

  // Borders immediately flanking limestone pathways: lavender, poppies, marigolds, sunflowers
  if (pathDist < 4.5) {
    const r = rng();
    if (r < 0.28) return 'lavender';
    if (r < 0.52) return 'poppy';
    if (r < 0.76) return 'marigold';
    if (r < 0.9) return 'sunflower';
    return 'foxglove';
  }

  // General lush open-world floral meadow beds
  const patch = fbm2D(x * 0.11 + 5.1, z * 0.11 - 3.7);
  if (patch < 0.34) return rng() < 0.68 ? 'sunflower' : 'marigold';
  if (patch < 0.5) return rng() < 0.6 ? 'poppy' : 'foxglove';
  if (patch < 0.66) return rng() < 0.62 ? 'delphinium' : 'lavender';
  return rng() < 0.65 ? 'marigold' : 'sunflower';
}

function getFlowerDimensions(species: WildSpeciesId, rng: () => number): { height: number; headRadius: number } {
  switch (species) {
    case 'sunflower':
      return { height: 2.0 + rng() * 1.25, headRadius: 0.38 + rng() * 0.14 };
    case 'delphinium':
      return { height: 1.7 + rng() * 1.05, headRadius: 0.22 + rng() * 0.08 };
    case 'foxglove':
      return { height: 1.55 + rng() * 0.95, headRadius: 0.24 + rng() * 0.08 };
    case 'poppy':
      return { height: 0.95 + rng() * 0.65, headRadius: 0.25 + rng() * 0.1 };
    case 'marigold':
      return { height: 0.85 + rng() * 0.55, headRadius: 0.22 + rng() * 0.09 };
    case 'lavender':
      return { height: 0.85 + rng() * 0.5, headRadius: 0.16 + rng() * 0.06 };
    case 'lotus':
      return { height: 0.58 + rng() * 0.58, headRadius: 0.32 + rng() * 0.11 };
    case 'orchid':
      return { height: 1.25 + rng() * 0.85, headRadius: 0.29 + rng() * 0.1 };
  }
}

export function createGardenWorld(seed = 202604): GardenWorld {
  const rng = createRng(seed);
  const flowers: FlowerEntity[] = [];
  const grass: GrassTuft[] = [];
  const trees: TreeEntity[] = [];
  const flowerBuckets = new Map<number, number[]>();
  const grassBuckets = new Map<number, number[]>();

  // 1. Hand-curated landmark trees framing the spawn vista and clearings
  const landmarkTrees: Array<{ x: number; z: number; kind: TreeEntity['kind']; scale: number }> = [
    // Spawn vista framing
    { x: -8.5, z: 6.5, kind: 'cherry', scale: 1.15 },
    { x: 9.2, z: 5.5, kind: 'ginkgo', scale: 1.1 },
    { x: -12.5, z: 16.5, kind: 'cypress', scale: 1.1 },
    { x: 11.5, z: 17.5, kind: 'cherry', scale: 1.0 },
    // Whispering Pond willows
    { x: 9.8, z: -14.2, kind: 'willow', scale: 1.3 },
    { x: -10.5, z: -13.5, kind: 'willow', scale: 1.2 },
    { x: 6.8, z: -20.5, kind: 'cherry', scale: 1.1 },
    // Cathedral of Giants perimeter
    { x: 33, z: -11, kind: 'ginkgo', scale: 1.25 },
    { x: 28, z: -27, kind: 'cypress', scale: 1.3 },
    { x: 16, z: -27, kind: 'ginkgo', scale: 1.15 },
    // Lantern Arch Conservatory
    { x: -33, z: -2, kind: 'cherry', scale: 1.2 },
    { x: -29, z: -15, kind: 'cypress', scale: 1.15 },
    { x: -18, z: 9, kind: 'ginkgo', scale: 1.05 },
    // Moonrise Willow Sanctum centerpiece + guardians
    { x: -16, z: -38.5, kind: 'willow', scale: 1.45 },
    { x: -24, z: -35, kind: 'cherry', scale: 1.2 },
    { x: -8, z: -37, kind: 'cherry', scale: 1.15 },
  ];

  for (const lt of landmarkTrees) {
    const y = getTerrainHeight(lt.x, lt.z);
    trees.push({
      x: lt.x,
      y,
      z: lt.z,
      kind: lt.kind,
      trunkHeight: (lt.kind === 'cypress' ? 5.6 : 4.2) * lt.scale,
      trunkRadius: (lt.kind === 'cypress' ? 0.36 : 0.48) * lt.scale,
      canopyRadius: (lt.kind === 'cypress' ? 2.1 : lt.kind === 'willow' ? 4.8 : 4.1) * lt.scale,
      phase: rng() * Math.PI * 2,
      seed: Math.floor(rng() * 10000),
    });
  }

  // Natural perimeter ring of ancient trees framing the valley horizon
  const perimeterKinds: TreeEntity['kind'][] = ['cypress', 'willow', 'cherry', 'ginkgo'];
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const dist = WORLD_RADIUS + 2 + rng() * 11;
    const tx = Math.cos(angle) * dist;
    const tz = -8 + Math.sin(angle) * dist;
    const kind = perimeterKinds[i % perimeterKinds.length];
    const scale = 1.05 + rng() * 0.55;
    trees.push({
      x: tx,
      y: getTerrainHeight(tx, tz),
      z: tz,
      kind,
      trunkHeight: (kind === 'cypress' ? 6.2 : 4.6) * scale,
      trunkRadius: 0.45 * scale,
      canopyRadius: (kind === 'cypress' ? 2.3 : 4.4) * scale,
      phase: rng() * Math.PI * 2,
      seed: Math.floor(rng() * 10000),
    });
  }

  // 2. Stone Lantern Archways framing key garden transitions
  const arches: LanternArch[] = [
    // Hero spawn vista archway right over the path ahead of the player!
    { x: 0.1, y: getTerrainHeight(0.1, 7.5), z: 7.5, yaw: 0.05, width: 3.8, height: 3.6 },
    // Entrance to Lantern Arch Conservatory
    { x: -21.5, y: getTerrainHeight(-21.5, -2.2), z: -2.2, yaw: 1.1, width: 3.5, height: 3.4 },
    // Entrance to Cathedral of Giants
    { x: 18.8, y: getTerrainHeight(18.8, -4.5), z: -4.5, yaw: -0.75, width: 3.6, height: 3.5 },
    // Entrance to Moonrise Willow Sanctum
    { x: -11.5, y: getTerrainHeight(-11.5, -29.8), z: -29.8, yaw: 0.65, width: 3.5, height: 3.5 },
  ];

  // 3. Curated welcoming towering flower beds flanking the spawn corridor so Frame 0 is rich & dramatic
  const addFlower = (x: number, z: number, species: WildSpeciesId, scaleMult = 1): void => {
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL - 0.06 && species !== 'lotus') return;
    const dims = getFlowerDimensions(species, rng);
    const id = flowers.length;
    flowers.push({
      id,
      x,
      y: species === 'lotus' && y < WATER_LEVEL ? WATER_LEVEL - 0.02 : y,
      z,
      species,
      height: dims.height * scaleMult,
      headRadius: dims.headRadius * clamp(scaleMult, 0.85, 1.25),
      phase: rng() * Math.PI * 2,
      leanX: (rng() - 0.5) * 0.28,
      leanZ: (rng() - 0.5) * 0.28,
      bendX: 0,
      bendZ: 0,
      velX: 0,
      velZ: 0,
      growth: 1,
      playerPlanted: false,
      tintShift: (rng() - 0.5) * 28,
    });
    registerFlowerInBuckets(flowerBuckets, id, x, z);
  };

  // Hero flanking beds along the spawn path (z = 16 down to z = 0)
  for (let i = 0; i < 64; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 16.5 - (i / 64) * 17.5 + (rng() - 0.5) * 0.8;
    const x = side * (2.35 + rng() * 4.2);
    const r = rng();
    const sp: WildSpeciesId =
      r < 0.28
        ? 'sunflower'
        : r < 0.5
        ? 'poppy'
        : r < 0.72
        ? 'delphinium'
        : r < 0.88
        ? 'marigold'
        : 'lavender';
    addFlower(x, z, sp, 1.05);
  }

  // Floating Moon Lotuses on Whispering Pond
  for (let i = 0; i < 34; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = 0.22 + rng() * 0.68;
    const lx = POND_CENTER.x + Math.cos(angle) * POND_CENTER.rx * rad;
    const lz = POND_CENTER.z + Math.sin(angle) * POND_CENTER.rz * rad;
    // Keep clear of the bridge walkway
    if (Math.abs(lx - POND_BRIDGE.x) < 2.2) continue;
    addFlower(lx, lz, 'lotus', 0.92 + rng() * 0.25);
  }

  // Dense open-world floral beds (~980 procedural flowers across all clearings & meadows)
  for (let i = 0; i < 1180; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (WORLD_RADIUS - 2);
    const fx = Math.cos(angle) * rad;
    const fz = -8 + Math.sin(angle) * rad;

    // Keep open limestone paths walkable, though allow occasional playful edge blooms
    const pathD = getDistanceToPath(fx, fz);
    if (pathD < 1.65) continue;

    // Keep out of deep pond water
    const h = getTerrainHeight(fx, fz);
    if (h < WATER_LEVEL - 0.08) continue;

    // Keep slightly clear of tree trunks
    let nearTrunk = false;
    for (let t = 0; t < trees.length; t++) {
      const tr = trees[t];
      if ((fx - tr.x) * (fx - tr.x) + (fz - tr.z) * (fz - tr.z) < 2.1) {
        nearTrunk = true;
        break;
      }
    }
    if (nearTrunk) continue;

    // Natural clumping using noise
    const clump = fbm2D(fx * 0.16 + 2.3, fz * 0.16 - 7.4);
    if (clump < 0.34 && rng() > 0.32) continue;

    const sp = pickSpeciesForLocation(fx, fz, rng);
    const giantBoost =
      Math.hypot(fx - 24, fz + 16) < 13 && (sp === 'sunflower' || sp === 'delphinium')
        ? 1.18
        : 1.0;
    addFlower(fx, fz, sp, giantBoost);
  }

  // 4. Dense swaying 3D grass tufts (~1100 tufts across meadows and banks)
  for (let i = 0; i < 1150; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * (WORLD_RADIUS + 2);
    const gx = Math.cos(angle) * rad;
    const gz = -8 + Math.sin(angle) * rad;
    if (getDistanceToPath(gx, gz) < 1.55) continue;
    const gy = getTerrainHeight(gx, gz);
    if (gy < WATER_LEVEL + 0.03) continue;

    const idx = grass.length;
    grass.push({
      x: gx,
      y: gy,
      z: gz,
      height: 0.42 + rng() * 0.68,
      blades: 3 + Math.floor(rng() * 3),
      phase: rng() * Math.PI * 2,
      bendX: 0,
      bendZ: 0,
      velX: 0,
      velZ: 0,
      hueShift: (rng() - 0.5) * 32,
    });
    registerGrassInBuckets(grassBuckets, idx, gx, gz);
  }

  // 5. Ambient 3D Butterflies (daylight & golden hour companions)
  const butterflyPalettes: Array<[[number, number, number], [number, number, number]]> = [
    [[255, 148, 36], [255, 224, 130]], // Monarch
    [[72, 186, 255], [186, 236, 255]], // Blue Morpho
    [[255, 232, 76], [255, 250, 194]], // Swallowtail
    [[248, 152, 214], [255, 226, 246]], // Rose Wing
    [[235, 248, 236], [176, 244, 198]], // Pearl White
  ];
  const butterflies: ButterflyEntity[] = [];
  for (let i = 0; i < 34; i++) {
    const clearing = CLEARINGS[i % CLEARINGS.length];
    const bx = clearing.x + (rng() - 0.5) * 16;
    const bz = clearing.z + (rng() - 0.5) * 16;
    const by = getWalkableHeight(bx, bz) + 1.1 + rng() * 1.4;
    const pal = butterflyPalettes[i % butterflyPalettes.length];
    butterflies.push({
      x: bx,
      y: by,
      z: bz,
      homeX: clearing.x,
      homeZ: clearing.z,
      vx: 0,
      vy: 0,
      vz: 0,
      wingPhase: rng() * Math.PI * 2,
      rgb: pal[0],
      accentRgb: pal[1],
      wanderAngle: rng() * Math.PI * 2,
    });
  }

  // 6. Ambient 3D Fireflies (dusk & starlit night glow around pond, arches, and clearings)
  const fireflies: FireflyEntity[] = [];
  for (let i = 0; i < 65; i++) {
    const clearing = CLEARINGS[i % CLEARINGS.length];
    const fx = clearing.x + (rng() - 0.5) * 18;
    const fz = clearing.z + (rng() - 0.5) * 18;
    const fy = getWalkableHeight(fx, fz) + 0.65 + rng() * 2.1;
    const warmGold = i % 3 !== 0;
    fireflies.push({
      x: fx,
      y: fy,
      z: fz,
      homeX: fx,
      homeZ: fz,
      phase: rng() * Math.PI * 2,
      speed: 0.6 + rng() * 0.9,
      radius: 1.4 + rng() * 2.6,
      rgb: warmGold ? [218, 255, 112] : [116, 252, 224],
    });
  }

  // 7. Pooled 3D drifting pollen & cherry blossom petals (zero-GC ring pool)
  const pollen: PollenParticle[] = [];
  const pollenChars = ['.', "'", ',', '*', '+'];
  for (let i = 0; i < 160; i++) {
    const isPetal = i < 48;
    const px = (rng() - 0.5) * 44;
    const pz = 18 - rng() * 54;
    const py = getWalkableHeight(px, pz) + 0.4 + rng() * 5.2;
    pollen.push({
      x: px,
      y: py,
      z: pz,
      vx: 0,
      vy: isPetal ? -0.22 - rng() * 0.16 : 0.04 + rng() * 0.08,
      vz: 0,
      life: rng() * 8,
      maxLife: 6 + rng() * 6,
      rgb: isPetal ? [255, 174, 206] : [252, 240, 152],
      charCode: (isPetal ? (i % 2 === 0 ? '*' : '~') : pollenChars[i % pollenChars.length]).charCodeAt(0),
      isBurst: false,
    });
  }

  // Initial time of day: 0.37 (bright warm golden morning — vibrant flowers + long organic shadows!)
  const startTimeOfDay = 0.37;
  const spawnX = 0;
  const spawnZ = 18.2;
  const spawnY = getWalkableHeight(spawnX, spawnZ);

  return {
    time: 0,
    timeOfDay: startTimeOfDay,
    timeSpeed: 1 / 155, // ~2.5 min full day-to-night cycle
    timePaused: false,
    player: {
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      vx: 0,
      vz: 0,
      yaw: 0, // Looking straight North down the limestone path toward the archway & lotus pond
      pitch: -0.04,
      bobPhase: 0,
      bobAmount: 0,
      stepsWalked: 0,
      distanceAccum: 0,
      partingIntensity: 0,
    },
    flowers,
    grass,
    trees,
    arches,
    bridge: POND_BRIDGE,
    butterflies,
    fireflies,
    pollen,
    clearings: CLEARINGS,
    discoveredClearings: new Set<string>(['meadow']),
    currentClearingId: 'meadow',
    recentDiscovery: null,
    selectedSpecies: 'sunflower',
    plantedCount: 0,
    aimTarget: {
      valid: false,
      canPlantHere: false,
      reason: 'out_of_range',
      x: 0,
      y: 0,
      z: 0,
      distance: 0,
    },
    lookAt: null,
    lighting: computeLightingPalette(startTimeOfDay),
    flowerBuckets,
    grassBuckets,
  };
}
