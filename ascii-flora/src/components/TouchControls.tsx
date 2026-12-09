import { useCallback, useRef, useState } from 'react';
import { PLANTABLE_SPECIES, SpeciesId } from '../game/types';
import { SpeciesFlowerIcon } from './BotanicalIcons';

interface TouchControlsProps {
  canPlant: boolean;
  selectedSpecies: SpeciesId;
  /** Analog move axes in [-1, 1]; y+ = forward */
  onMove: (x: number, y: number) => void;
  onPlant: () => void;
  onSelectSpecies: (species: SpeciesId) => void;
}

const STICK_RADIUS = 46; // px of knob travel
const KNOB_SIZE = 52;

/**
 * On-screen mobile controls: analog left thumbstick for walking,
 * a large plant trigger, and a collapsible seed satchel sheet.
 * Only mounted on coarse-pointer (touch) devices while playing.
 */
export function TouchControls({
  canPlant,
  selectedSpecies,
  onMove,
  onPlant,
  onSelectSpecies,
}: TouchControlsProps) {
  const [stickActive, setStickActive] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sheetOpen, setSheetOpen] = useState(false);

  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });
  const stickZoneRef = useRef<HTMLDivElement | null>(null);

  const applyStick = useCallback(
    (clientX: number, clientY: number) => {
      let dx = clientX - stickCenter.current.x;
      let dy = clientY - stickCenter.current.y;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) {
        dx = (dx / len) * STICK_RADIUS;
        dy = (dy / len) * STICK_RADIUS;
      }
      setKnob({ x: dx, y: dy });
      // Screen Y grows downward; world forward is up => negate
      onMove(dx / STICK_RADIUS, -dy / STICK_RADIUS);
    },
    [onMove]
  );

  const onStickDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (stickPointerId.current !== null) return;
      e.preventDefault();
      stickPointerId.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);

      const zone = stickZoneRef.current;
      if (zone) {
        const rect = zone.getBoundingClientRect();
        stickCenter.current = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      }
      setStickActive(true);
      applyStick(e.clientX, e.clientY);
    },
    [applyStick]
  );

  const onStickMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (stickPointerId.current !== e.pointerId) return;
      e.preventDefault();
      applyStick(e.clientX, e.clientY);
    },
    [applyStick]
  );

  const releaseStick = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (stickPointerId.current !== e.pointerId) return;
      stickPointerId.current = null;
      setStickActive(false);
      setKnob({ x: 0, y: 0 });
      onMove(0, 0);
    },
    [onMove]
  );

  const activeMeta =
    PLANTABLE_SPECIES.find((s) => s.id === selectedSpecies) ?? PLANTABLE_SPECIES[0];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* ---- Analog movement stick (bottom-left) ---- */}
      <div
        ref={stickZoneRef}
        role="application"
        aria-label="Movement joystick"
        onPointerDown={onStickDown}
        onPointerMove={onStickMove}
        onPointerUp={releaseStick}
        onPointerCancel={releaseStick}
        onContextMenu={(e) => e.preventDefault()}
        className="pointer-events-auto absolute left-0 bottom-0 w-44 h-44 sm:w-48 sm:h-48 flex items-end justify-start"
        style={{
          paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
          touchAction: 'none',
        }}
      >
        <div
          className={`relative rounded-full border-2 transition-colors duration-150 ${
            stickActive
              ? 'border-[#a3e635]/70 bg-[#0c140c]/70'
              : 'border-[#b6d6b2]/25 bg-[#04070a]/45'
          }`}
          style={{ width: STICK_RADIUS * 2 + 28, height: STICK_RADIUS * 2 + 28 }}
        >
          {/* Crosshair guides */}
          <div className="absolute inset-0 flex items-center justify-center opacity-30" aria-hidden="true">
            <div className="w-px h-6 bg-[#b6d6b2]" />
          </div>
          <div className="absolute inset-0 flex items-center justify-center opacity-30" aria-hidden="true">
            <div className="h-px w-6 bg-[#b6d6b2]" />
          </div>
          {/* Knob */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              width: KNOB_SIZE,
              height: KNOB_SIZE,
              left: `calc(50% - ${KNOB_SIZE / 2}px + ${knob.x}px)`,
              top: `calc(50% - ${KNOB_SIZE / 2}px + ${knob.y}px)`,
              background: stickActive
                ? 'radial-gradient(circle at 38% 34%, #d9f99d 0%, #84cc16 58%, #3f6212 100%)'
                : 'radial-gradient(circle at 38% 34%, #9fb89a 0%, #55704f 58%, #22301f 100%)',
              boxShadow: stickActive
                ? '0 0 18px rgba(163, 230, 53, 0.45), 0 4px 10px rgba(0,0,0,0.6)'
                : '0 4px 10px rgba(0,0,0,0.6)',
              transition: stickActive ? 'none' : 'left 0.12s ease-out, top 0.12s ease-out',
            }}
          />
        </div>
      </div>

      {/* ---- Seed satchel sheet + plant trigger (bottom-right) ---- */}
      <div
        className="pointer-events-auto absolute right-0 bottom-0 flex flex-col items-end gap-2.5"
        style={{
          paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
          paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Collapsible species sheet */}
        {sheetOpen && (
          <div className="hud-surface rounded-lg p-2 grid grid-cols-3 gap-1.5 mb-1">
            {PLANTABLE_SPECIES.map((sp) => {
              const active = sp.id === selectedSpecies;
              return (
                <button
                  key={sp.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={sp.name}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectSpecies(sp.id);
                    setSheetOpen(false);
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`touch-target flex flex-col items-center justify-center gap-1 rounded-md px-2 py-1.5 transition-colors ${
                    active
                      ? 'bg-[#1d2c1f] border border-[#a3e635]/60 text-white'
                      : 'bg-[#0b110c] border border-[#b6d6b2]/15 text-[#a8bda4]'
                  }`}
                  style={{ touchAction: 'none' }}
                >
                  <SpeciesFlowerIcon species={sp.id} className="w-6 h-6" />
                  <span className="text-[9px] font-mono-tech leading-none">
                    {sp.name.split(' ').slice(-1)[0]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-end gap-2.5">
          {/* Seed satchel toggle */}
          <button
            type="button"
            aria-label={sheetOpen ? 'Close seed satchel' : 'Open seed satchel'}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setSheetOpen((prev) => !prev);
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="touch-target hud-surface rounded-full flex items-center justify-center active:scale-95 transition-transform"
            style={{
              width: 52,
              height: 52,
              touchAction: 'none',
              borderColor: sheetOpen ? 'rgba(163,230,53,0.6)' : undefined,
            }}
          >
            <SpeciesFlowerIcon species={activeMeta.id} className="w-7 h-7" />
          </button>

          {/* Big plant trigger */}
          <button
            type="button"
            aria-label={`Plant ${activeMeta.name}`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onPlant();
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="touch-target rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{
              width: 84,
              height: 84,
              touchAction: 'none',
              background: canPlant
                ? `radial-gradient(circle at 36% 32%, ${activeMeta.primaryHex}cc 0%, ${activeMeta.primaryHex}55 55%, rgba(4,7,5,0.92) 100%)`
                : 'rgba(4, 7, 5, 0.92)',
              border: canPlant
                ? `2px solid ${activeMeta.primaryHex}`
                : '2px solid rgba(182,214,178,0.25)',
              boxShadow: canPlant
                ? `0 0 22px ${activeMeta.primaryHex}66, 0 6px 16px rgba(0,0,0,0.7)`
                : '0 6px 16px rgba(0,0,0,0.7)',
            }}
          >
            <span className="flex flex-col items-center gap-0.5">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" aria-hidden="true">
                <path
                  d="M12 21V11"
                  stroke={canPlant ? '#f4f9f2' : '#7c9478'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M12 15C12 15 7 14.5 5.5 9.5C10.5 9 12 13 12 15Z"
                  fill={canPlant ? '#86efac' : '#3f5240'}
                />
                <path
                  d="M12 12.5C12 12.5 16.5 11.5 18 6.5C13.5 6.5 12 10.5 12 12.5Z"
                  fill={canPlant ? activeMeta.primaryHex : '#4a5f49'}
                />
              </svg>
              <span
                className="text-[10px] font-mono-tech font-semibold tracking-wider"
                style={{ color: canPlant ? '#f4f9f2' : '#7c9478' }}
              >
                PLANT
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}