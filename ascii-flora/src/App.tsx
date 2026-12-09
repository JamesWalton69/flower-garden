import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GameState,
  GardenWorld,
  HudSnapshot,
  InputState,
  MinimapFlowerDot,
  PLANTABLE_SPECIES,
  SpeciesId,
} from './game/types';
import { createGardenWorld, getWalkableHeight } from './game/worldGen';
import {
  computeAimTarget,
  computeLightingPalette,
  computeLookAtTarget,
  cycleTimePreset,
  fastTravelTo,
  getNearestUndiscoveredClearing,
  plantFlowerAtAim,
  stepGardenSimulation,
  stepTitleCamera,
} from './game/simulation';
import { Ascii3DRenderer } from './game/asciiRenderer';
import { GardenAudio } from './game/audio';
import { clamp } from './game/math';
import {
  clearSaveData,
  getSaveSummary,
  hasSaveData,
  loadGarden,
  loadSettings,
  saveGarden,
  saveSettings,
} from './game/saveSystem';
import { hapticDiscovery, hapticPhoto, hapticPlant, hapticTravel } from './game/haptics';
import { TitleOverlay } from './components/TitleOverlay';
import { HudOverlay } from './components/HudOverlay';
import { PauseModal } from './components/PauseModal';
import { FieldGuideModal } from './components/FieldGuideModal';
import { TouchControls } from './components/TouchControls';

const SPECIES_COLOR_MAP: Record<string, string> = Object.fromEntries(
  PLANTABLE_SPECIES.map((s) => [s.id, s.primaryHex])
);

function makeHudSnapshot(
  world: GardenWorld,
  pointerLocked: boolean,
  fps: number,
  qualityScale: number
): HudSnapshot {
  const regionObj = world.clearings.find((c) => c.id === world.currentClearingId);
  const plantedDots: MinimapFlowerDot[] = [];
  for (let i = world.flowers.length - 1; i >= 0; i--) {
    const fl = world.flowers[i];
    if (!fl.playerPlanted) break;
    plantedDots.push({
      x: fl.x,
      z: fl.z,
      color: SPECIES_COLOR_MAP[fl.species] ?? '#86efac',
    });
  }

  return {
    regionName: regionObj?.name ?? 'Open Meadow',
    regionSubtitle: regionObj?.subtitle ?? 'Winding limestone paths & tall blossoms',
    discoveredCount: world.discoveredClearings.size,
    totalClearings: world.clearings.length,
    clearings: world.clearings.map((c) => ({
      id: c.id,
      name: c.name,
      subtitle: c.subtitle,
      x: c.x,
      z: c.z,
      discovered: world.discoveredClearings.has(c.id),
      hidden: c.hidden,
    })),
    plantedCount: world.plantedCount,
    plantedDots,
    phaseName: world.lighting.phaseName,
    clockText: world.lighting.clockText,
    selectedSpecies: world.selectedSpecies,
    canPlant: world.aimTarget.canPlantHere,
    aimReason: world.aimTarget.reason,
    lookAt: world.lookAt,
    partingActive: world.player.partingIntensity > 0.22,
    discoveryBanner: world.recentDiscovery
      ? { name: world.recentDiscovery.name, subtitle: world.recentDiscovery.subtitle }
      : null,
    stepsWalked: world.player.stepsWalked,
    pointerLocked,
    playerCoords: {
      x: Math.round(world.player.x),
      z: Math.round(world.player.z),
      yaw: world.player.yaw,
    },
    nearestUndiscovered: getNearestUndiscoveredClearing(world),
    fps: Math.round(fps),
    qualityPct: Math.round(qualityScale * 100),
  };
}

function getInitialGameState(): GameState {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // True touch devices (phones/tablets): coarse primary pointer.
    // Touchscreen laptops keep a fine primary pointer => no joystick overlay.
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    return (
      navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches
    );
  } catch {
    return 'ontouchstart' in window;
  }
}

export default function App() {
  const initialMode = getInitialGameState();
  const initialSettings = loadSettings();

  const [gameState, setGameState] = useState<GameState>(initialMode);
  const [muted, setMuted] = useState(initialSettings.muted);
  const [showMinimap, setShowMinimap] = useState(initialSettings.showMinimap);
  const [showPerf, setShowPerf] = useState(initialSettings.showPerf);
  const [showGuide, setShowGuide] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [photoFlash, setPhotoFlash] = useState(0);
  const [isTouch] = useState(detectTouch);
  const [saveInfo, setSaveInfo] = useState(() =>
    hasSaveData() ? getSaveSummary() : null
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<GardenWorld>(createGardenWorld());
  const rendererRef = useRef<Ascii3DRenderer | null>(null);
  const audioRef = useRef<GardenAudio | null>(null);
  const gameStateRef = useRef<GameState>(initialMode);
  const showGuideRef = useRef(false);
  const photoModeRef = useRef(false);
  const pointerLockedRef = useRef(false);
  const mutedRef = useRef(initialSettings.muted);
  // Live perf telemetry written by the render loop, read by HUD syncs
  const perfRef = useRef({ fps: 60, quality: 1 });

  const inputRef = useRef<InputState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
    sprint: false,
    analogX: 0,
    analogY: 0,
  });

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const [hud, setHud] = useState<HudSnapshot>(() =>
    makeHudSnapshot(worldRef.current, false, 60, 1)
  );

  const syncHudImmediate = useCallback(() => {
    setHud(
      makeHudSnapshot(
        worldRef.current,
        pointerLockedRef.current,
        perfRef.current.fps,
        perfRef.current.quality
      )
    );
  }, []);

  const clearInputs = useCallback(() => {
    const inp = inputRef.current;
    inp.forward = false;
    inp.backward = false;
    inp.left = false;
    inp.right = false;
    inp.turnLeft = false;
    inp.turnRight = false;
    inp.sprint = false;
    inp.analogX = 0;
    inp.analogY = 0;
    dragRef.current.active = false;
  }, []);

  const transitionState = useCallback(
    (next: GameState) => {
      gameStateRef.current = next;
      document.body.dataset.state = next;
      setGameState(next);
      if (next !== 'paused') {
        showGuideRef.current = false;
        setShowGuide(false);
      }

      if (next === 'playing') {
        clearInputs();
        audioRef.current?.unlock();
        audioRef.current?.setPaused(false);
        canvasRef.current?.focus();
      } else {
        clearInputs();
        audioRef.current?.setPaused(true);
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
      }
      syncHudImmediate();
    },
    [clearInputs, syncHudImmediate]
  );

  const handleOpenGuide = useCallback(() => {
    showGuideRef.current = true;
    setShowGuide(true);
    clearInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    syncHudImmediate();
  }, [clearInputs, syncHudImmediate]);

  const handleCloseGuide = useCallback(() => {
    showGuideRef.current = false;
    setShowGuide(false);
    if (gameStateRef.current === 'paused') {
      transitionState('playing');
    } else {
      canvasRef.current?.focus();
      syncHudImmediate();
    }
  }, [transitionState, syncHudImmediate]);

  const handleToggleMinimap = useCallback(() => {
    setShowMinimap((prev) => !prev);
  }, []);

  const handleTogglePerf = useCallback(() => {
    setShowPerf((prev) => !prev);
  }, []);

  const handleStartGarden = useCallback(
    (resume = false) => {
      const w = worldRef.current;
      if (resume && loadGarden(w)) {
        // Restored gardener + grown garden: just refresh aim & HUD
        computeAimTarget(w);
        computeLookAtTarget(w);
      } else {
        // Fresh world & clean spawn vista
        worldRef.current = createGardenWorld();
        const nw = worldRef.current;
        nw.player.x = 0;
        nw.player.z = 18.2;
        nw.player.y = getWalkableHeight(0, 18.2);
        nw.player.vx = 0;
        nw.player.vz = 0;
        nw.player.yaw = 0;
        nw.player.pitch = -0.04;
        nw.player.bobAmount = 0;
        computeAimTarget(nw);
        computeLookAtTarget(nw);
        clearSaveData();
      }
      transitionState('playing');
    },
    [transitionState]
  );

  const handlePlant = useCallback(() => {
    if (gameStateRef.current !== 'playing' || showGuideRef.current) return;
    audioRef.current?.unlock();
    const w = worldRef.current;
    const planted = plantFlowerAtAim(w);
    if (planted) {
      audioRef.current?.playPlantBloom(w.selectedSpecies);
      hapticPlant();
      syncHudImmediate();
    }
  }, [syncHudImmediate]);

  const handleSelectSpecies = useCallback(
    (species: SpeciesId) => {
      worldRef.current.selectedSpecies = species;
      computeAimTarget(worldRef.current);
      syncHudImmediate();
    },
    [syncHudImmediate]
  );

  const handleTouchMove = useCallback((x: number, y: number) => {
    inputRef.current.analogX = x;
    inputRef.current.analogY = y;
  }, []);

  const handleCycleTime = useCallback(() => {
    const w = worldRef.current;
    w.timeOfDay = cycleTimePreset(w.timeOfDay);
    w.lighting = computeLightingPalette(w.timeOfDay);
    syncHudImmediate();
  }, [syncHudImmediate]);

  const handleSetTimePreset = useCallback(
    (value: number) => {
      const w = worldRef.current;
      w.timeOfDay = value;
      w.lighting = computeLightingPalette(value);
      rendererRef.current?.render(w, false);
      syncHudImmediate();
    },
    [syncHudImmediate]
  );

  const handleToggleMute = useCallback(() => {
    audioRef.current?.unlock();
    const nextMuted = audioRef.current ? audioRef.current.toggleMute() : false;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
  }, []);

  const handleFastTravel = useCallback(
    (clearingId: string) => {
      const w = worldRef.current;
      if (!fastTravelTo(w, clearingId)) return;
      hapticTravel();
      showGuideRef.current = false;
      setShowGuide(false);
      transitionState('playing');
      syncHudImmediate();
    },
    [transitionState, syncHudImmediate]
  );

  const captureScreenshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPhotoFlash(Date.now());
    hapticPhoto();
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `verdant-${Date.now()}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (nav.canShare && nav.canShare({ files: [file] })) {
        void nav.share({ files: [file], title: 'Verdant garden' }).catch(() => {
          // User dismissed the share sheet — fall through to download
          downloadBlob(blob, file.name);
        });
      } else {
        downloadBlob(blob, file.name);
      }
    }, 'image/png');
  }, []);

  const handleEnterPhotoMode = useCallback(() => {
    photoModeRef.current = true;
    setPhotoMode(true);
    clearInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [clearInputs]);

  const handleExitPhotoMode = useCallback(() => {
    photoModeRef.current = false;
    setPhotoMode(false);
    canvasRef.current?.focus();
  }, []);

  const handleResetGarden = useCallback(() => {
    worldRef.current = createGardenWorld();
    computeAimTarget(worldRef.current);
    computeLookAtTarget(worldRef.current);
    clearSaveData();
    setSaveInfo(null);
    transitionState('playing');
  }, [transitionState]);

  const handleReturnTitle = useCallback(() => {
    saveGarden(worldRef.current);
    setSaveInfo(hasSaveData() ? getSaveSummary() : null);
    transitionState('title');
  }, [transitionState]);

  // Persist settings whenever they change
  useEffect(() => {
    saveSettings({ muted, showMinimap, showPerf });
  }, [muted, showMinimap, showPerf]);

  // Keep refs to callbacks for stable single-mount event/animation setup
  const handlersRef = useRef({
    handleStartGarden,
    handlePlant,
    handleSelectSpecies,
    handleTouchMove,
    handleCycleTime,
    handleToggleMute,
    handleToggleMinimap,
    handleTogglePerf,
    handleOpenGuide,
    handleCloseGuide,
    handleFastTravel,
    handleEnterPhotoMode,
    handleExitPhotoMode,
    captureScreenshot,
    transitionState,
    clearInputs,
    syncHudImmediate,
  });

  useEffect(() => {
    handlersRef.current = {
      handleStartGarden,
      handlePlant,
      handleSelectSpecies,
      handleTouchMove,
      handleCycleTime,
      handleToggleMute,
      handleToggleMinimap,
      handleTogglePerf,
      handleOpenGuide,
      handleCloseGuide,
      handleFastTravel,
      handleEnterPhotoMode,
      handleExitPhotoMode,
      captureScreenshot,
      transitionState,
      clearInputs,
      syncHudImmediate,
    };
  }, [
    handleStartGarden,
    handlePlant,
    handleSelectSpecies,
    handleTouchMove,
    handleCycleTime,
    handleToggleMute,
    handleToggleMinimap,
    handleTogglePerf,
    handleOpenGuide,
    handleCloseGuide,
    handleFastTravel,
    handleEnterPhotoMode,
    handleExitPhotoMode,
    captureScreenshot,
    transitionState,
    clearInputs,
    syncHudImmediate,
  ]);

  // Mount Canvas Renderer, Audio, ResizeObserver, Input Listeners, and 60fps Loop ONCE
  useEffect(() => {
    document.body.dataset.state = gameStateRef.current;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new Ascii3DRenderer(canvas);
    rendererRef.current = renderer;
    const audio = new GardenAudio();
    audioRef.current = audio;
    audio.setMuted(mutedRef.current);

    if (gameStateRef.current === 'playing') {
      computeAimTarget(worldRef.current);
      computeLookAtTarget(worldRef.current);
      handlersRef.current.syncHudImmediate();
    }

    // Re-bake glyph masks once webfont JetBrains Mono finishes loading
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        rendererRef.current?.rebuildFontAtlas();
      });
    }

    const handleResize = () => {
      renderer.resize(window.innerWidth, window.innerHeight);
      renderer.render(worldRef.current, gameStateRef.current === 'playing');
    };
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    const onPointerLockChange = () => {
      pointerLockedRef.current = document.pointerLockElement === canvas;
      handlersRef.current.syncHudImmediate();
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onKeyDown = (e: KeyboardEvent) => {
      const state = gameStateRef.current;
      const code = e.code;

      // Photo mode consumes only capture & exit
      if (photoModeRef.current) {
        if (code === 'KeyC') {
          e.preventDefault();
          handlersRef.current.captureScreenshot();
        } else if (code === 'Escape') {
          e.preventDefault();
          handlersRef.current.handleExitPhotoMode();
        }
        return;
      }

      if (state === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          handlersRef.current.handleStartGarden(false);
        }
        return;
      }

      if (code === 'KeyH') {
        if (!e.repeat) {
          e.preventDefault();
          if (showGuideRef.current) {
            handlersRef.current.handleCloseGuide();
          } else {
            handlersRef.current.handleOpenGuide();
          }
        }
        return;
      }

      if (code === 'KeyG') {
        if (!e.repeat) {
          e.preventDefault();
          handlersRef.current.handleTogglePerf();
        }
        return;
      }

      if (code === 'KeyC') {
        if (!e.repeat) {
          e.preventDefault();
          handlersRef.current.captureScreenshot();
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (showGuideRef.current) {
          handlersRef.current.handleCloseGuide();
          return;
        }
        if (state === 'playing') {
          handlersRef.current.transitionState('paused');
        } else if (state === 'paused') {
          handlersRef.current.transitionState('playing');
        }
        return;
      }

      if (state !== 'playing' || showGuideRef.current) return;

      const inp = inputRef.current;
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          inp.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          inp.backward = true;
          break;
        case 'KeyA':
          inp.left = true;
          break;
        case 'KeyD':
          inp.right = true;
          break;
        case 'ArrowLeft':
          inp.turnLeft = true;
          break;
        case 'ArrowRight':
          inp.turnRight = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inp.sprint = true;
          break;
        case 'KeyE':
        case 'KeyF':
        case 'Space':
          if (!e.repeat) {
            e.preventDefault();
            handlersRef.current.handlePlant();
          }
          break;
        case 'KeyT':
          if (!e.repeat) {
            e.preventDefault();
            handlersRef.current.handleCycleTime();
          }
          break;
        case 'KeyM':
          if (!e.repeat) {
            e.preventDefault();
            handlersRef.current.handleToggleMute();
          }
          break;
        case 'Tab':
          if (!e.repeat) {
            e.preventDefault();
            handlersRef.current.handleToggleMinimap();
          }
          break;
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5':
        case 'Digit6': {
          const idx = Number(code.slice(5)) - 1;
          const sp = PLANTABLE_SPECIES[idx];
          if (sp) handlersRef.current.handleSelectSpecies(sp.id);
          break;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          inp.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          inp.backward = false;
          break;
        case 'KeyA':
          inp.left = false;
          break;
        case 'KeyD':
          inp.right = false;
          break;
        case 'ArrowLeft':
          inp.turnLeft = false;
          break;
        case 'ArrowRight':
          inp.turnRight = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          inp.sprint = false;
          break;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (
        gameStateRef.current !== 'playing' ||
        showGuideRef.current ||
        photoModeRef.current
      )
        return;
      const w = worldRef.current;

      if (pointerLockedRef.current) {
        w.player.yaw += e.movementX * 0.0028;
        w.player.pitch = clamp(w.player.pitch - e.movementY * 0.0024, -0.78, 0.72);
        return;
      }

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        if (
          Math.hypot(
            e.clientX - dragRef.current.startX,
            e.clientY - dragRef.current.startY
          ) > 5
        ) {
          dragRef.current.moved = true;
        }
        w.player.yaw += dx * 0.0046;
        w.player.pitch = clamp(w.player.pitch - dy * 0.0038, -0.78, 0.72);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (
        gameStateRef.current !== 'playing' ||
        showGuideRef.current ||
        photoModeRef.current
      )
        return;
      if (e.target !== canvas) return;
      if (e.button !== 0) return;

      audioRef.current?.unlock();

      if (pointerLockedRef.current) {
        handlersRef.current.handlePlant();
        return;
      }

      dragRef.current.active = true;
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      dragRef.current.moved = false;
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!dragRef.current.active) return;
      const wasClick = !dragRef.current.moved;
      dragRef.current.active = false;

      if (wasClick && gameStateRef.current === 'playing' && e.target === canvas) {
        handlersRef.current.handlePlant();
        // Gently request pointer lock for effortless 360 first-person look
        try {
          canvas.requestPointerLock?.();
        } catch {
          // Ignore if sandboxed iframe restricts pointer lock; drag-look remains active
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (
        gameStateRef.current !== 'playing' ||
        showGuideRef.current ||
        photoModeRef.current
      )
        return;
      const curIdx = PLANTABLE_SPECIES.findIndex(
        (s) => s.id === worldRef.current.selectedSpecies
      );
      const dir = e.deltaY > 0 ? 1 : -1;
      const nextIdx = (curIdx + dir + PLANTABLE_SPECIES.length) % PLANTABLE_SPECIES.length;
      handlersRef.current.handleSelectSpecies(PLANTABLE_SPECIES[nextIdx].id);
    };

    // Touch look support: identifier-tracked so a simultaneous joystick
    // thumb never steals the look gesture. Quick taps plant a flower.
    let lookTouchId: number | null = null;
    let lookLastX = 0;
    let lookLastY = 0;
    let tapStartX = 0;
    let tapStartY = 0;
    let tapStartTime = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (
        gameStateRef.current !== 'playing' ||
        showGuideRef.current ||
        photoModeRef.current ||
        e.target !== canvas
      )
        return;
      if (lookTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      lookTouchId = t.identifier;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
      tapStartX = t.clientX;
      tapStartY = t.clientY;
      tapStartTime = performance.now();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (lookTouchId === null) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier !== lookTouchId) continue;
        const dx = t.clientX - lookLastX;
        const dy = t.clientY - lookLastY;
        lookLastX = t.clientX;
        lookLastY = t.clientY;
        if (
          gameStateRef.current !== 'playing' ||
          showGuideRef.current ||
          photoModeRef.current
        )
          return;
        const w = worldRef.current;
        w.player.yaw += dx * 0.0052;
        w.player.pitch = clamp(w.player.pitch - dy * 0.0044, -0.78, 0.72);
        return;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (lookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier !== lookTouchId) continue;
        const moved = Math.hypot(t.clientX - tapStartX, t.clientY - tapStartY);
        const duration = performance.now() - tapStartTime;
        if (
          moved < 12 &&
          duration < 320 &&
          gameStateRef.current === 'playing' &&
          !showGuideRef.current &&
          !photoModeRef.current
        ) {
          handlersRef.current.handlePlant();
        }
        lookTouchId = null;
        return;
      }
    };

    const onBlur = () => handlersRef.current.clearInputs();

    const onVisibility = () => {
      if (!document.hidden) return;
      handlersRef.current.clearInputs();
      // Never bank the title-screen cinematic camera position as the save spot
      if (gameStateRef.current !== 'title') {
        saveGarden(worldRef.current);
      }
      // Auto-pause & bank progress when the phone locks or app backgrounds
      if (gameStateRef.current === 'playing') {
        handlersRef.current.transitionState('paused');
      }
    };

    const onPageHide = () => {
      if (gameStateRef.current !== 'title') {
        saveGarden(worldRef.current);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    // Main 60fps simulation + ASCII 3D rendering loop
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let qualityTimer = 0;
    let saveTimer = 0;
    let fpsEma = 60;

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (rawDt > 0.0005 && rawDt < 0.5) {
        fpsEma = fpsEma * 0.92 + (1 / rawDt) * 0.08;
      }
      perfRef.current.fps = fpsEma;
      perfRef.current.quality = renderer.getQualityScale();

      const state = gameStateRef.current;
      const w = worldRef.current;

      if (state === 'title') {
        stepTitleCamera(w, dt);
        renderer.render(w, false);
      } else if (state === 'playing' && !showGuideRef.current) {
        if (!photoModeRef.current) {
          const ev = stepGardenSimulation(w, inputRef.current, dt);

          audio.updateAmbience(w.time, ev.partingStrength, w.lighting.nightFactor);
          if (ev.footstep) audio.playFootstep();
          if (ev.discoveredClearing) {
            audio.playDiscoveryChord();
            hapticDiscovery();
            handlersRef.current.syncHudImmediate();
          }
        }
        renderer.render(w, true);

        hudTimer += dt;
        if (hudTimer >= 0.14) {
          hudTimer = 0;
          handlersRef.current.syncHudImmediate();
        }

        // Autosave the garden every few seconds of active play
        saveTimer += dt;
        if (saveTimer >= 6) {
          saveTimer = 0;
          saveGarden(w);
        }
      }

      // Adaptive quality: trade glyph density for framerate on weak devices
      qualityTimer += dt;
      if (qualityTimer >= 1.6) {
        qualityTimer = 0;
        const q = renderer.getQualityScale();
        if (fpsEma < 42 && q > 0.56) {
          renderer.setQualityScale(q - 0.1);
        } else if (fpsEma > 56 && q < 0.99) {
          renderer.setQualityScale(q + 0.05);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      audio.dispose();
    };
  }, []);

  const showTouchControls =
    gameState === 'playing' && !showGuide && !photoMode && isTouch;

  return (
    <main className="app-viewport relative overflow-hidden bg-black">
      {/* Dedicated isolated 3D ASCII Canvas viewport */}
      <canvas
        ref={canvasRef}
        data-testid="ascii-canvas"
        tabIndex={0}
        aria-label="Verdant 3D ASCII Floral Garden viewport"
        className="block w-full h-full bg-black outline-none cursor-crosshair"
        style={{ imageRendering: 'pixelated' }}
      />

      {gameState === 'title' && (
        <TitleOverlay
          onStart={() => handleStartGarden(false)}
          onContinue={() => handleStartGarden(true)}
          saveInfo={saveInfo}
          isTouch={isTouch}
        />
      )}

      {gameState === 'playing' && !showGuide && !photoMode && (
        <HudOverlay
          hud={hud}
          muted={muted}
          showMinimap={showMinimap}
          isTouch={isTouch}
          showPerf={showPerf}
          onSelectSpecies={handleSelectSpecies}
          onPlant={handlePlant}
          onCycleTime={handleCycleTime}
          onToggleMute={handleToggleMute}
          onToggleMinimap={handleToggleMinimap}
          onOpenGuide={handleOpenGuide}
          onPhotoMode={handleEnterPhotoMode}
          onTogglePerf={handleTogglePerf}
          onPause={() => transitionState('paused')}
        />
      )}

      {showTouchControls && (
        <TouchControls
          canPlant={hud.canPlant}
          selectedSpecies={hud.selectedSpecies}
          onMove={handleTouchMove}
          onPlant={handlePlant}
          onSelectSpecies={handleSelectSpecies}
        />
      )}

      {/* Photo Mode: HUD-free framing with shutter & exit */}
      {gameState === 'playing' && photoMode && (
        <div className="fixed inset-0 z-30 pointer-events-none">
          <div className="absolute left-1/2 -translate-x-1/2 safe-top">
            <div className="hud-surface rounded px-3.5 py-1.5 font-mono-tech text-[11px] text-[#d5e4d1] whitespace-nowrap">
              PHOTO MODE · C / shutter to capture · Esc to exit
            </div>
          </div>
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-0 flex items-center gap-4 pointer-events-auto safe-bottom"
          >
            <button
              type="button"
              aria-label="Exit photo mode"
              onPointerDown={(e) => {
                e.preventDefault();
                handleExitPhotoMode();
              }}
              className="touch-target hud-surface rounded-full px-4 py-2.5 font-mono-tech text-xs text-[#d5e4d1] active:scale-95 transition-transform"
            >
              EXIT
            </button>
            <button
              type="button"
              aria-label="Capture photo"
              onPointerDown={(e) => {
                e.preventDefault();
                captureScreenshot();
              }}
              className="rounded-full active:scale-90 transition-transform"
              style={{
                width: 76,
                height: 76,
                background:
                  'radial-gradient(circle at 36% 32%, #f4f9f2 0%, #c9dcc6 45%, #6d856a 100%)',
                border: '3px solid rgba(244, 249, 242, 0.9)',
                boxShadow: '0 0 24px rgba(232, 242, 228, 0.35), 0 6px 16px rgba(0,0,0,0.7)',
                touchAction: 'none',
              }}
            />
            <div className="w-16" aria-hidden="true" />
          </div>
        </div>
      )}

      {/* Shutter flash feedback */}
      {photoFlash !== 0 && (
        <div
          key={photoFlash}
          className="photo-flash fixed inset-0 z-40 bg-white pointer-events-none"
        />
      )}

      {gameState === 'paused' && !showGuide && (
        <PauseModal
          hud={hud}
          onResume={() => transitionState('playing')}
          onOpenGuide={handleOpenGuide}
          onPhotoMode={handleEnterPhotoMode}
          onSetTimePreset={handleSetTimePreset}
          onResetGarden={handleResetGarden}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {showGuide && (
        <FieldGuideModal hud={hud} onClose={handleCloseGuide} onTravel={handleFastTravel} />
      )}
    </main>
  );
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}