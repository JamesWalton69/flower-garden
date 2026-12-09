import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGardenWorld,
  getBridgeSurfaceHeight,
  getPathFactor,
  getTerrainHeight,
} from './worldGen';
import {
  computeAimTarget,
  computeLightingPalette,
  computeLookAtTarget,
  cycleTimePreset,
  getNearestUndiscoveredClearing,
  plantFlowerAtAim,
  stepGardenSimulation,
} from './simulation';
import { InputState, WATER_LEVEL } from './types';

const IDLE_INPUT: InputState = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  turnLeft: false,
  turnRight: false,
  sprint: false,
};

test('world generation creates a lush open-world garden with safe spawn vista', () => {
  const world = createGardenWorld();

  assert.ok(world.flowers.length >= 400, `expected dense flowers, got ${world.flowers.length}`);
  assert.ok(world.grass.length >= 500, `expected dense grass, got ${world.grass.length}`);
  assert.ok(world.trees.length >= 40, `expected landmark & perimeter trees, got ${world.trees.length}`);
  assert.equal(world.clearings.length, 5);
  assert.ok(world.butterflies.length >= 20);
  assert.ok(world.fireflies.length >= 40);

  // Player spawns on an open walkable limestone path above water
  const pathF = getPathFactor(world.player.x, world.player.z);
  assert.ok(pathF > 0.6, `spawn should be on open path, got pathFactor=${pathF}`);
  assert.ok(world.player.y > WATER_LEVEL, 'spawn must be above water level');

  // Opening sightline forward (-Z) must be free of tree trunks
  for (const tr of world.trees) {
    const inCorridor =
      Math.abs(tr.x - world.player.x) < 2.5 &&
      tr.z < world.player.z &&
      tr.z > world.player.z - 12;
    assert.equal(inCorridor, false, `tree at (${tr.x}, ${tr.z}) blocks spawn path`);
  }

  // Pond center is sunken below water level, and bridge spans cleanly above water
  assert.ok(getTerrainHeight(0, -10) < WATER_LEVEL);
  const bridgeH = getBridgeSurfaceHeight(0, -10);
  assert.ok(bridgeH !== null && bridgeH > WATER_LEVEL + 0.5);
});

test('walking directly through flowers triggers tactile parting deflection and spring recovery', () => {
  const world = createGardenWorld();
  const targetFlower = world.flowers[0];

  // Walk closely alongside the flower
  world.player.x = targetFlower.x - 0.65;
  world.player.z = targetFlower.z + 0.55;
  world.player.yaw = 0;

  let maxDeflectedMag = 0;
  for (let i = 0; i < 14; i++) {
    stepGardenSimulation(world, { ...IDLE_INPUT, forward: true }, 0.033);
    const m = Math.hypot(targetFlower.bendX, targetFlower.bendZ);
    if (m > maxDeflectedMag) maxDeflectedMag = m;
  }

  assert.ok(
    maxDeflectedMag > 0.35,
    `expected flower to bend noticeably away from player, got max bend=${maxDeflectedMag}`
  );

  // Move far away (into a different spatial bucket) and confirm spring relaxes upright
  world.player.x = targetFlower.x - 14;
  for (let i = 0; i < 90; i++) {
    stepGardenSimulation(world, IDLE_INPUT, 0.033);
  }
  const recoveredMag = Math.hypot(targetFlower.bendX, targetFlower.bendZ);
  assert.ok(
    recoveredMag < 0.02,
    `expected flower spring to settle upright, got bend=${recoveredMag}`
  );
});

test('planting a species spawns a sprouting flower that blooms smoothly to full height', () => {
  const world = createGardenWorld();
  world.selectedSpecies = 'poppy';
  world.player.pitch = -0.28;

  const initialCount = world.flowers.length;
  const ok = plantFlowerAtAim(world);
  assert.equal(ok, true, 'planting on meadow ground should succeed');
  assert.equal(world.plantedCount, 1);
  assert.equal(world.flowers.length, initialCount + 1);

  const planted = world.flowers[world.flowers.length - 1];
  assert.equal(planted.species, 'poppy');
  assert.ok(planted.growth < 0.2, 'freshly planted flower should start as a sprout');

  for (let i = 0; i < 60; i++) {
    stepGardenSimulation(world, IDLE_INPUT, 0.04);
  }
  assert.equal(planted.growth, 1, 'planted flower should reach full bloom');
});

test('pond water clearly flags lotus-only planting and allows Moonlight Lotus', () => {
  const world = createGardenWorld();
  // Stand beside pond aiming over deep water
  world.player.x = 3.5;
  world.player.z = -10;
  world.player.yaw = -Math.PI / 2;
  world.player.pitch = -0.35;

  world.selectedSpecies = 'sunflower';
  computeAimTarget(world);
  assert.equal(world.aimTarget.reason, 'water_lotus_only');
  assert.equal(world.aimTarget.canPlantHere, false);

  world.selectedSpecies = 'lotus';
  computeAimTarget(world);
  assert.equal(world.aimTarget.reason, 'water_ok');
  assert.equal(world.aimTarget.canPlantHere, true);
  assert.equal(plantFlowerAtAim(world), true);
});

test('exploring into a hidden clearing discovers it once and compass points to next clearing', () => {
  const world = createGardenWorld();
  assert.equal(world.discoveredClearings.size, 1);

  const nearest = getNearestUndiscoveredClearing(world);
  assert.ok(nearest !== null && nearest.name === 'Whispering Lotus Pond');

  // Look-at scanner identifies archway directly ahead at spawn
  computeAimTarget(world);
  computeLookAtTarget(world);
  assert.ok(world.lookAt !== null);

  // Walk into Cathedral of Giants (24, -16)
  world.player.x = 24;
  world.player.z = -16;
  const ev1 = stepGardenSimulation(world, IDLE_INPUT, 0.033);
  assert.ok(ev1.discoveredClearing !== null);
  assert.equal(ev1.discoveredClearing?.name, 'Cathedral of Giants');
  assert.equal(world.discoveredClearings.has('giants'), true);
  assert.equal(world.discoveredClearings.size, 2);

  // Staying inside does not re-trigger discovery
  const ev2 = stepGardenSimulation(world, IDLE_INPUT, 0.033);
  assert.equal(ev2.discoveredClearing, null);
});

test('dynamic day-to-night cycle computes distinct solar, twilight, and starlit night lighting', () => {
  const noon = computeLightingPalette(0.5);
  const golden = computeLightingPalette(0.72);
  const night = computeLightingPalette(0.95);

  assert.equal(noon.phaseName, 'High Noon');
  assert.ok(noon.dayFactor > 0.9);
  assert.ok(noon.starAlpha < 0.05);
  assert.ok(noon.butterflyAlpha > 0.8);

  assert.equal(golden.phaseName, 'Golden Hour');
  assert.ok(golden.twilightFactor > 0.35);

  assert.equal(night.phaseName, 'Starlit Night');
  assert.ok(night.nightFactor > 0.85);
  assert.ok(night.starAlpha > 0.8);
  assert.ok(night.fireflyAlpha > 0.8);

  const next = cycleTimePreset(0.37);
  assert.notEqual(next, 0.37);
});
