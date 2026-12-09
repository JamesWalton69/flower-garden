export type GameState = 'title' | 'playing' | 'paused';

export type SpeciesId =
  | 'sunflower'
  | 'poppy'
  | 'delphinium'
  | 'lotus'
  | 'marigold'
  | 'orchid';

export type WildSpeciesId = SpeciesId | 'foxglove' | 'lavender';

export interface SpeciesMeta {
  id: SpeciesId;
  name: string;
  key: string;
  role: string;
  primaryHex: string;
  accentHex: string;
  petalRgb: [number, number, number];
  tipRgb: [number, number, number];
  centerRgb: [number, number, number];
  stemRgb: [number, number, number];
  minHeight: number;
  maxHeight: number;
  headRadius: number;
  bioluminescent: number; // 0..1 night glow
}

export const PLANTABLE_SPECIES: SpeciesMeta[] = [
  {
    id: 'sunflower',
    name: 'Giant Sunflower',
    key: '1',
    role: 'Towering golden crown',
    primaryHex: '#facc15',
    accentHex: '#78350f',
    petalRgb: [255, 206, 36],
    tipRgb: [255, 240, 118],
    centerRgb: [122, 62, 22],
    stemRgb: [62, 148, 66],
    minHeight: 2.0,
    maxHeight: 3.1,
    headRadius: 0.42,
    bioluminescent: 0.05,
  },
  {
    id: 'poppy',
    name: 'Crimson Poppy',
    key: '2',
    role: 'Velvet scarlet cup',
    primaryHex: '#f43f5e',
    accentHex: '#4c0519',
    petalRgb: [242, 54, 72],
    tipRgb: [255, 112, 92],
    centerRgb: [56, 20, 44],
    stemRgb: [58, 136, 70],
    minHeight: 0.95,
    maxHeight: 1.55,
    headRadius: 0.28,
    bioluminescent: 0.08,
  },
  {
    id: 'delphinium',
    name: 'Royal Delphinium',
    key: '3',
    role: 'Tall cobalt spire',
    primaryHex: '#6366f1',
    accentHex: '#c7d2fe',
    petalRgb: [86, 116, 255],
    tipRgb: [164, 186, 255],
    centerRgb: [232, 240, 255],
    stemRgb: [52, 134, 82],
    minHeight: 1.75,
    maxHeight: 2.65,
    headRadius: 0.24,
    bioluminescent: 0.25,
  },
  {
    id: 'lotus',
    name: 'Moonlight Lotus',
    key: '4',
    role: 'Night-glowing bloom',
    primaryHex: '#f472b6',
    accentHex: '#67e8f9',
    petalRgb: [250, 132, 194],
    tipRgb: [255, 214, 238],
    centerRgb: [120, 246, 232],
    stemRgb: [46, 158, 116],
    minHeight: 0.65,
    maxHeight: 1.2,
    headRadius: 0.34,
    bioluminescent: 0.92,
  },
  {
    id: 'marigold',
    name: 'Sunset Marigold',
    key: '5',
    role: 'Saffron pom-pom',
    primaryHex: '#fb923c',
    accentHex: '#fef08a',
    petalRgb: [255, 132, 28],
    tipRgb: [255, 198, 66],
    centerRgb: [204, 62, 14],
    stemRgb: [68, 146, 56],
    minHeight: 0.85,
    maxHeight: 1.4,
    headRadius: 0.25,
    bioluminescent: 0.14,
  },
  {
    id: 'orchid',
    name: 'Starlight Orchid',
    key: '6',
    role: 'Luminous pearl crest',
    primaryHex: '#5eead4',
    accentHex: '#fef9c3',
    petalRgb: [108, 245, 208],
    tipRgb: [224, 255, 244],
    centerRgb: [255, 236, 148],
    stemRgb: [54, 152, 112],
    minHeight: 1.25,
    maxHeight: 2.05,
    headRadius: 0.31,
    bioluminescent: 1.0,
  },
];

export const ALL_SPECIES_STYLE: Record<
  WildSpeciesId,
  {
    petalRgb: [number, number, number];
    tipRgb: [number, number, number];
    centerRgb: [number, number, number];
    stemRgb: [number, number, number];
    bioluminescent: number;
    shape: 'disc' | 'cup' | 'spire' | 'lotus' | 'pom' | 'orchid' | 'bell' | 'plume';
  }
> = {
  sunflower: {
    petalRgb: [255, 206, 36],
    tipRgb: [255, 244, 130],
    centerRgb: [176, 98, 34],
    stemRgb: [62, 154, 64],
    bioluminescent: 0.14,
    shape: 'disc',
  },
  poppy: {
    petalRgb: [248, 56, 78],
    tipRgb: [255, 128, 108],
    centerRgb: [108, 36, 78],
    stemRgb: [58, 144, 72],
    bioluminescent: 0.12,
    shape: 'cup',
  },
  delphinium: {
    petalRgb: [84, 116, 255],
    tipRgb: [172, 192, 255],
    centerRgb: [236, 244, 255],
    stemRgb: [48, 132, 82],
    bioluminescent: 0.28,
    shape: 'spire',
  },
  lotus: {
    petalRgb: [252, 128, 194],
    tipRgb: [255, 224, 244],
    centerRgb: [112, 248, 236],
    stemRgb: [42, 158, 114],
    bioluminescent: 0.94,
    shape: 'lotus',
  },
  marigold: {
    petalRgb: [255, 132, 26],
    tipRgb: [255, 204, 72],
    centerRgb: [198, 58, 16],
    stemRgb: [64, 146, 54],
    bioluminescent: 0.14,
    shape: 'pom',
  },
  orchid: {
    petalRgb: [104, 246, 210],
    tipRgb: [228, 255, 248],
    centerRgb: [255, 236, 142],
    stemRgb: [50, 152, 110],
    bioluminescent: 1.0,
    shape: 'orchid',
  },
  foxglove: {
    petalRgb: [232, 102, 178],
    tipRgb: [255, 186, 224],
    centerRgb: [255, 236, 178],
    stemRgb: [58, 142, 72],
    bioluminescent: 0.22,
    shape: 'bell',
  },
  lavender: {
    petalRgb: [168, 126, 252],
    tipRgb: [216, 194, 255],
    centerRgb: [122, 84, 214],
    stemRgb: [78, 138, 92],
    bioluminescent: 0.18,
    shape: 'plume',
  },
};

export interface FlowerEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  species: WildSpeciesId;
  height: number;
  headRadius: number;
  phase: number;
  leanX: number;
  leanZ: number;
  // Tactile spring parting state
  bendX: number;
  bendZ: number;
  velX: number;
  velZ: number;
  // 0..1 sprout/bloom growth (1 for pre-existing world flowers)
  growth: number;
  playerPlanted: boolean;
  tintShift: number;
}

export interface GrassTuft {
  x: number;
  y: number;
  z: number;
  height: number;
  blades: number;
  phase: number;
  bendX: number;
  bendZ: number;
  velX: number;
  velZ: number;
  hueShift: number;
}

export type TreeKind = 'cherry' | 'willow' | 'cypress' | 'ginkgo';

export interface TreeEntity {
  x: number;
  y: number;
  z: number;
  kind: TreeKind;
  trunkHeight: number;
  trunkRadius: number;
  canopyRadius: number;
  phase: number;
  seed: number;
}

export interface LanternArch {
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  height: number;
}

export interface PondBridge {
  x: number;
  zStart: number;
  zEnd: number;
  width: number;
  archHeight: number;
}

export interface ButterflyEntity {
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  vx: number;
  vy: number;
  vz: number;
  wingPhase: number;
  rgb: [number, number, number];
  accentRgb: [number, number, number];
  wanderAngle: number;
}

export interface FireflyEntity {
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  phase: number;
  speed: number;
  radius: number;
  rgb: [number, number, number];
}

export interface PollenParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  rgb: [number, number, number];
  charCode: number;
  isBurst: boolean;
}

export interface ClearingRegion {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  hidden: boolean;
}

export interface LightingPalette {
  timeOfDay: number; // 0..1 (0=midnight, 0.25=dawn, 0.5=noon, 0.75=dusk)
  phaseName: string;
  clockText: string;
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  sunElevation: number; // -1..1
  dayFactor: number; // 0..1
  twilightFactor: number; // 0..1
  nightFactor: number; // 0..1
  sunRgb: [number, number, number];
  ambientRgb: [number, number, number];
  horizonRgb: [number, number, number];
  waterTint: [number, number, number];
  starAlpha: number;
  fireflyAlpha: number;
  butterflyAlpha: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  bobPhase: number;
  bobAmount: number;
  stepsWalked: number;
  distanceAccum: number;
  partingIntensity: number; // 0..1 when pushing through dense flowers
}

export type AimReason = 'soil' | 'water_ok' | 'water_lotus_only' | 'out_of_range';

export interface AimTarget {
  valid: boolean;
  canPlantHere: boolean;
  reason: AimReason;
  x: number;
  y: number;
  z: number;
  distance: number;
}

export interface LookAtInfo {
  label: string;
  detail: string;
  accentHex: string;
}

export interface MinimapFlowerDot {
  x: number;
  z: number;
  color: string;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  sprint: boolean;
  // Analog mobile joystick axes (-1..1 each); blended with keyboard input
  analogX?: number;
  analogY?: number;
}

export interface GardenWorld {
  time: number;
  timeOfDay: number; // 0..1
  timeSpeed: number;
  timePaused: boolean;
  player: PlayerState;
  flowers: FlowerEntity[];
  grass: GrassTuft[];
  trees: TreeEntity[];
  arches: LanternArch[];
  bridge: PondBridge;
  butterflies: ButterflyEntity[];
  fireflies: FireflyEntity[];
  pollen: PollenParticle[];
  clearings: ClearingRegion[];
  discoveredClearings: Set<string>;
  currentClearingId: string;
  recentDiscovery: { name: string; subtitle: string; timer: number } | null;
  selectedSpecies: SpeciesId;
  plantedCount: number;
  aimTarget: AimTarget;
  lookAt: LookAtInfo | null;
  lighting: LightingPalette;
  // Spatial buckets for fast rendering & parting queries
  flowerBuckets: Map<number, number[]>;
  grassBuckets: Map<number, number[]>;
}

export interface ClearingProgressItem {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  discovered: boolean;
  hidden: boolean;
}

export interface HudSnapshot {
  regionName: string;
  regionSubtitle: string;
  discoveredCount: number;
  totalClearings: number;
  clearings: ClearingProgressItem[];
  plantedCount: number;
  plantedDots: MinimapFlowerDot[];
  phaseName: string;
  clockText: string;
  selectedSpecies: SpeciesId;
  canPlant: boolean;
  aimReason: AimReason;
  lookAt: LookAtInfo | null;
  partingActive: boolean;
  discoveryBanner: { name: string; subtitle: string } | null;
  stepsWalked: number;
  pointerLocked: boolean;
  playerCoords: { x: number; z: number; yaw: number };
  nearestUndiscovered: { name: string; distance: number; relativeAngle: number } | null;
  // Performance readout (shown when perf HUD is enabled)
  fps: number;
  qualityPct: number;
}

/** Persisted garden save (localStorage). Wild flora regenerates deterministically. */
export interface GardenSaveData {
  version: 1;
  savedAt: number;
  timeOfDay: number;
  selectedSpecies: SpeciesId;
  plantedCount: number;
  stepsWalked: number;
  discoveredClearings: string[];
  player: { x: number; z: number; yaw: number; pitch: number };
  plantedFlowers: Array<{
    x: number;
    y: number;
    z: number;
    species: SpeciesId;
    height: number;
    headRadius: number;
    phase: number;
    leanX: number;
    leanZ: number;
    tintShift: number;
  }>;
}

export interface PersistedSettings {
  muted: boolean;
  showMinimap: boolean;
  showPerf: boolean;
}

export const WORLD_RADIUS = 50;
export const WATER_LEVEL = -0.32;
export const EYE_HEIGHT = 1.56;
export const BUCKET_SIZE = 6;
