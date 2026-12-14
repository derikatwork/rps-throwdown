// The Dohyo: Tetsuya's home. A sumo ring under its suspended roof: the purple drape,
// a coloured tassel hanging from each corner, the crowd banked up in the dark, and the
// raised clay ring with its straw bales. The tassels sway.
// Stage canvas: 960×540, fighters stand on y=460, the roof centred.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

/** Rows of the crowd: y, head spacing, offset, colour. */
const CROWD: ReadonlyArray<readonly [number, number, number, string]> = [
  [276, 26, 0, '#150f1e'],
  [302, 28, 12, '#1a1326'],
  [330, 30, 4, '#20172e'],
  [360, 32, 18, '#271c36'],
];

/** Tassels from the roof's corners: x, top, colour, sway duration and delay. */
const TASSELS: ReadonlyArray<readonly [number, number, string, number, number]> = [
  [214, 118, '#2f9a5a', 4.2, 0],
  [304, 104, '#efe6d2', 4.8, -1.6],
  [656, 104, '#c8342c', 4.5, -0.8],
  [746, 118, '#1d1a22', 5.1, -2.4],
];

export function TheDohyo() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('hall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0e0a16" />
          <stop offset="0.6" stopColor="#1e1426" />
          <stop offset="1" stopColor="#2a1a2c" />
        </linearGradient>
        <radialGradient id={id('light')} cx="0.5" cy="0.2" r="0.6">
          <stop offset="0" stopColor="#ffe9b8" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ffe9b8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('clay')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d2aa72" />
          <stop offset="1" stopColor="#7a5634" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#100808" stopOpacity="0" />
          <stop offset="1" stopColor="#100808" stopOpacity="0.8" />
        </linearGradient>
      </defs>

      {/* the hall in the dark, lit from above the ring */}
      <rect width="960" height="540" fill={url('hall')} />
      <rect width="960" height="540" fill={url('light')} />

      {/* the crowd, banked up behind the ring */}
      {CROWD.map(([y, step, offset, colour]) => (
        <g key={y} fill={colour}>
          <rect x="0" y={y + 8} width="960" height={40} />
          {Array.from({ length: Math.ceil(960 / step) + 1 }, (_, i) => (
            <circle key={i} cx={i * step + offset} cy={y + 4} r={step * 0.32} />
          ))}
        </g>
      ))}

      {/* the suspended roof, its purple drape and the tassels at the corners */}
      <path d="M150 112 Q480 64 810 112 L790 92 Q480 40 170 92 Z" fill="#3a2418" />
      <path d="M200 92 Q480 26 760 92 L700 60 Q480 4 260 60 Z" fill="#2a1a12" />
      <path d="M440 22 H520 L508 10 H452 Z" fill="#2a1a12" />
      <path d="M150 112 Q480 64 810 112" stroke="#d9a441" strokeWidth="3" fill="none" />
      <path d="M168 110 Q480 66 792 110 L792 128 Q760 136 740 126 Q700 138 660 124 Q620 136 580 122 Q540 132 480 120 Q420 132 380 122 Q340 136 300 124 Q260 138 220 126 Q200 136 168 128 Z" fill="#5a2d82" />
      {TASSELS.map(([x, top, colour, dur, delay]) => (
        <g
          key={x}
          className="tassel"
          data-px="tassel"
          style={{ '--dur': `${dur}s`, '--delay': `${delay}s` } as CSSProperties}
        >
          <path d={`M${x} ${top} V${top + 64}`} stroke={colour} strokeWidth="4" />
          <circle cx={x} cy={top + 68} r="7" fill={colour} />
          <path d={`M${x - 10} ${top + 74} L${x + 10} ${top + 74} L${x + 14} ${top + 124} L${x - 14} ${top + 124} Z`} fill={colour} />
          <path d={`M${x - 6} ${top + 80} V${top + 120} M${x + 6} ${top + 80} V${top + 120}`} stroke="#000000" strokeOpacity="0.25" strokeWidth="2.5" />
        </g>
      ))}

      {/* the clay ring: the platform, the straw bales, the white starting lines */}
      <path d="M0 412 L960 412 L960 540 L0 540 Z" fill={url('clay')} />
      <rect y="410" width="960" height="6" fill="#e6c48a" />
      <ellipse cx="480" cy="500" rx="430" ry="78" fill="none" stroke="#c9b27a" strokeWidth="12" />
      <ellipse cx="480" cy="500" rx="430" ry="78" fill="none" stroke="#8a7446" strokeWidth="3" strokeDasharray="22 10" />
      <g fill="#f2ead8" opacity="0.8">
        <rect x="440" y="480" width="8" height="22" />
        <rect x="512" y="480" width="8" height="22" />
      </g>

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
