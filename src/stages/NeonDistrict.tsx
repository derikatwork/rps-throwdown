// Neon District: Ji-woo's home. A Seoul alley rooftop at night in the rain: stacked
// neon signs on the buildings either side, the city behind, the wet roof throwing the
// colours back. Rain streaks fall and the signs flicker.
// Stage canvas: 960×540, fighters stand on y=460. The signs carry icons, never text.
import type { CSSProperties, ReactNode } from 'react';
import { useSvgIds } from './svgIds';

/** Far towers: x, width, top. */
const TOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 60, 200], [52, 70, 150], [118, 44, 230], [300, 56, 190], [350, 40, 140], [386, 64, 220],
  [446, 30, 90], [470, 58, 170], [524, 48, 210], [566, 70, 150], [632, 36, 236], [880, 80, 180],
];

/** Lit windows in the far towers: x, y, colour. */
const WINDOWS: ReadonlyArray<readonly [number, number, string]> = [
  [14, 220, '#5ad1ff'], [70, 170, '#ff7ac8'], [90, 210, '#5ad1ff'], [130, 250, '#ffe066'],
  [312, 206, '#ff7ac8'], [360, 160, '#5ad1ff'], [372, 200, '#ffe066'], [400, 240, '#5ad1ff'],
  [482, 190, '#ff7ac8'], [500, 230, '#5ad1ff'], [536, 226, '#ffe066'], [580, 170, '#5ad1ff'],
  [606, 210, '#ff7ac8'], [644, 256, '#5ad1ff'], [896, 200, '#ffe066'], [930, 240, '#ff7ac8'],
];

/** A neon sign: a dark board with a glowing border and a glowing icon. */
function Sign({ x, y, w, h, colour, marks }: { x: number; y: number; w: number; h: number; colour: string; marks: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} fill="#160c26" />
      <rect x="4" y="4" width={w - 8} height={h - 8} fill="none" stroke={colour} strokeWidth="4" />
      <g stroke={colour} strokeWidth="5" fill="none" strokeLinecap="square">
        {marks}
      </g>
    </g>
  );
}

/** Flicker timing for each sign: duration and delay in seconds. */
const FLICKER = [
  [6.3, -1.1], [7.9, -4.2], [5.7, -2.6], [8.6, -0.3], [6.9, -5.1],
] as const;

/**
 * Rain: rows of streaks 45 units apart, each row shifted 15 units left of the one
 * above, so sliding the whole layer by (−15, 45) loops without a seam.
 */
function rain(): string {
  const row = [0, 70, 150, 205, 290, 340, 430, 505, 560, 640, 700, 790, 845, 930, 1010, 1080];
  const offset = [0, 22, 8, 30, 14, 4, 26, 18, 10, 34, 2, 20, 28, 6, 16, 24];
  let d = '';
  for (let k = -2; k <= 13; k++) {
    for (let i = 0; i < row.length; i++) {
      const x = (row[i] as number) - 15 * k - 60;
      const y = 45 * k + (offset[i] as number);
      d += `M${x} ${y} l-4 16 `;
    }
  }
  return d;
}

export function NeonDistrict() {
  const { id, url } = useSvgIds();
  // Icons, not lettering: a ring, a bowl with steam, a star, a cup, notes.
  const signs: Array<{ x: number; y: number; w: number; h: number; colour: string; marks: ReactNode }> = [
    { x: 196, y: 70, w: 54, h: 170, colour: '#ff3fa4', marks: <path d="M14 34 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M27 66 L40 85 L27 104 L14 85 Z M14 136 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0" /> },
    { x: 92, y: 250, w: 130, h: 52, colour: '#36e0ff', marks: <path d="M34 22 H96 Q92 40 65 40 Q38 40 34 22 M50 16 Q46 12 50 8 M65 16 Q61 12 65 8 M80 16 Q76 12 80 8" /> },
    { x: 706, y: 56, w: 58, h: 190, colour: '#ffe066', marks: <path d="M29 18 L34 32 L48 32 L37 41 L41 55 L29 46 L17 55 L21 41 L10 32 L24 32 Z M29 76 V112 M14 140 H44 V160 Q44 170 29 170 Q14 170 14 160 Z" /> },
    { x: 772, y: 236, w: 140, h: 56, colour: '#9b6bff', marks: <path d="M30 36 a7 7 0 1 0 0.1 0 M37 36 V14 H58 V30 M58 30 a7 7 0 1 0 0.1 0 M76 28 Q86 16 96 28 T116 28" /> },
    { x: 426, y: 26, w: 108, h: 44, colour: '#ff5a5a', marks: <path d="M36 12 H62 V24 Q62 32 49 32 Q36 32 36 24 Z M62 16 H70 V22 H62 M76 30 H88" /> },
  ];
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#06051a" />
          <stop offset="0.5" stopColor="#191243" />
          <stop offset="0.75" stopColor="#3b1a52" />
        </linearGradient>
        <linearGradient id={id('roof')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2448" />
          <stop offset="1" stopColor="#0d0a1c" />
        </linearGradient>
        <linearGradient id={id('glint')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05040f" stopOpacity="0" />
          <stop offset="1" stopColor="#05040f" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {/* night sky and the city behind, a mast with a red light in the middle */}
      <rect width="960" height="540" fill={url('sky')} />
      <g fill="#120d2c">
        {TOWERS.map(([x, w, top], i) => (
          <rect key={i} x={x} y={top} width={w} height={400 - top} />
        ))}
        <path d="M458 90 L460 20 L462 90 Z" />
      </g>
      <circle cx="460" cy="22" r="4" fill="#ff4a5a" />
      <g opacity="0.6">
        {WINDOWS.map(([x, y, c], i) => (
          <rect key={i} x={x} y={y} width="8" height="6" fill={c} />
        ))}
      </g>

      {/* the buildings either side of the alley, carrying the signs */}
      <path d="M0 40 H260 V400 H0 Z" fill="#1d1638" />
      <path d="M690 30 H960 V400 H690 Z" fill="#1d1638" />
      <g fill="#2a2150">
        <rect x="20" y="60" width="150" height="10" />
        <rect x="20" y="150" width="150" height="10" />
        <rect x="20" y="330" width="220" height="10" />
        <rect x="790" y="50" width="150" height="10" />
        <rect x="790" y="150" width="150" height="10" />
        <rect x="700" y="330" width="240" height="10" />
      </g>
      <g fill="#ffcf7a" opacity="0.4">
        <rect x="36" y="90" width="22" height="30" />
        <rect x="90" y="90" width="22" height="30" />
        <rect x="36" y="190" width="22" height="30" />
        <rect x="830" y="90" width="22" height="30" />
        <rect x="884" y="190" width="22" height="30" />
      </g>
      {signs.map((s, i) => (
        <g
          key={i}
          className="neon"
          data-px="neon"
          style={{ '--dur': `${FLICKER[i]![0]}s`, '--delay': `${FLICKER[i]![1]}s` } as CSSProperties}
        >
          <Sign {...s} />
        </g>
      ))}

      {/* rooftop clutter: a water tank, air-con units, the parapet and a rail */}
      <g fill="#14102a">
        <path d="M40 330 H120 V400 H40 Z M50 300 Q80 286 110 300 V330 H50 Z" />
        <rect x="820" y="350" width="90" height="50" />
        <rect x="760" y="370" width="50" height="30" />
      </g>
      <rect y="396" width="960" height="24" fill="#2a2448" />
      <rect y="396" width="960" height="4" fill="#4a3f78" />
      <g stroke="#3a3266" strokeWidth="4">
        <path d="M0 376 H960 M60 376 V396 M240 376 V396 M420 376 V396 M600 376 V396 M780 376 V396" />
      </g>

      {/* the wet roof, the signs' colours thrown back below the fighters' feet */}
      <rect y="418" width="960" height="122" fill={url('roof')} />
      <g opacity="0.35">
        <rect x="200" y="472" width="46" height="60" fill="#ff3fa4" />
        <rect x="110" y="478" width="90" height="14" fill="#36e0ff" />
        <rect x="710" y="470" width="50" height="64" fill="#ffe066" />
        <rect x="790" y="480" width="100" height="14" fill="#9b6bff" />
        <rect x="440" y="486" width="80" height="10" fill="#ff5a5a" />
      </g>
      <rect y="418" width="960" height="14" fill={url('glint')} opacity="0.3" />

      {/* rain, sliding down and to the left */}
      <path className="rain" data-px="rain" d={rain()} stroke="#a9c4ff" strokeWidth="2.5" fill="none" opacity="0.55" />

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
