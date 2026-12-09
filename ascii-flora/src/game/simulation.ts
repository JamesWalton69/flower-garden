import {
  ALL_SPECIES_STYLE,
  BUCKET_SIZE,
  EYE_HEIGHT,
  GardenWorld,
  InputState,
  LightingPalette,
  LookAtInfo,
  PLANTABLE_SPECIES,
  SpeciesId,
  WATER_LEVEL,
  WildSpeciesId,
  WORLD_RADIUS,
} from './types';
import {
  bucketKey,
  clamp,
  damp,
  getWindAt,
  lerp,
  lerpRgb,
  smoothstep,
} from './math';
import {
  getTerrainHeight,
  getWalkableHeight,
  registerFlowerInBuckets,
} from './worldGen';

export interface SimStepEvents {
  plantedSpecies: SpeciesId | null;
  discoveredClearing: { name: string; subtitle: string } | null;
  footstep: boolean;
  partingStrength: number;
}

export function computeLightingPalette(timeOfDay: number): LightingPalette {
  const t = ((timeOfDay % 1) + 1) % 1;
  // Angle where 0.25 = sunrise (horizon east), 0.5 = noon (zenith), 0.75 = sunset (horizon west)
  const sunAngle = (t - 0.25) * Math.PI * 2;
  const sunEl = Math.sin(sunAngle);
  const sunHoriz = Math.cos(sunAngle);

  // Tilt sun arc slightly South so northern views get rich cross-lighting
  const sunDirRaw: [number, number, number] = [sunHoriz * 0.92, sunEl, 0.38];
  const sunLen = Math.hypot(sunDirRaw[0], sunDirRaw[1], sunDirRaw[2]) || 1;
  const sunDir: [number, number, number] = [
    sunDirRaw[0] / sunLen,
    sunDirRaw[1] / sunLen,
    sunDirRaw[2] / sunLen,
  ];
  const moonDir: [number, number, number] = [-sunDir[0], -sunDir[1], -sunDir[2]];

  const dayFactor = smoothstep(-0.08, 0.24, sunEl);
  const twilightFactor = Math.exp(-Math.pow((sunEl - 0.04) / 0.16, 2));
  const nightFactor = 1 - smoothstep(-0.18, 0.12, sunEl);

  const noonSun: [number, number, number] = [255, 248, 224];
  const goldenSun: [number, number, number] = [255, 168, 86];
  const moonLight: [number, number, number] = [132, 168, 238];

  let sunRgb = lerpRgb(moonLight, noonSun, dayFactor);
  sunRgb = lerpRgb(sunRgb, goldenSun, twilightFactor * 0.85);

  const dayAmbient: [number, number, number] = [108, 128, 114];
  const goldenAmbient: [number, number, number] = [118, 84, 88];
  const nightAmbient: [number, number, number] = [44, 62, 102];

  let ambientRgb = lerpRgb(nightAmbient, dayAmbient, dayFactor);
  ambientRgb = lerpRgb(ambientRgb, goldenAmbient, twilightFactor * 0.65);

  const dayHorizon: [number, number, number] = [68, 116, 152];
  const goldenHorizon: [number, number, number] = [178, 92, 68];
  const nightHorizon: [number, number, number] = [22, 34, 64];

  let horizonRgb = lerpRgb(nightHorizon, dayHorizon, dayFactor);
  horizonRgb = lerpRgb(horizonRgb, goldenHorizon, twilightFactor * 0.9);

  const dayWater: [number, number, number] = [48, 156, 198];
  const goldenWater: [number, number, number] = [194, 118, 92];
  const nightWater: [number, number, number] = [34, 78, 134];
  let waterTint = lerpRgb(nightWater, dayWater, dayFactor);
  waterTint = lerpRgb(waterTint, goldenWater, twilightFactor * 0.72);

  // Format 24h clock
  const totalMinutes = Math.floor(t * 24 * 60);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const clockText = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

  let phaseName = 'Starlit Night';
  if (t >= 0.21 && t < 0.31) phaseName = 'Dawn';
  else if (t >= 0.31 && t < 0.44) phaseName = 'Morning';
  else if (t >= 0.44 && t < 0.63) phaseName = 'High Noon';
  else if (t >= 0.63 && t < 0.74) phaseName = 'Golden Hour';
  else if (t >= 0.74 && t < 0.83) phaseName = 'Twilight';

  return {
    timeOfDay: t,
    phaseName,
    clockText,
    sunDir,
    moonDir,
    sunElevation: sunEl,
    dayFactor,
    twilightFactor,
    nightFactor,
    sunRgb,
    ambientRgb,
    horizonRgb,
    waterTint,
    starAlpha: smoothstep(0.18, 0.75, nightFactor),
    fireflyAlpha: smoothstep(0.12, 0.68, nightFactor + twilightFactor * 0.45),
    butterflyAlpha: smoothstep(0.15, 0.65, dayFactor + twilightFactor * 0.35),
  };
}

export function cycleTimePreset(current: number): number {
  // Morning (0.37) -> High Noon (0.52) -> Golden Hour (0.71) -> Starlit Night (0.94) -> Dawn (0.26)
  const presets = [0.37, 0.52, 0.71, 0.94, 0.26];
  for (let i = 0; i < presets.length; i++) {
    if (Math.abs(current - presets[i]) < 0.06) {
      return presets[(i + 1) % presets.length];
    }
  }
  return presets[2]; // jump to Golden Hour first if between presets
}

const SPECIES_DISPLAY_INFO: Record<
  WildSpeciesId,
  { name: string; detail: string; accentHex: string }
> = {
  sunflower: { name: 'Giant Sunflower', detail: 'Towering golden bloom', accentHex: '#facc15' },
  poppy: { name: 'Crimson Poppy', detail: 'Velvet scarlet blossom', accentHex: '#fb7185' },
  delphinium: { name: 'Royal Delphinium', detail: 'Cobalt-indigo floral spire', accentHex: '#818cf8' },
  lotus: { name: 'Moonlight Lotus', detail: 'Bioluminescent pond flower', accentHex: '#f472b6' },
  marigold: { name: 'Sunset Marigold', detail: 'Saffron pom-pom cluster', accentHex: '#fb923c' },
  orchid: { name: 'Starlight Orchid', detail: 'Luminous night-blooming crest', accentHex: '#5eead4' },
  foxglove: { name: 'Wisteria Foxglove', detail: 'Arching rose-violet bells', accentHex: '#f0abfc' },
  lavender: { name: 'Wild Lavender', detail: 'Fragrant lilac pathway plume', accentHex: '#c4b5fd' },
};

const TREE_DISPLAY_INFO = {
  cherry: { name: 'Weeping Cherry Tree', detail: 'Drifting sakura blossoms', accentHex: '#f9a8d4' },
  willow: { name: 'Weeping Willow', detail: 'Swaying emerald curtain vines', accentHex: '#86efac' },
  ginkgo: { name: 'Golden Ginkgo Tree', detail: 'Sunlit amber fan canopy', accentHex: '#fde047' },
  cypress: { name: 'Ancient Cypress', detail: 'Sculptural evergreen spire', accentHex: '#4ade80' },
};

export function computeLookAtTarget(world: GardenWorld): void {
  const p = world.player;
  const eyeY = p.y + EYE_HEIGHT + p.bobAmount;
  const cosP = Math.cos(p.pitch);
  const fwdX = Math.sin(p.yaw) * cosP;
  const fwdY = Math.sin(p.pitch);
  const fwdZ = -Math.cos(p.yaw) * cosP;

  let bestScore = 0.965; // tight cone near crosshair
  let bestInfo: LookAtInfo | null = null;

  // 1. Check nearby flowers in 3x3 spatial buckets
  const pbx = Math.floor(p.x / BUCKET_SIZE);
  const pbz = Math.floor(p.z / BUCKET_SIZE);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const list = world.flowerBuckets.get(bucketKey(pbx + dx, pbz + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const fl = world.flowers[list[i]];
        const vx = fl.x - p.x;
        const vy = fl.y + fl.height * 0.85 - eyeY;
        const vz = fl.z - p.z;
        const dist = Math.hypot(vx, vy, vz);
        if (dist < 0.4 || dist > 8.5) continue;
        const align = (vx * fwdX + vy * fwdY + vz * fwdZ) / dist;
        if (align > bestScore) {
          bestScore = align;
          const info = SPECIES_DISPLAY_INFO[fl.species];
          bestInfo = {
            label: info.name,
            detail: fl.playerPlanted
              ? `Planted by you · ${fl.height.toFixed(1)}m tall`
              : `${info.detail} · ${fl.height.toFixed(1)}m`,
            accentHex: info.accentHex,
          };
        }
      }
    }
  }

  // 2. Check nearby landmark trees
  for (let i = 0; i < world.trees.length; i++) {
    const tr = world.trees[i];
    const vx = tr.x - p.x;
    const vy = tr.y + tr.trunkHeight * 0.85 - eyeY;
    const vz = tr.z - p.z;
    const dist = Math.hypot(vx, vy, vz);
    if (dist < 1.2 || dist > 18) continue;
    const align = (vx * fwdX + vy * fwdY + vz * fwdZ) / dist;
    if (align > Math.max(bestScore, 0.945)) {
      bestScore = align;
      const info = TREE_DISPLAY_INFO[tr.kind];
      bestInfo = {
        label: info.name,
        detail: `${info.detail} · ${Math.round(dist)}m`,
        accentHex: info.accentHex,
      };
    }
  }

  // 3. Check lantern archways
  for (let i = 0; i < world.arches.length; i++) {
    const arch = world.arches[i];
    const vx = arch.x - p.x;
    const vy = arch.y + arch.height * 0.65 - eyeY;
    const vz = arch.z - p.z;
    const dist = Math.hypot(vx, vy, vz);
    if (dist < 1 || dist > 15) continue;
    const align = (vx * fwdX + vy * fwdY + vz * fwdZ) / dist;
    if (align > Math.max(bestScore, 0.955)) {
      bestScore = align;
      bestInfo = {
        label: 'Stone Lantern Archway',
        detail: 'Marks a winding garden threshold',
        accentHex: '#fde047',
      };
    }
  }

  // 4. Fallback: identify shimmering pond water or cedar bridge under aim
  if (!bestInfo && world.aimTarget.valid) {
    const { x, z } = world.aimTarget;
    if (
      Math.abs(x - world.bridge.x) <= world.bridge.width * 0.6 &&
      z <= world.bridge.zStart &&
      z >= world.bridge.zEnd
    ) {
      bestInfo = {
        label: 'Cedar Footbridge',
        detail: 'Spans Whispering Lotus Pond',
        accentHex: '#fdba74',
      };
    } else if (getTerrainHeight(x, z) < WATER_LEVEL - 0.08) {
      bestInfo = {
        label: 'Whispering Lotus Pond',
        detail: 'Shimmering koi waters · plant Moonlight Lotus [4] here',
        accentHex: '#38bdf8',
      };
    }
  }

  world.lookAt = bestInfo;
}

export function getNearestUndiscoveredClearing(
  world: GardenWorld
): { name: string; distance: number; relativeAngle: number } | null {
  let best: { name: string; distance: number; relativeAngle: number } | null = null;
  const p = world.player;

  for (let i = 0; i < world.clearings.length; i++) {
    const c = world.clearings[i];
    if (world.discoveredClearings.has(c.id)) continue;
    const dx = c.x - p.x;
    const dz = c.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (!best || dist < best.distance) {
      const targetYaw = Math.atan2(dx, -dz);
      let rel = targetYaw - p.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      best = {
        name: c.name,
        distance: Math.round(dist),
        relativeAngle: rel,
      };
    }
  }

  return best;
}

/**
 * Instantly relocate the gardener to a discovered clearing's heart.
 * Returns false when the clearing has not been discovered yet.
 */
export function fastTravelTo(world: GardenWorld, clearingId: string): boolean {
  const clearing = world.clearings.find((c) => c.id === clearingId);
  if (!clearing || !world.discoveredClearings.has(clearingId)) return false;

  const p = world.player;
  // Step slightly off the exact center so we never materialise inside a trunk
  const offsetX = Math.sin(clearingId.length * 2.4) * 1.2;
  const offsetZ = Math.cos(clearingId.length * 1.7) * 1.2;
  p.x = clearing.x + offsetX;
  p.z = clearing.z + offsetZ;
  p.y = getWalkableHeight(p.x, p.z);
  p.vx = 0;
  p.vz = 0;
  p.bobAmount = 0;
  p.bobPhase = 0;

  computeAimTarget(world);
  computeLookAtTarget(world);
  return true;
}

export function computeAimTarget(world: GardenWorld): void {
  const { player } = world;
  const eyeY = player.y + EYE_HEIGHT + player.bobAmount;
  const cosP = Math.cos(player.pitch);
  const dx = Math.sin(player.yaw) * cosP;
  const dy = Math.sin(player.pitch);
  const dz = -Math.cos(player.yaw) * cosP;

  // Raymarch forward 1.6m..7.8m to find ground intersection
  let found = false;
  let hitX = 0;
  let hitY = 0;
  let hitZ = 0;
  let hitD = 0;

  if (dy < 0.14) {
    for (let d = 1.6; d <= 7.8; d += 0.2) {
      const rx = player.x + dx * d;
      const ry = eyeY + dy * d;
      const rz = player.z + dz * d;
      const groundY = getTerrainHeight(rx, rz);
      const surfY = Math.max(groundY, WATER_LEVEL);
      if (ry <= surfY + 0.08) {
        hitX = rx;
        hitY = Math.max(groundY, WATER_LEVEL - 0.02);
        hitZ = rz;
        hitD = d;
        found = true;
        break;
      }
    }
  }

  // Fallback: if player is looking level ahead, offer a comfortable planting spot 3.2m ahead!
  if (!found && Math.abs(player.pitch) < 0.36) {
    const d = 3.1;
    const rx = player.x + Math.sin(player.yaw) * d;
    const rz = player.z - Math.cos(player.yaw) * d;
    const groundY = getTerrainHeight(rx, rz);
    if (Math.hypot(rx, rz + 8) < WORLD_RADIUS - 1.5) {
      hitX = rx;
      hitY = Math.max(groundY, WATER_LEVEL - 0.02);
      hitZ = rz;
      hitD = d;
      found = true;
    }
  }

  let canPlantHere = false;
  let reason: GardenWorld['aimTarget']['reason'] = 'out_of_range';
  if (found) {
    const isWater = getTerrainHeight(hitX, hitZ) < WATER_LEVEL - 0.1;
    if (isWater) {
      if (world.selectedSpecies === 'lotus') {
        canPlantHere = true;
        reason = 'water_ok';
      } else {
        canPlantHere = false;
        reason = 'water_lotus_only';
      }
    } else {
      canPlantHere = true;
      reason = 'soil';
    }
  }

  world.aimTarget.valid = found;
  world.aimTarget.canPlantHere = canPlantHere;
  world.aimTarget.reason = reason;
  world.aimTarget.x = hitX;
  world.aimTarget.y = hitY;
  world.aimTarget.z = hitZ;
  world.aimTarget.distance = hitD;
}

export function plantFlowerAtAim(world: GardenWorld): boolean {
  computeAimTarget(world);
  if (!world.aimTarget.valid || !world.aimTarget.canPlantHere) return false;

  const { x, y, z } = world.aimTarget;
  const speciesMeta =
    PLANTABLE_SPECIES.find((s) => s.id === world.selectedSpecies) ?? PLANTABLE_SPECIES[0];

  // Keep player-planted garden count bounded cleanly for guaranteed 60fps
  if (world.flowers.length >= 1650) {
    return false;
  }

  const seedFrac = ((Math.sin(x * 12.9898 + z * 78.233 + world.time) * 43758.5453) % 1 + 1) % 1;
  const height = lerp(speciesMeta.minHeight, speciesMeta.maxHeight, seedFrac);
  const id = world.flowers.length;

  world.flowers.push({
    id,
    x,
    y: speciesMeta.id === 'lotus' && y < WATER_LEVEL ? WATER_LEVEL - 0.02 : y,
    z,
    species: speciesMeta.id,
    height,
    headRadius: speciesMeta.headRadius * (0.94 + seedFrac * 0.2),
    phase: world.time * 1.7 + seedFrac * Math.PI * 2,
    leanX: (seedFrac - 0.5) * 0.16,
    leanZ: (((seedFrac * 7.3) % 1) - 0.5) * 0.16,
    bendX: 0,
    bendZ: 0,
    velX: 0,
    velZ: 0,
    growth: 0.04, // Sprouts & blooms smoothly!
    playerPlanted: true,
    tintShift: (seedFrac - 0.5) * 18,
  });

  registerFlowerInBuckets(world.flowerBuckets, id, x, z);
  world.plantedCount += 1;

  // Emit celebratory botanical pollen burst from the newly planted bloom
  const style = ALL_SPECIES_STYLE[speciesMeta.id];
  spawnPollenBurst(world, x, y + 0.35, z, style.tipRgb, 14);
  return true;
}

export function spawnPollenBurst(
  world: GardenWorld,
  x: number,
  y: number,
  z: number,
  rgb: [number, number, number],
  count: number
): void {
  let spawned = 0;
  const burstChars = ['*', '+', '.', "'"];
  for (let i = 0; i < world.pollen.length && spawned < count; i++) {
    const p = world.pollen[i];
    if (!p.isBurst || p.life >= p.maxLife) {
      const ang = (spawned / count) * Math.PI * 2 + world.time;
      const spd = 0.65 + ((spawned * 37) % 10) * 0.08;
      p.x = x + Math.cos(ang) * 0.18;
      p.y = y + ((spawned % 3) * 0.12);
      p.z = z + Math.sin(ang) * 0.18;
      p.vx = Math.cos(ang) * spd;
      p.vy = 0.75 + ((spawned * 19) % 10) * 0.1;
      p.vz = Math.sin(ang) * spd;
      p.life = 0;
      p.maxLife = 1.4 + ((spawned * 13) % 10) * 0.12;
      p.rgb = [rgb[0], rgb[1], rgb[2]];
      p.charCode = burstChars[spawned % burstChars.length].charCodeAt(0);
      p.isBurst = true;
      spawned++;
    }
  }
}

export function stepTitleCamera(world: GardenWorld, dt: number): void {
  const clampedDt = Math.min(dt, 0.05);
  world.time += clampedDt;
  if (!world.timePaused) {
    world.timeOfDay = (world.timeOfDay + clampedDt * world.timeSpeed * 0.65) % 1;
    world.lighting = computeLightingPalette(world.timeOfDay);
  }

  // Smooth scenic camera flyover gliding over the Sunlit Meadow, Archway & Lotus Pond
  const t = world.time * 0.11;
  const camX = Math.sin(t) * 11.5;
  const camZ = 14.5 - Math.cos(t * 0.7) * 9.5;
  const lookX = Math.sin(t * 0.6) * 2.5;
  const lookZ = -7.5;

  world.player.x = camX;
  world.player.z = camZ;
  world.player.y = getWalkableHeight(camX, camZ) + 1.35 + Math.sin(t * 1.4) * 0.25;
  world.player.yaw = Math.atan2(lookX - camX, -(lookZ - camZ));
  world.player.pitch = -0.14;
  world.player.bobAmount = 0;

  stepAmbientLife(world, clampedDt);
}

export function stepGardenSimulation(
  world: GardenWorld,
  input: InputState,
  rawDt: number
): SimStepEvents {
  const dt = Math.min(rawDt, 0.05);
  world.time += dt;

  const events: SimStepEvents = {
    plantedSpecies: null,
    discoveredClearing: null,
    footstep: false,
    partingStrength: 0,
  };

  if (!world.timePaused) {
    world.timeOfDay = (world.timeOfDay + dt * world.timeSpeed) % 1;
    world.lighting = computeLightingPalette(world.timeOfDay);
  }

  const p = world.player;

  // Keyboard smooth turning (ArrowLeft / ArrowRight)
  const turnSpeed = 2.05;
  if (input.turnLeft) p.yaw -= turnSpeed * dt;
  if (input.turnRight) p.yaw += turnSpeed * dt;

  // First-person movement vector (keyboard + analog mobile joystick blended)
  const analogX = clamp(input.analogX ?? 0, -1, 1);
  const analogY = clamp(input.analogY ?? 0, -1, 1);
  let moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0) + analogY;
  let moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0) + analogX;
  const moveLen = Math.hypot(moveForward, moveRight);
  if (moveLen > 1) {
    moveForward /= moveLen;
    moveRight /= moveLen;
  }

  // Full joystick deflection triggers a sprint on touch devices
  const sprinting = input.sprint || Math.hypot(analogX, analogY) > 0.92;
  const maxSpeed = sprinting ? 7.6 : 4.7;
  const sinY = Math.sin(p.yaw);
  const cosY = Math.cos(p.yaw);
  const targetVx = (sinY * moveForward + cosY * moveRight) * maxSpeed;
  const targetVz = (-cosY * moveForward + sinY * moveRight) * maxSpeed;

  p.vx = damp(p.vx, targetVx, 11, dt);
  p.vz = damp(p.vz, targetVz, 11, dt);

  let nextX = p.x + p.vx * dt;
  let nextZ = p.z + p.vz * dt;

  // Soft collision against tree trunks
  for (let i = 0; i < world.trees.length; i++) {
    const tr = world.trees[i];
    const minD = tr.trunkRadius + 0.45;
    const dx = nextX - tr.x;
    const dz = nextZ - tr.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minD * minD && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      nextX = tr.x + (dx / d) * minD;
      nextZ = tr.z + (dz / d) * minD;
    }
  }

  // Soft boundary around open-world garden valley perimeter
  const centerDx = nextX;
  const centerDz = nextZ + 8;
  const centerDist = Math.hypot(centerDx, centerDz);
  if (centerDist > WORLD_RADIUS - 1.5) {
    const scale = (WORLD_RADIUS - 1.5) / centerDist;
    nextX = centerDx * scale;
    nextZ = -8 + centerDz * scale;
  }

  const movedDist = Math.hypot(nextX - p.x, nextZ - p.z);
  p.x = nextX;
  p.z = nextZ;

  const targetY = getWalkableHeight(p.x, p.z);
  p.y = damp(p.y, targetY, 14, dt);

  // Distance-synced head bob & footstep trigger (zero skating!)
  if (movedDist > 0.002) {
    p.bobPhase += movedDist * 2.25;
    p.distanceAccum += movedDist;
    if (p.distanceAccum >= 1.55) {
      p.distanceAccum -= 1.55;
      p.stepsWalked += 1;
      events.footstep = true;
    }
    p.bobAmount = damp(p.bobAmount, Math.sin(p.bobPhase) * 0.055, 16, dt);
  } else {
    p.bobAmount = damp(p.bobAmount, Math.sin(world.time * 1.4) * 0.012, 8, dt);
  }

  // Tactile flower & grass parting physics:
  // 1) Push nearby flowers/grass away from the player
  // 2) Relax every deflected stem back upright even after player leaves its bucket
  const pbx = Math.floor(p.x / BUCKET_SIZE);
  const pbz = Math.floor(p.z / BUCKET_SIZE);
  let partingSum = 0;

  const partRadius = 1.85;
  const partRadiusSq = partRadius * partRadius;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const key = bucketKey(pbx + dx, pbz + dz);

      const fList = world.flowerBuckets.get(key);
      if (fList) {
        for (let i = 0; i < fList.length; i++) {
          const fl = world.flowers[fList[i]];
          const rx = fl.x - p.x;
          const rz = fl.z - p.z;
          const distSq = rx * rx + rz * rz;
          if (distSq < partRadiusSq && distSq > 1e-5) {
            const d = Math.sqrt(distSq);
            const push = (1 - d / partRadius) * 1.6;
            const targetBx = (rx / d) * push;
            const targetBz = (rz / d) * push;
            const ax = (targetBx - fl.bendX) * 42 - fl.velX * 6.5;
            const az = (targetBz - fl.bendZ) * 42 - fl.velZ * 6.5;
            fl.velX += ax * dt;
            fl.velZ += az * dt;
            partingSum += push * (movedDist > 0.005 ? 1 : 0.3);

            if (
              movedDist > 0.018 &&
              d < 1.05 &&
              (Math.floor(world.time * 30) + fl.id) % 17 === 0
            ) {
              const style = ALL_SPECIES_STYLE[fl.species];
              spawnPollenBurst(world, fl.x, fl.y + fl.height * 0.78, fl.z, style.tipRgb, 2);
            }
          }
        }
      }

      const gList = world.grassBuckets.get(key);
      if (gList) {
        for (let i = 0; i < gList.length; i++) {
          const gr = world.grass[gList[i]];
          const rx = gr.x - p.x;
          const rz = gr.z - p.z;
          const distSq = rx * rx + rz * rz;
          if (distSq < 1.5 * 1.5 && distSq > 1e-5) {
            const d = Math.sqrt(distSq);
            const push = (1 - d / 1.5) * 1.3;
            const targetBx = (rx / d) * push;
            const targetBz = (rz / d) * push;
            gr.velX += ((targetBx - gr.bendX) * 44 - gr.velX * 6.5) * dt;
            gr.velZ += ((targetBz - gr.bendZ) * 44 - gr.velZ * 6.5) * dt;
          }
        }
      }
    }
  }

  // Integrate & relax any non-resting flower/grass spring across the world
  for (let i = 0; i < world.flowers.length; i++) {
    const fl = world.flowers[i];
    if (
      fl.bendX !== 0 ||
      fl.bendZ !== 0 ||
      fl.velX !== 0 ||
      fl.velZ !== 0
    ) {
      const rx = fl.x - p.x;
      const rz = fl.z - p.z;
      if (rx * rx + rz * rz >= partRadiusSq) {
        fl.velX += (-fl.bendX * 26 - fl.velX * 5.8) * dt;
        fl.velZ += (-fl.bendZ * 26 - fl.velZ * 5.8) * dt;
      }
      fl.bendX = clamp(fl.bendX + fl.velX * dt, -1.5, 1.5);
      fl.bendZ = clamp(fl.bendZ + fl.velZ * dt, -1.5, 1.5);
      if (
        Math.abs(fl.bendX) < 0.002 &&
        Math.abs(fl.bendZ) < 0.002 &&
        Math.abs(fl.velX) < 0.002 &&
        Math.abs(fl.velZ) < 0.002
      ) {
        fl.bendX = 0;
        fl.bendZ = 0;
        fl.velX = 0;
        fl.velZ = 0;
      }
    }
  }

  for (let i = 0; i < world.grass.length; i++) {
    const gr = world.grass[i];
    if (
      gr.bendX !== 0 ||
      gr.bendZ !== 0 ||
      gr.velX !== 0 ||
      gr.velZ !== 0
    ) {
      const rx = gr.x - p.x;
      const rz = gr.z - p.z;
      if (rx * rx + rz * rz >= 1.5 * 1.5) {
        gr.velX += (-gr.bendX * 28 - gr.velX * 6.2) * dt;
        gr.velZ += (-gr.bendZ * 28 - gr.velZ * 6.2) * dt;
      }
      gr.bendX = clamp(gr.bendX + gr.velX * dt, -1.3, 1.3);
      gr.bendZ = clamp(gr.bendZ + gr.velZ * dt, -1.3, 1.3);
      if (
        Math.abs(gr.bendX) < 0.002 &&
        Math.abs(gr.bendZ) < 0.002 &&
        Math.abs(gr.velX) < 0.002 &&
        Math.abs(gr.velZ) < 0.002
      ) {
        gr.bendX = 0;
        gr.bendZ = 0;
        gr.velX = 0;
        gr.velZ = 0;
      }
    }
  }

  p.partingIntensity = damp(p.partingIntensity, clamp(partingSum * 0.35, 0, 1), 8, dt);
  events.partingStrength = p.partingIntensity;

  // Grow recently planted flowers smoothly to full bloom
  for (let i = world.flowers.length - 1; i >= 0; i--) {
    const fl = world.flowers[i];
    if (fl.growth < 1) {
      fl.growth = Math.min(1, fl.growth + dt * 0.72);
    } else if (!fl.playerPlanted) {
      // Pre-existing flowers are all before player-planted flowers
      break;
    }
  }

  // Update clearing presence & hidden clearing discovery
  let nearestClearing = world.clearings[0];
  let nearestDist = Infinity;
  for (let i = 0; i < world.clearings.length; i++) {
    const c = world.clearings[i];
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearestClearing = c;
    }
    if (d <= c.radius && !world.discoveredClearings.has(c.id)) {
      world.discoveredClearings.add(c.id);
      world.recentDiscovery = { name: c.name, subtitle: c.subtitle, timer: 4.5 };
      events.discoveredClearing = { name: c.name, subtitle: c.subtitle };
      spawnPollenBurst(world, p.x, p.y + 1.8, p.z, [255, 244, 158], 18);
    }
  }
  world.currentClearingId =
    nearestDist <= nearestClearing.radius + 4 ? nearestClearing.id : 'garden';

  if (world.recentDiscovery) {
    world.recentDiscovery.timer -= dt;
    if (world.recentDiscovery.timer <= 0) {
      world.recentDiscovery = null;
    }
  }

  computeAimTarget(world);
  computeLookAtTarget(world);
  stepAmbientLife(world, dt);

  return events;
}

function stepAmbientLife(world: GardenWorld, dt: number): void {
  const { player, time } = world;

  // Butterflies flutter gently around clearings and shy away slightly when player approaches
  for (let i = 0; i < world.butterflies.length; i++) {
    const b = world.butterflies[i];
    b.wingPhase += dt * (11.5 + (i % 4) * 1.4);
    b.wanderAngle += Math.sin(time * 0.9 + i * 2.1) * dt * 1.6;

    let tx = Math.cos(b.wanderAngle) * 1.45;
    let tz = Math.sin(b.wanderAngle) * 1.45;

    // Gentle homing pull toward clearing
    const hx = b.homeX - b.x;
    const hz = b.homeZ - b.z;
    const hDist = Math.hypot(hx, hz);
    if (hDist > 11) {
      tx += (hx / hDist) * 1.8;
      tz += (hz / hDist) * 1.8;
    }

    // Playful flutter away if player walks very close
    const px = b.x - player.x;
    const pz = b.z - player.z;
    const pDist = Math.hypot(px, pz);
    if (pDist < 2.6 && pDist > 0.05) {
      tx += (px / pDist) * 2.4;
      tz += (pz / pDist) * 2.4;
    }

    b.vx = damp(b.vx, tx, 3.5, dt);
    b.vz = damp(b.vz, tz, 3.5, dt);
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const groundY = getWalkableHeight(b.x, b.z);
    const desiredY = groundY + 1.2 + Math.sin(time * 2.4 + i) * 0.55;
    b.y = damp(b.y, desiredY, 3, dt);
  }

  // Fireflies orbit gently above meadows, pond & clearings
  for (let i = 0; i < world.fireflies.length; i++) {
    const f = world.fireflies[i];
    const t = time * f.speed + f.phase;
    f.x = f.homeX + Math.sin(t) * f.radius + Math.cos(t * 0.57) * 0.7;
    f.z = f.homeZ + Math.cos(t * 0.85) * f.radius;
    const g = getWalkableHeight(f.x, f.z);
    f.y = g + 0.75 + (Math.sin(t * 1.4) * 0.5 + 0.5) * 1.9;
  }

  // Pollen & cherry petals ride the 3D wind vector field
  for (let i = 0; i < world.pollen.length; i++) {
    const pt = world.pollen[i];
    pt.life += dt;
    const [wx, wz] = getWindAt(pt.x, pt.z, time);

    if (pt.isBurst) {
      pt.vx = damp(pt.vx, wx * 0.9, 2.2, dt);
      pt.vz = damp(pt.vz, wz * 0.9, 2.2, dt);
      pt.vy -= 0.65 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.life >= pt.maxLife) {
        pt.isBurst = false;
        pt.life = 0;
        pt.maxLife = 7;
        pt.x = player.x + (Math.sin(i * 19.3) * 18);
        pt.z = player.z + (Math.cos(i * 11.7) * 18);
        pt.y = player.y + 1.5 + (i % 5) * 0.7;
        pt.vy = 0.05;
        pt.rgb = [252, 240, 152];
        pt.charCode = '.'.charCodeAt(0);
      }
    } else {
      pt.x += (wx * 0.85 + 0.25) * dt;
      pt.z += wz * 0.7 * dt;
      pt.y += (pt.vy + Math.sin(time * 1.8 + i) * 0.12) * dt;

      // Wrap ambient particles seamlessly around the player so the air is always alive
      const dx = pt.x - player.x;
      const dz = pt.z - player.z;
      if (dx > 22) pt.x -= 44;
      else if (dx < -22) pt.x += 44;
      if (dz > 22) pt.z -= 44;
      else if (dz < -22) pt.z += 44;

      const g = getWalkableHeight(pt.x, pt.z);
      if (pt.y < g + 0.15 || pt.y > g + 6.5 || pt.life > pt.maxLife) {
        pt.life = 0;
        pt.y = pt.vy < 0 ? g + 4.8 + (i % 4) * 0.45 : g + 0.45 + (i % 4) * 0.35;
      }
    }
  }
}
