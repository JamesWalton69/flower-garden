import { ClearingProgressItem, MinimapFlowerDot, WORLD_RADIUS } from '../game/types';

interface BotanicalMinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  clearings: ClearingProgressItem[];
  plantedDots: MinimapFlowerDot[];
}

// Project world (x, z) centered at (0, -8) into SVG 120x120 map coordinates
function toMap(wx: number, wz: number): [number, number] {
  const scale = 52 / WORLD_RADIUS;
  const mx = 60 + wx * scale;
  const my = 60 + (wz + 8) * scale;
  return [mx, my];
}

// Winding paths matching worldGen.ts polylines for accurate visual orientation
const MAP_PATHS: Array<Array<[number, number]>> = [
  [
    [0, 26],
    [0, 18],
    [1.1, 11],
    [-0.5, 4],
    [0, -1.5],
    [0, -18.5],
    [-2.5, -24],
    [-9.5, -29],
    [-16, -33],
  ],
  [
    [0.5, 6],
    [9, 4],
    [17, -1],
    [22, -8],
    [24, -16],
    [17, -23],
    [6, -22],
    [-2.5, -24],
  ],
  [
    [-0.5, 8],
    [-9, 7],
    [-17, 3],
    [-23, -1],
    [-25, -5],
    [-24, -16],
    [-21, -26],
    [-16, -33],
  ],
];

const POLYLINE_STRINGS = MAP_PATHS.map((pts) =>
  pts
    .map(([x, z]) => {
      const [mx, my] = toMap(x, z);
      return `${mx.toFixed(1)},${my.toFixed(1)}`;
    })
    .join(' ')
);

export function BotanicalMinimap({
  playerX,
  playerZ,
  playerYaw,
  clearings,
  plantedDots,
}: BotanicalMinimapProps) {
  const [px, py] = toMap(playerX, playerZ);
  const [pondX, pondY] = toMap(0, -10);
  const scale = 52 / WORLD_RADIUS;
  const yawDeg = (playerYaw * 180) / Math.PI;

  return (
    <div
      className="hud-surface rounded-md p-2 flex flex-col items-center gap-1"
      aria-label="Garden orientation minimap"
    >
      <svg viewBox="0 0 120 120" className="w-[122px] h-[122px] block" aria-hidden="true">
        {/* Valley boundary */}
        <circle
          cx="60"
          cy="60"
          r="53"
          fill="#070d08"
          stroke="#4d684a"
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {/* Winding limestone paths */}
        {POLYLINE_STRINGS.map((points, i) => (
          <polyline
            key={i}
            points={points}
            fill="none"
            stroke="#c2b494"
            strokeOpacity="0.42"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Whispering Lotus Pond */}
        <ellipse
          cx={pondX}
          cy={pondY}
          rx={11.2 * scale}
          ry={8.6 * scale}
          fill="#164e63"
          fillOpacity="0.72"
          stroke="#38bdf8"
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
        {/* Cedar Bridge line */}
        <line
          x1={pondX}
          y1={toMap(0, -1.5)[1]}
          x2={pondX}
          y2={toMap(0, -18.5)[1]}
          stroke="#d99756"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Player-planted flowers */}
        {plantedDots.map((dot, idx) => {
          const [fx, fy] = toMap(dot.x, dot.z);
          return <circle key={idx} cx={fx} cy={fy} r="1.45" fill={dot.color} fillOpacity="0.9" />;
        })}

        {/* 5 Garden Clearings: solid gold circle when discovered, hollow diamond when undiscovered */}
        {clearings.map((c) => {
          const [cx, cy] = toMap(c.x, c.z);
          if (c.discovered) {
            return (
              <g key={c.id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="3.2"
                  fill="#facc15"
                  fillOpacity="0.92"
                  stroke="#050805"
                  strokeWidth="0.9"
                />
              </g>
            );
          }
          return (
            <polygon
              key={c.id}
              points={`${cx},${cy - 3.6} ${cx + 3.6},${cy} ${cx},${cy + 3.6} ${cx - 3.6},${cy}`}
              fill="#0a0f0a"
              stroke="#fbbf24"
              strokeWidth="1.2"
            />
          );
        })}

        {/* Player gaze cone & directional marker */}
        <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${yawDeg.toFixed(1)})`}>
          <path d="M0 0 L-8 -15 A17 17 0 0 1 8 -15 Z" fill="#a3e635" fillOpacity="0.22" />
          <polygon points="0,-5 3.4,3.2 0,1.4 -3.4,3.2" fill="#f4faf2" stroke="#060906" strokeWidth="0.8" />
        </g>

        {/* Cardinal N marker */}
        <text
          x="60"
          y="10"
          textAnchor="middle"
          fill="#9ab596"
          fontSize="7.5"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
        >
          N
        </text>
      </svg>
      <div className="flex items-center justify-between w-full px-1 text-[10px] font-mono-tech text-[#8ca688]">
        <span>◇ Hidden</span>
        <span>[Tab] Map</span>
      </div>
    </div>
  );
}
