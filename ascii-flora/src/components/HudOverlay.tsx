import { HudSnapshot, PLANTABLE_SPECIES, SpeciesId } from '../game/types';
import {
  AudioIcon,
  CameraIcon,
  GuideBookIcon,
  MapToggleIcon,
  PauseIcon,
  SpeciesFlowerIcon,
  SunMoonIcon,
} from './BotanicalIcons';
import { BotanicalMinimap } from './BotanicalMinimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  showMinimap: boolean;
  isTouch: boolean;
  showPerf: boolean;
  onSelectSpecies: (species: SpeciesId) => void;
  onPlant: () => void;
  onCycleTime: () => void;
  onToggleMute: () => void;
  onToggleMinimap: () => void;
  onOpenGuide: () => void;
  onPhotoMode: () => void;
  onTogglePerf: () => void;
  onPause: () => void;
}

function getCardinalLabel(yaw: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const deg = (((yaw * 180) / Math.PI) % 360 + 360) % 360;
  return dirs[Math.round(deg / 45) % 8];
}

function getTurnArrow(relativeAngle: number): string {
  if (Math.abs(relativeAngle) < 0.35) return '↑';
  if (relativeAngle > 2.2 || relativeAngle < -2.2) return '↓';
  if (relativeAngle > 0.95) return '→';
  if (relativeAngle < -0.95) return '←';
  return relativeAngle > 0 ? '↗' : '↖';
}

export function HudOverlay({
  hud,
  muted,
  showMinimap,
  isTouch,
  showPerf,
  onSelectSpecies,
  onPlant,
  onCycleTime,
  onToggleMute,
  onToggleMinimap,
  onOpenGuide,
  onPhotoMode,
  onTogglePerf,
  onPause,
}: HudOverlayProps) {
  const isNight = hud.phaseName === 'Starlit Night' || hud.phaseName === 'Twilight';
  const activeMeta =
    PLANTABLE_SPECIES.find((s) => s.id === hud.selectedSpecies) ?? PLANTABLE_SPECIES[0];
  const cardinal = getCardinalLabel(hud.playerCoords.yaw);

  // Clear, actionable contextual status cue above the Seed Satchel
  const aimPrompt =
    hud.aimReason === 'water_lotus_only'
      ? 'Aim at meadow soil — or select Moonlight Lotus [4] for pond water'
      : hud.aimReason === 'water_ok'
      ? `Float ${activeMeta.name} on pond`
      : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between safe-top safe-left safe-right gap-3">
        {/* Top-Left Botanical Region & Progress Readout */}
        <div className="hud-surface rounded-md px-3.5 py-2.5 max-w-[270px] sm:max-w-[300px]">
          <div className="font-display text-lg sm:text-xl font-semibold text-[#f1f6ef] leading-tight tracking-wide">
            {hud.regionName}
          </div>
          <div className="mt-1 flex items-center gap-2.5 text-xs text-[#b7ccb3] font-mono-tech whitespace-nowrap">
            <span>
              Clearings{' '}
              <strong className="text-[#facc15] font-semibold">
                {hud.discoveredCount}/{hud.totalClearings}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#5e745b]">
              ·
            </span>
            <span>
              Planted{' '}
              <strong className="text-[#86efac] font-semibold">
                {hud.plantedCount}
              </strong>
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#96ae92] font-mono-tech whitespace-nowrap">
            <span>{hud.phaseName}</span>
            <span aria-hidden="true" className="text-[#5e745b]">
              ·
            </span>
            <span>{hud.clockText}</span>
            <span aria-hidden="true" className="text-[#5e745b]">
              ·
            </span>
            <span className="text-[#c5d7c1]">Facing {cardinal}</span>
          </div>
        </div>

        {/* Top-Center Compact Compass Wayfinder to Nearest Undiscovered Clearing */}
        <div className="hidden lg:flex items-center gap-2.5 hud-surface rounded-md px-3.5 py-2 text-xs font-mono-tech text-[#c9dac6] whitespace-nowrap">
          {hud.nearestUndiscovered ? (
            <>
              <span className="text-[#fbbf24] font-semibold">
                {getTurnArrow(hud.nearestUndiscovered.relativeAngle)}
              </span>
              <span className="text-[#95ae91]">Next Clearing</span>
              <span className="text-[#f4f9f2] font-medium">
                {hud.nearestUndiscovered.name}
              </span>
              <span aria-hidden="true" className="text-[#5e745b]">
                ·
              </span>
              <span className="text-[#facc15]">{hud.nearestUndiscovered.distance}m</span>
            </>
          ) : (
            <span className="text-[#86efac]">All 5 Garden Clearings Discovered</span>
          )}
        </div>

        {/* Top-Right Compact Square Utility Icon Controls */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Garden Field Guide [H]"
              title="Garden Field Guide [H]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGuide();
              }}
              className="hud-surface w-10 h-10 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <GuideBookIcon />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={showMinimap ? 'Hide garden minimap [Tab]' : 'Show garden minimap [Tab]'}
              title="Toggle Minimap [Tab]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMinimap();
              }}
              className="hud-surface w-10 h-10 rounded-md hidden sm:flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <MapToggleIcon active={showMinimap} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Shift time of day [T]"
              title="Shift Time of Day [T]"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleTime();
              }}
              className="hud-surface w-10 h-10 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <SunMoonIcon isNight={isNight} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio [M]' : 'Mute audio [M]'}
              title={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="hud-surface w-10 h-10 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <AudioIcon muted={muted} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game [P]"
              title="Pause Game [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="hud-surface w-10 h-10 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <PauseIcon />
            </button>
          </div>

          {/* Secondary row: photo mode + performance readout toggle */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Photo mode [C]"
              title="Photo Mode [C]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPhotoMode();
              }}
              className="hud-surface w-9 h-9 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer"
            >
              <CameraIcon />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={showPerf ? 'Hide performance readout [G]' : 'Show performance readout [G]'}
              title={showPerf ? 'Hide Perf Readout [G]' : 'Show Perf Readout [G]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePerf();
              }}
              className={`hud-surface w-9 h-9 rounded-md flex items-center justify-center hover:border-[#b6d6b2]/50 active:scale-95 transition-all cursor-pointer font-mono-tech text-[10px] ${
                showPerf ? 'text-[#a3e635] border-[#a3e635]/50' : 'text-[#95ae91]'
              }`}
            >
              FPS
            </button>
          </div>

          {/* Live performance readout */}
          {showPerf && (
            <div className="hud-surface rounded px-2 py-1 font-mono-tech text-[10px] text-[#9fb89a] whitespace-nowrap">
              <span className={hud.fps >= 50 ? 'text-[#86efac]' : hud.fps >= 30 ? 'text-[#facc15]' : 'text-[#fb7185]'}>
                {hud.fps} FPS
              </span>
              <span aria-hidden="true" className="text-[#5e745b]">
                {' '}
                ·{' '}
              </span>
              <span>Q{hud.qualityPct}%</span>
            </div>
          )}
        </div>
      </div>

      {/* Transient Hidden Clearing Discovery Banner */}
      {hud.discoveryBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 hud-surface rounded-md px-5 py-3 text-center max-w-md"
        >
          <div className="font-mono-tech text-[11px] tracking-[0.16em] uppercase text-[#facc15]">
            Clearing Discovered
          </div>
          <div className="font-display text-2xl font-semibold text-[#f5faf3] leading-snug">
            {hud.discoveryBanner.name}
          </div>
          <div className="text-xs text-[#b7ccb3] mt-0.5">{hud.discoveryBanner.subtitle}</div>
        </div>
      )}

      {/* Exact Center Botanical Crosshair Reticle + Quiet Subject Identifier */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <line
            x1="12"
            y1="4"
            x2="12"
            y2="9"
            stroke={hud.canPlant ? activeMeta.primaryHex : '#d4e2d1'}
            strokeOpacity={hud.canPlant ? '0.9' : '0.45'}
            strokeWidth="1.4"
          />
          <line
            x1="12"
            y1="15"
            x2="12"
            y2="20"
            stroke={hud.canPlant ? activeMeta.primaryHex : '#d4e2d1'}
            strokeOpacity={hud.canPlant ? '0.9' : '0.45'}
            strokeWidth="1.4"
          />
          <line
            x1="4"
            y1="12"
            x2="9"
            y2="12"
            stroke={hud.canPlant ? activeMeta.primaryHex : '#d4e2d1'}
            strokeOpacity={hud.canPlant ? '0.9' : '0.45'}
            strokeWidth="1.4"
          />
          <line
            x1="15"
            y1="12"
            x2="20"
            y2="12"
            stroke={hud.canPlant ? activeMeta.primaryHex : '#d4e2d1'}
            strokeOpacity={hud.canPlant ? '0.9' : '0.45'}
            strokeWidth="1.4"
          />
          <circle
            cx="12"
            cy="12"
            r="1.3"
            fill={hud.canPlant ? activeMeta.primaryHex : '#e8efe6'}
            fillOpacity="0.9"
          />
        </svg>
      </div>

      {/* Bottom-Right Orientation Minimap (desktop/tablet, toggleable with Tab) */}
      {showMinimap && (
        <div className="fixed bottom-4 right-4 hidden sm:block pointer-events-none">
          <BotanicalMinimap
            playerX={hud.playerCoords.x}
            playerZ={hud.playerCoords.z}
            playerYaw={hud.playerCoords.yaw}
            clearings={hud.clearings}
            plantedDots={hud.plantedDots}
          />
        </div>
      )}

      {/* Bottom Perimeter Seed Satchel & Live Botanical Look-At Context.
          On touch devices the satchel is replaced by the TouchControls seed
          sheet, so this strip floats higher — clear of the joystick & plant trigger. */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 max-w-[94vw] flex flex-col items-center gap-1.5 ${
          isTouch ? 'bottom-48' : 'bottom-4'
        }`}
      >
        {/* Quiet contextual identifier / planting hint */}
        {(hud.lookAt || aimPrompt || hud.partingActive) && (
          <div className="hud-surface rounded px-3 py-1 text-[11px] font-mono-tech text-[#d5e4d1] flex items-center gap-2 whitespace-nowrap max-w-[92vw] overflow-hidden text-ellipsis">
            {aimPrompt ? (
              <span className={hud.aimReason === 'water_lotus_only' ? 'text-[#7dd3fc]' : 'text-[#86efac]'}>
                {aimPrompt}
              </span>
            ) : hud.partingActive ? (
              <span className="text-[#bef264]">Brushing through swaying flower stems</span>
            ) : hud.lookAt ? (
              <>
                <span className="font-semibold" style={{ color: hud.lookAt.accentHex }}>
                  {hud.lookAt.label}
                </span>
                <span aria-hidden="true" className="text-[#5e745b]">
                  ·
                </span>
                <span className="text-[#b2c7ae] truncate">{hud.lookAt.detail}</span>
              </>
            ) : null}
          </div>
        )}

        {/* Seed satchel — desktop / fine-pointer only (touch uses the seed sheet) */}
        {!isTouch && (
        <div className="hud-surface rounded-md px-2.5 pt-2 pb-1.5 flex flex-col items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-2 sm:gap-2.5 text-xs font-mono-tech text-[#c5d7c1] whitespace-nowrap px-1">
            <span className="font-medium text-[#f4f9f2]">{activeMeta.name}</span>
            <span aria-hidden="true" className="text-[#5e745b] hidden sm:inline">
              ·
            </span>
            <span className="text-[#a8bda4] hidden sm:inline">{activeMeta.role}</span>
            <span aria-hidden="true" className="text-[#5e745b]">
              ·
            </span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPlant();
              }}
              className={`underline underline-offset-4 transition-colors cursor-pointer ${
                hud.canPlant
                  ? 'text-[#a3e635] hover:text-[#d9f99d] decoration-[#a3e635]/50'
                  : 'text-[#7dd3fc] hover:text-[#bae6fd] decoration-[#7dd3fc]/50'
              }`}
            >
              <span className="sm:hidden">Plant</span>
              <span className="hidden sm:inline">Plant [E / Click]</span>
            </button>
          </div>

          <div
            className="flex items-center gap-1"
            role="radiogroup"
            aria-label="Flower seed species"
          >
            {PLANTABLE_SPECIES.map((sp) => {
              const active = sp.id === hud.selectedSpecies;
              return (
                <button
                  key={sp.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`${sp.name} [${sp.key}]`}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectSpecies(sp.id);
                  }}
                  className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1d2c1f] text-[#ffffff] border border-[#b6d6b2]/60'
                      : 'text-[#a8bda4] border border-transparent hover:bg-[#131b14] hover:text-[#e8efe6]'
                  }`}
                >
                  <span className="font-mono-tech text-[10px] text-[#7c9478]">{sp.key}</span>
                  <SpeciesFlowerIcon species={sp.id} className="w-4 h-4 shrink-0" />
                  <span className="hidden md:inline text-xs font-medium">
                    {sp.name.split(' ').slice(-1)[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
