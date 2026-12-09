import { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onOpenGuide: () => void;
  onPhotoMode: () => void;
  onSetTimePreset: (timeOfDay: number) => void;
  onResetGarden: () => void;
  onReturnTitle: () => void;
}

const TIME_PRESETS = [
  { label: 'Dawn', value: 0.26 },
  { label: 'Morning', value: 0.37 },
  { label: 'Noon', value: 0.52 },
  { label: 'Golden Hour', value: 0.71 },
  { label: 'Starlit Night', value: 0.94 },
];

export function PauseModal({
  hud,
  onResume,
  onOpenGuide,
  onPhotoMode,
  onSetTimePreset,
  onResetGarden,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="hud-surface rounded-lg w-full max-w-md p-6 sm:p-7 text-[#e8efe6]">
        <div className="flex items-baseline justify-between border-b border-[#b6d6b2]/15 pb-3.5">
          <h2 id="pause-title" className="font-display text-3xl font-semibold tracking-wide text-[#f5faf3]">
            Garden Paused
          </h2>
          <span className="font-mono-tech text-xs text-[#9cb598]">
            {hud.phaseName} · {hud.clockText}
          </span>
        </div>

        {/* Tabular Exploration Summary */}
        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="bg-[#0d130e] border border-[#b6d6b2]/12 rounded px-3 py-2.5">
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#8fa88b]">
              Clearings
            </div>
            <div className="font-mono-tech text-2xl font-semibold text-[#facc15] mt-0.5">
              {hud.discoveredCount}/{hud.totalClearings}
            </div>
          </div>
          <div className="bg-[#0d130e] border border-[#b6d6b2]/12 rounded px-3 py-2.5">
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#8fa88b]">
              Planted
            </div>
            <div className="font-mono-tech text-2xl font-semibold text-[#86efac] mt-0.5">
              {hud.plantedCount}
            </div>
          </div>
          <div className="bg-[#0d130e] border border-[#b6d6b2]/12 rounded px-3 py-2.5">
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[#8fa88b]">
              Steps
            </div>
            <div className="font-mono-tech text-2xl font-semibold text-[#e8efe6] mt-0.5">
              {hud.stepsWalked}
            </div>
          </div>
        </div>

        {/* Lighting Preset Selector */}
        <div className="mt-5">
          <div className="text-xs font-medium text-[#b5cab1] mb-2">Lighting Cycle</div>
          <div className="grid grid-cols-5 gap-1.5">
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSetTimePreset(preset.value)}
                className="px-1.5 py-1.5 text-[11px] font-mono-tech rounded bg-[#121a13] border border-[#b6d6b2]/20 text-[#d4e5d1] hover:bg-[#1e2c20] hover:border-[#b6d6b2]/50 transition-colors cursor-pointer whitespace-nowrap text-center"
              >
                {preset.label === 'Golden Hour'
                  ? 'Golden'
                  : preset.label === 'Starlit Night'
                  ? 'Night'
                  : preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Controls Reference */}
        <p className="mt-5 text-xs text-[#92aa8e] font-mono-tech leading-relaxed">
          WASD / Arrows Move · Mouse Look · Click / E Plant · 1–6 Species · T Time · C Photo · H
          Guide · Tab Map
        </p>
        <p className="mt-1.5 text-[11px] text-[#6f8a6c] font-mono-tech">
          Your garden auto-saves to this device — close the tab and continue anytime.
        </p>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 text-sm font-medium bg-[#e8f2e4] text-[#080c08] rounded-md hover:bg-white transition-colors cursor-pointer"
          >
            Resume Exploring
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenGuide}
              className="w-full py-2 px-3 text-xs font-medium bg-[#18251a] text-[#e8f2e4] border border-[#b6d6b2]/30 rounded-md hover:bg-[#223425] transition-colors cursor-pointer"
            >
              Field Guide [H]
            </button>
            <button
              type="button"
              onClick={onPhotoMode}
              className="w-full py-2 px-3 text-xs font-medium bg-[#18251a] text-[#e8f2e4] border border-[#b6d6b2]/30 rounded-md hover:bg-[#223425] transition-colors cursor-pointer"
            >
              Photo Mode [C]
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onResetGarden}
              className="py-2 px-3 text-xs font-medium bg-[#131b14] text-[#d6e4d3] border border-[#b6d6b2]/20 rounded-md hover:bg-[#1b271d] transition-colors cursor-pointer"
            >
              Reset Garden
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2 px-3 text-xs font-medium bg-[#131b14] text-[#d6e4d3] border border-[#b6d6b2]/20 rounded-md hover:bg-[#1b271d] transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
