// Rooftop Stadium: Nok's home. A Bangkok rooftop ring under floodlights, the city
// skyline in haze behind it. The floodlights flicker.
// Stage canvas: 960×540, fighters stand on y=460, landmarks centred.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [60, 40, 1.4], [150, 95, 1], [235, 30, 1.6], [330, 70, 1], [420, 22, 1.3], [520, 88, 1], [610, 35, 1.5],
  [690, 110, 1], [780, 50, 1.2], [870, 90, 1.5], [920, 20, 1], [110, 150, 1], [560, 150, 1.1], [840, 160, 1],
];

/** Far towers: x, width, top. */
const TOWERS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 70, 250], [62, 48, 210], [104, 66, 268], [166, 40, 190], [200, 72, 240], [268, 54, 292],
  [318, 46, 222], [360, 80, 270], [436, 38, 236], [470, 60, 300], [526, 44, 200], [566, 70, 262],
  [632, 40, 228], [668, 58, 286], [722, 30, 120], [748, 66, 248], [810, 52, 214], [858, 64, 270], [916, 44, 232],
];

/** Lit windows: x, y. */
const WINDOWS: ReadonlyArray<readonly [number, number]> = [
  [20, 270], [40, 300], [76, 232], [90, 262], [120, 290], [180, 210], [186, 250], [222, 262], [250, 300],
  [284, 312], [332, 246], [340, 290], [380, 290], [410, 320], [450, 256], [488, 318], [540, 224], [548, 270],
  [590, 282], [610, 320], [646, 250], [684, 306], [728, 150], [730, 200], [732, 250], [770, 270], [790, 310],
  [826, 236], [874, 292], [900, 330], [930, 256],
];

/** Floodlight heads along the truss, and the flicker timing of each cone. */
const LAMPS: ReadonlyArray<readonly [x: number, dur: number, delay: number]> = [
  [250, 4.7, -1.2], [400, 6.1, -3.4], [560, 5.3, -0.4], [710, 7.2, -2.6],
];

export function RooftopStadium() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050818" />
          <stop offset="0.45" stopColor="#131a3c" />
          <stop offset="0.7" stopColor="#3a2652" />
        </linearGradient>
        <linearGradient id={id('haze')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff8a5c" stopOpacity="0" />
          <stop offset="0.55" stopColor="#ff8a5c" stopOpacity="0.32" />
          <stop offset="1" stopColor="#ff8a5c" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id={id('cone')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4d6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff4d6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('mat')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b4c74" />
          <stop offset="1" stopColor="#1d2742" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060814" stopOpacity="0" />
          <stop offset="1" stopColor="#060814" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {/* night sky */}
      <rect width="960" height="540" fill={url('sky')} />
      <g fill="#ffffff" opacity="0.7">
        {STARS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>

      {/* far skyline with a few lit windows, a needle tower at 735 */}
      <g fill="#1b2146">
        {TOWERS.map(([x, w, top], i) => (
          <rect key={i} x={x} y={top} width={w} height={400 - top} />
        ))}
        <path d="M733 122 L737 60 L741 122 Z" />
      </g>
      <g fill="#ffcf6a" opacity="0.55">
        {WINDOWS.map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="6" height="8" />
        ))}
      </g>
      <rect y="250" width="960" height="160" fill={url('haze')} />
      {/* nearer rooftops and the parapet */}
      <path d="M0 400 V350 H90 V330 H170 V362 H300 V340 H380 V372 H600 V338 H700 V356 H820 V326 H900 V352 H960 V400 Z" fill="#0e1230" />
      <rect y="396" width="960" height="16" fill="#181c38" />

      {/* light truss and lamp heads */}
      <rect x="160" y="34" width="640" height="8" fill="#2c3152" />
      {LAMPS.map(([x]) => (
        <g key={x}>
          <rect x={x - 3} y="40" width="6" height="12" fill="#2c3152" />
          <rect x={x - 16} y="50" width="32" height="14" rx="3" fill="#3b4166" />
          <rect x={x - 12} y="60" width="24" height="5" rx="2" fill="#fff3cf" />
        </g>
      ))}

      {/* the ring: corner posts, three ropes, the canvas */}
      <g stroke="#c9cdd9" strokeWidth="8" strokeLinecap="round">
        <path d="M70 336 V430 M890 336 V430" />
      </g>
      <g strokeWidth="4" fill="none" opacity="0.9">
        <path d="M70 352 H890" stroke="#d1232f" />
        <path d="M70 378 H890" stroke="#f2ebdc" />
        <path d="M70 404 H890" stroke="#2f6fe0" />
      </g>
      <path d="M0 420 H960 V540 H0 Z" fill={url('mat')} />
      <rect y="418" width="960" height="4" fill="#5a6c98" />
      <rect y="514" width="960" height="26" fill="#a51d28" />
      <rect y="514" width="960" height="4" fill="#d1232f" />

      {/* floodlight cones, drawn over the ring so the fighters stand in the light */}
      {LAMPS.map(([x, dur, delay], i) => (
        <path
          key={x}
          className="flood"
          data-px="flood"
          data-px-alpha="dither 0.6"
          d={`M${x - 12} 64 L${x + 12} 64 L${x + 40 + (480 - x) * 0.55 + 90} 470 L${x - 40 + (480 - x) * 0.55 - 90} 470 Z`}
          fill={url('cone')}
          opacity={i % 2 ? 0.75 : 0.9}
          style={{ '--dur': `${dur}s`, '--delay': `${delay}s` } as CSSProperties}
        />
      ))}

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
