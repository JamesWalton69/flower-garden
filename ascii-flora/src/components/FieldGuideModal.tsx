import { useState } from 'react';
import { HudSnapshot, PLANTABLE_SPECIES } from '../game/types';
import { SpeciesFlowerIcon } from './BotanicalIcons';

interface FieldGuideModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onTravel: (clearingId: string) => void;
}

type GuideTab = 'clearings' | 'species' | 'controls';

export function FieldGuideModal({ hud, onClose, onTravel }: FieldGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('clearings');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
    >
      <div className="hud-surface rounded-lg w-full max-w-xl p-5 sm:p-6 text-[#e8efe6] max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#b6d6b2]/15 pb-3.5 gap-4">
          <div>
            <h2
              id="guide-title"
              className="font-display text-3xl font-semibold tracking-wide text-[#f5faf3] leading-none"
            >
              Garden Field Guide
            </h2>
            <p className="mt-1 text-xs font-mono-tech text-[#95ae91]">
              {hud.discoveredCount}/{hud.totalClearings} Clearings · {hud.plantedCount} Planted ·{' '}
              {hud.phaseName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-mono-tech rounded bg-[#141e15] border border-[#b6d6b2]/25 text-[#d9e8d6] hover:bg-[#1e2d20] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Close [H]
          </button>
        </div>

        {/* Clean Segmented Tabs */}
        <div
          className="mt-4 grid grid-cols-3 gap-1 p-1 bg-[#0b100c] border border-[#b6d6b2]/15 rounded-md"
          role="tablist"
          aria-label="Field guide sections"
        >
          {(
            [
              { id: 'clearings', label: '5 Clearings' },
              { id: 'species', label: '6 Species' },
              { id: 'controls', label: 'How to Play' },
            ] as Array<{ id: GuideTab; label: string }>
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`py-2 px-3 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#1f2f21] text-white border border-[#b6d6b2]/45'
                    : 'text-[#9bb397] border border-transparent hover:text-[#e8efe6]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="mt-4 overflow-y-auto pr-1 space-y-2.5 flex-1">
          {tab === 'clearings' && (
            <>
              <p className="text-xs text-[#b5cab1] leading-relaxed">
                Follow the winding limestone pathways, stone lantern archways, and your top compass
                to discover all five botanical clearings across the valley. Discovered clearings can
                be reached instantly with{' '}
                <span className="text-[#86efac]">Travel</span>.
              </p>
              <div className="space-y-2 mt-2">
                {hud.clearings.map((c) => {
                  const dx = c.x - hud.playerCoords.x;
                  const dz = c.z - hud.playerCoords.z;
                  const dist = Math.round(Math.hypot(dx, dz));
                  const dirText =
                    Math.abs(dz) > Math.abs(dx) * 1.4
                      ? dz < 0
                        ? 'North'
                        : 'South'
                      : Math.abs(dx) > Math.abs(dz) * 1.4
                      ? dx > 0
                        ? 'East'
                        : 'West'
                      : `${dz < 0 ? 'North' : 'South'}-${dx > 0 ? 'East' : 'West'}`;

                  return (
                    <div
                      key={c.id}
                      className="rounded-md bg-[#0b110c] border border-[#b6d6b2]/15 px-3.5 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-display text-lg font-semibold leading-tight ${
                              c.discovered ? 'text-[#f5faf3]' : 'text-[#b5cab1]'
                            }`}
                          >
                            {c.name}
                          </span>
                        </div>
                        <p className="text-xs text-[#9cb498] mt-0.5">{c.subtitle}</p>
                      </div>
                      <div className="text-right shrink-0 font-mono-tech text-[11px] flex flex-col items-end gap-1">
                        <div
                          className={
                            c.discovered ? 'text-[#86efac] font-medium' : 'text-[#fbbf24]'
                          }
                        >
                          {c.discovered ? 'Discovered' : 'Undiscovered'}
                        </div>
                        <div className="text-[#7f987b] mt-0.5">
                          {dist < 6 ? 'Here now' : `${dist}m ${dirText}`}
                        </div>
                        {c.discovered && (
                          <button
                            type="button"
                            onClick={() => onTravel(c.id)}
                            className="px-2.5 py-1 text-[10px] font-medium rounded bg-[#18251a] border border-[#b6d6b2]/30 text-[#d9e8d6] hover:bg-[#223425] hover:border-[#a3e635]/50 transition-colors cursor-pointer"
                          >
                            Travel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'species' && (
            <>
              <p className="text-xs text-[#b5cab1] leading-relaxed">
                Select any species with keys <span className="font-mono-tech text-[#e8efe6]">1–6</span>{' '}
                (or scroll wheel) and click or press{' '}
                <span className="font-mono-tech text-[#e8efe6]">E</span> to sprout a living 3D
                bloom right where the ground ring sits.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                {PLANTABLE_SPECIES.map((sp) => (
                  <div
                    key={sp.id}
                    className="rounded-md bg-[#0b110c] border border-[#b6d6b2]/15 p-3 flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded bg-[#141f15] border border-[#b6d6b2]/20 flex items-center justify-center shrink-0">
                      <SpeciesFlowerIcon species={sp.id} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-medium text-[#f2f7f0] truncate">
                          {sp.name}
                        </span>
                        <span className="font-mono-tech text-[11px] text-[#8ca688]">[{sp.key}]</span>
                      </div>
                      <p className="text-xs text-[#9eb69a] mt-0.5">{sp.role}</p>
                      <p className="font-mono-tech text-[11px] text-[#7c9478] mt-1">
                        {sp.id === 'lotus'
                          ? 'Grows on pond water & soil · Glows at night'
                          : sp.bioluminescent > 0.7
                          ? `Up to ${sp.maxHeight.toFixed(1)}m · Glows at night`
                          : `Soil meadow · ${sp.minHeight.toFixed(1)}–${sp.maxHeight.toFixed(1)}m tall`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'controls' && (
            <div className="space-y-2.5 text-xs text-[#b8cdb4]">
              <div className="rounded-md bg-[#0b110c] border border-[#b6d6b2]/15 p-3.5 space-y-2">
                <div className="text-sm font-medium text-[#f2f7f0]">Movement & Camera</div>
                <div className="grid grid-cols-[120px_1fr] gap-y-1.5 font-mono-tech text-[11px]">
                  <span className="text-[#a3e635]">W A S D</span>
                  <span className="font-sans text-[#c6d8c3]">Walk forward, back, and strafe smoothly through flower beds</span>
                  <span className="text-[#a3e635]">Arrow Keys</span>
                  <span className="font-sans text-[#c6d8c3]">Walk forward/back and turn left/right smoothly</span>
                  <span className="text-[#a3e635]">Shift</span>
                  <span className="font-sans text-[#c6d8c3]">Brisk walk across pathways and clearings</span>
                  <span className="text-[#a3e635]">Mouse / Drag</span>
                  <span className="font-sans text-[#c6d8c3]">Click the canvas for 360° first-person look, or click-and-drag anytime</span>
                </div>
              </div>

              <div className="rounded-md bg-[#0b110c] border border-[#b6d6b2]/15 p-3.5 space-y-2">
                <div className="text-sm font-medium text-[#f2f7f0]">Touch Devices</div>
                <div className="grid grid-cols-[120px_1fr] gap-y-1.5 font-mono-tech text-[11px]">
                  <span className="text-[#a3e635]">Left Stick</span>
                  <span className="font-sans text-[#c6d8c3]">Analog walking — push fully to sprint</span>
                  <span className="text-[#a3e635]">Drag Right Side</span>
                  <span className="font-sans text-[#c6d8c3]">Look around freely with your other thumb</span>
                  <span className="text-[#a3e635]">Tap / PLANT</span>
                  <span className="font-sans text-[#c6d8c3]">Sprout the selected bloom at the planting ring</span>
                  <span className="text-[#a3e635]">Seed Button</span>
                  <span className="font-sans text-[#c6d8c3]">Open the satchel sheet to switch species</span>
                </div>
              </div>

              <div className="rounded-md bg-[#0b110c] border border-[#b6d6b2]/15 p-3.5 space-y-2">
                <div className="text-sm font-medium text-[#f2f7f0]">Garden Interactions</div>
                <div className="grid grid-cols-[120px_1fr] gap-y-1.5 font-mono-tech text-[11px]">
                  <span className="text-[#facc15]">Walk in Beds</span>
                  <span className="font-sans text-[#c6d8c3]">Towering stems and grass physically bend aside and rustle as you pass</span>
                  <span className="text-[#facc15]">Click / E / Space</span>
                  <span className="font-sans text-[#c6d8c3]">Plant the selected flower at the glowing 3D ring (Lotus [4] works on water!)</span>
                  <span className="text-[#facc15]">1–6 / Scroll</span>
                  <span className="font-sans text-[#c6d8c3]">Switch between all 6 botanical species</span>
                  <span className="text-[#facc15]">T</span>
                  <span className="font-sans text-[#c6d8c3]">Jump between Morning, Noon, Golden Hour, Starlit Night, and Dawn</span>
                  <span className="text-[#facc15]">C</span>
                  <span className="font-sans text-[#c6d8c3]">Capture a PNG photograph of the current ASCII view</span>
                  <span className="text-[#facc15]">G</span>
                  <span className="font-sans text-[#c6d8c3]">Toggle the FPS & render-quality readout</span>
                  <span className="text-[#facc15]">Tab / H / M / P</span>
                  <span className="font-sans text-[#c6d8c3]">Toggle Minimap, open Field Guide, mute ambient audio, or pause</span>
                  <span className="text-[#facc15]">Auto-Save</span>
                  <span className="font-sans text-[#c6d8c3]">Your garden, discoveries & position save to this device automatically</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="mt-4 pt-3 border-t border-[#b6d6b2]/15 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-medium bg-[#e8f2e4] text-[#080c08] rounded-md hover:bg-white transition-colors cursor-pointer"
          >
            Back to Garden
          </button>
        </div>
      </div>
    </div>
  );
}
