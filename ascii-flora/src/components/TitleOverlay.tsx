import { BotanicalTitleCrest } from './BotanicalIcons';

export interface SaveSummaryInfo {
  plantedCount: number;
  discoveredCount: number;
  totalClearings: number;
  savedAt: number;
}

interface TitleOverlayProps {
  onStart: () => void;
  onContinue: () => void;
  saveInfo: SaveSummaryInfo | null;
  isTouch: boolean;
}

function formatSavedAgo(savedAt: number): string {
  if (!savedAt) return '';
  const diffMs = Date.now() - savedAt;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function TitleOverlay({ onStart, onContinue, saveInfo, isTouch }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between items-center pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse 68% 58% at 50% 44%, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.42) 60%, rgba(0,0,0,0.16) 100%)',
      }}
    >
      {/* Top breathing space */}
      <div className="h-12" />

      {/* Center Botanical Title Lockup over calm negative space */}
      <div className="flex flex-col items-center text-center px-6 max-w-xl pointer-events-auto">
        <BotanicalTitleCrest className="w-44 h-16 mb-2" />

        <h1
          className="font-display text-6xl sm:text-7xl md:text-8xl font-semibold tracking-[0.06em] text-[#f4f8f1] leading-none hud-text-shadow"
          style={{ textWrap: 'balance' }}
        >
          VERDANT
        </h1>

        <p className="mt-4 text-sm sm:text-base text-[#cfe0cc] tracking-wide font-normal hud-text-shadow max-w-md">
          A living 3D botanical sanctuary rendered in real-time full-color ASCII
        </p>

        <p className="mt-2.5 font-mono-tech text-[11px] sm:text-xs text-[#9cb898] tracking-wide hud-text-shadow">
          Part towering blooms · Plant 6 species · Discover 5 clearings · Day-to-night cycle
        </p>

        <div className="mt-8 flex flex-col items-center gap-3">
          {saveInfo ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onContinue();
                }}
                className="px-9 py-3.5 text-sm sm:text-base font-medium tracking-[0.08em] uppercase bg-[#e8f2e4] text-[#080c08] rounded-md border border-[#f5fbf3] hover:bg-[#ffffff] active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3e635] cursor-pointer whitespace-nowrap shrink-0"
                style={{ boxShadow: '0 8px 32px rgba(0, 0, 0, 0.85)' }}
              >
                Continue Garden
              </button>
              <div className="font-mono-tech text-[11px] text-[#86efac] hud-text-shadow">
                {saveInfo.plantedCount} planted · {saveInfo.discoveredCount}/
                {saveInfo.totalClearings} clearings · saved{' '}
                {formatSavedAgo(saveInfo.savedAt)}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart();
                }}
                className="px-4 py-1.5 text-xs font-mono-tech text-[#9cb898] underline underline-offset-4 decoration-[#5e745b] hover:text-[#d9e8d6] transition-colors cursor-pointer"
              >
                Start a new garden
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="px-9 py-3.5 text-sm sm:text-base font-medium tracking-[0.08em] uppercase bg-[#e8f2e4] text-[#080c08] rounded-md border border-[#f5fbf3] hover:bg-[#ffffff] active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3e635] cursor-pointer whitespace-nowrap shrink-0"
              style={{ boxShadow: '0 8px 32px rgba(0, 0, 0, 0.85)' }}
            >
              Enter Garden
            </button>
          )}
        </div>
      </div>

      {/* Single flat borderless inline control hint over subtle bottom contrast scrim */}
      <div
        className="w-full pt-10 pb-6 px-4 text-center safe-bottom"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.68) 55%, rgba(0,0,0,0) 100%)',
        }}
      >
        <p className="font-mono-tech text-xs sm:text-[13px] text-[#dcead9] tracking-wide hud-text-shadow">
          {isTouch
            ? 'Left Stick Move · Drag Look · Tap or PLANT to Grow · Seed Button Switches Species · Camera Photographs'
            : 'WASD / Arrows Move · Mouse Look · Click / E Plant · 1–6 Species · T Time · H Guide · Tab Map · C Photo · Esc Pause'}
        </p>
      </div>
    </div>
  );
}