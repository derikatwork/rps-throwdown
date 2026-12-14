// Hall of the Shrine: Rei's home. A mountain dojo at dawn, a torii gate against the
// snow peaks, a wooden floor, and cherry petals drifting through.
// Stage canvas: 960×540, fighters stand on y=460. The torii sits in the middle so
// either half of the split arena, and a phone's centre crop, shows part of it.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

/** Petal start points, drift and timing. Fixed values: stage art never uses randomness. */
const PETALS: ReadonlyArray<readonly [x: number, y: number, dur: number, delay: number, scale: number]> = [
  [40, 60, 13, 0, 1], [160, -10, 16, -4, 0.8], [260, 90, 12, -9, 1.1], [380, 20, 15, -2, 0.9],
  [470, 120, 14, -11, 1], [560, -20, 17, -6, 0.7], [650, 70, 13, -3, 1.2], [740, 10, 16, -12, 0.9],
  [820, 110, 12, -7, 1], [900, 40, 15, -1, 0.8], [110, 180, 14, -13, 0.9], [330, 200, 17, -5, 1],
  [600, 220, 13, -10, 0.8], [780, 190, 16, -8, 1.1],
];

export function HallOfTheShrine() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1740" />
          <stop offset="0.32" stopColor="#47295f" />
          <stop offset="0.55" stopColor="#a6466b" />
          <stop offset="0.68" stopColor="#e8805c" />
          <stop offset="0.78" stopColor="#ffc581" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#fff1c9" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#ffc581" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffc581" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('mist')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe3c0" stopOpacity="0" />
          <stop offset="0.6" stopColor="#ffe3c0" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffe3c0" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('floor')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a4a33" />
          <stop offset="1" stopColor="#3b2219" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c0816" stopOpacity="0" />
          <stop offset="1" stopColor="#0c0816" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* sky and the low sun */}
      <rect width="960" height="540" fill={url('sky')} />
      <circle cx="480" cy="318" r="190" fill={url('glow')} />
      <circle cx="480" cy="318" r="44" fill="#fff0c4" />

      {/* far peaks with snow */}
      <path d="M0 360 L70 250 L130 300 L215 175 L300 290 L360 240 L420 330 L540 330 L600 230 L690 300 L765 165 L850 280 L905 225 L960 290 L960 360 Z" fill="#6f4f86" />
      <path d="M190 215 L215 175 L242 216 L228 210 L216 222 L203 209 Z M740 205 L765 165 L792 207 L778 201 L765 214 L752 200 Z M50 282 L70 250 L90 280 L78 276 L70 286 L61 276 Z M580 262 L600 230 L622 264 L609 259 L600 270 L590 258 Z" fill="#f3e7f2" />
      {/* nearer ridges */}
      <path d="M0 380 L90 300 L170 345 L260 275 L345 350 L400 320 L470 372 L560 360 L640 300 L735 352 L820 290 L900 340 L960 318 L960 400 L0 400 Z" fill="#45305f" />
      <path d="M236 297 L260 275 L285 299 L271 296 L260 306 L249 295 Z M797 310 L820 290 L842 312 L830 308 L820 317 L810 307 Z" fill="#d7c4e3" />
      <rect y="320" width="960" height="90" fill={url('mist')} />

      {/* torii gate */}
      <g fill="#2a1430">
        <path d="M300 186 Q480 170 660 186 L668 172 Q480 152 292 172 Z" />
        <rect x="322" y="192" width="316" height="13" />
        <rect x="346" y="240" width="268" height="15" />
        <rect x="466" y="205" width="28" height="35" />
        <path d="M366 205 L392 205 L398 424 L360 424 Z" />
        <path d="M568 205 L594 205 L600 424 L562 424 Z" />
      </g>
      <path d="M296 177 Q480 159 664 177" stroke="#c8473a" strokeWidth="3" fill="none" opacity="0.7" />

      {/* wooden floor: plank lines stay below the fighters' ground line */}
      <rect y="418" width="960" height="122" fill={url('floor')} />
      <rect y="416" width="960" height="5" fill="#a4704c" />
      <g stroke="#2a1711" strokeWidth="2" opacity="0.45">
        <path d="M0 492 H960 M0 518 H960" />
        <path d="M120 478 L40 540 M300 478 L270 540 M480 478 V540 M660 478 L690 540 M840 478 L920 540" />
      </g>

      {/* drifting cherry petals */}
      <g className="petals">
        {PETALS.map(([x, y, dur, delay, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <path
              className="petal"
              data-px="petal"
              d="M0 -4 Q6 -4 7 0 Q6 4 0 4 Q2 0 0 -4 Z"
              fill={i % 3 === 0 ? '#ffd3e0' : '#f4a7c1'}
              style={{ '--dur': `${dur}s`, '--delay': `${delay}s` } as CSSProperties}
            />
          </g>
        ))}
      </g>

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
