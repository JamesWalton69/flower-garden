import {
  GardenSaveData,
  GardenWorld,
  PersistedSettings,
  SpeciesId,
} from './types';
import { registerFlowerInBuckets } from './worldGen';

/**
 * Lightweight localStorage persistence for the garden.
 * Wild flora, trees and terrain regenerate deterministically from the fixed
 * world seed — only player-grown content and progression are saved.
 */

const SAVE_KEY = 'verdant-save-v1';
const SETTINGS_KEY = 'verdant-settings-v1';

function safeLocalStorage(): Storage | null {
  try {
    const ls = window.localStorage;
    const probe = '__verdant_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    // Private browsing / sandboxed iframe may block storage entirely
    return null;
  }
}

export function saveGarden(world: GardenWorld): void {
  const ls = safeLocalStorage();
  if (!ls) return;

  const plantedFlowers = world.flowers
    .filter((f) => f.playerPlanted)
    .map((f) => ({
      x: f.x,
      y: f.y,
      z: f.z,
      species: f.species as SpeciesId,
      height: f.height,
      headRadius: f.headRadius,
      phase: f.phase,
      leanX: f.leanX,
      leanZ: f.leanZ,
      tintShift: f.tintShift,
    }));

  const data: GardenSaveData = {
    version: 1,
    savedAt: Date.now(),
    timeOfDay: world.timeOfDay,
    selectedSpecies: world.selectedSpecies,
    plantedCount: world.plantedCount,
    stepsWalked: world.player.stepsWalked,
    discoveredClearings: Array.from(world.discoveredClearings),
    player: {
      x: world.player.x,
      z: world.player.z,
      yaw: world.player.yaw,
      pitch: world.player.pitch,
    },
    plantedFlowers,
  };

  try {
    ls.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Quota exceeded or storage unavailable — silently skip
  }
}

export function loadGarden(world: GardenWorld): boolean {
  const ls = safeLocalStorage();
  if (!ls) return false;

  let data: GardenSaveData;
  try {
    const raw = ls.getItem(SAVE_KEY);
    if (!raw) return false;
    data = JSON.parse(raw) as GardenSaveData;
    if (!data || data.version !== 1 || !Array.isArray(data.plantedFlowers)) return false;
  } catch {
    return false;
  }

  // Re-grow every saved bloom at full growth on fresh world geometry
  for (const saved of data.plantedFlowers) {
    const id = world.flowers.length;
    world.flowers.push({
      id,
      x: saved.x,
      y: saved.y,
      z: saved.z,
      species: saved.species,
      height: saved.height,
      headRadius: saved.headRadius,
      phase: saved.phase,
      leanX: saved.leanX,
      leanZ: saved.leanZ,
      bendX: 0,
      bendZ: 0,
      velX: 0,
      velZ: 0,
      growth: 1,
      playerPlanted: true,
      tintShift: saved.tintShift,
    });
    registerFlowerInBuckets(world.flowerBuckets, id, saved.x, saved.z);
  }

  world.plantedCount = data.plantedCount;
  world.player.stepsWalked = data.stepsWalked;
  world.timeOfDay = data.timeOfDay;
  world.selectedSpecies = data.selectedSpecies;

  for (const id of data.discoveredClearings) {
    world.discoveredClearings.add(id);
  }

  // Restore the gardener's last standing position & gaze
  if (data.player && Number.isFinite(data.player.x) && Number.isFinite(data.player.z)) {
    world.player.x = data.player.x;
    world.player.z = data.player.z;
    world.player.yaw = Number.isFinite(data.player.yaw) ? data.player.yaw : 0;
    world.player.pitch = Number.isFinite(data.player.pitch) ? data.player.pitch : -0.04;
  }

  return true;
}

export function hasSaveData(): boolean {
  const ls = safeLocalStorage();
  if (!ls) return false;
  try {
    const raw = ls.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw) as GardenSaveData;
    return !!data && data.version === 1;
  } catch {
    return false;
  }
}

export function getSaveSummary(): {
  plantedCount: number;
  discoveredCount: number;
  totalClearings: number;
  savedAt: number;
} | null {
  const ls = safeLocalStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as GardenSaveData;
    if (!data || data.version !== 1) return null;
    return {
      plantedCount: data.plantedCount ?? 0,
      discoveredCount: (data.discoveredClearings ?? []).length,
      totalClearings: 5,
      savedAt: data.savedAt ?? 0,
    };
  } catch {
    return null;
  }
}

export function clearSaveData(): void {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

// ---- User settings (mute / minimap / perf readout) ----

const DEFAULT_SETTINGS: PersistedSettings = {
  muted: false,
  showMinimap: true,
  showPerf: false,
};

export function loadSettings(): PersistedSettings {
  const ls = safeLocalStorage();
  if (!ls) return { ...DEFAULT_SETTINGS };
  try {
    const raw = ls.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    return {
      muted: !!parsed.muted,
      showMinimap: parsed.showMinimap !== false,
      showPerf: !!parsed.showPerf,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PersistedSettings): void {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}