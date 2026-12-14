// Backwater Temple: Ravi's home. A Kerala temple courtyard at night: the tiered,
// tiled roofs, two tall brass lamp towers either side of the lit doorway, a banyan
// with its hanging roots, roots laced across the stone. The lamp flames flicker.
// Stage canvas: 960×540, fighters stand on y=460, the doorway centred.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [200, 40, 1.4], [290, 90, 1], [380, 30, 1.6], [540, 50, 1.2], [610, 24, 1], [700, 80, 1.5],
  [780, 36, 1.1], [860, 110, 1.4], [920, 60, 1], [460, 100, 1],
];

/** A lamp tower's tiers: y and half-width of each ring of flames. */
const TIERS: ReadonlyArray<readonly [number, number]> = [
  [236, 14], [266, 20], [296, 26], [326, 32],
];

/** Flicker timing per flame (seconds), cycled. */
const FLICKER = [[1.9, 0], [2.3, -0.7], [2.1, -1.3], [2.6, -0.4], [2.0, -1.8], [2.4, -1.1]] as const;

function LampTower({ x, start }: { x: number; start: number }) {
  return (
    <g>
      <path d={`M${x - 6} 224 L${x + 6} 224 L${x + 16} 408 L${x - 16} 408 Z`} fill="#a8782e" />
      <path d={`M${x - 6} 224 L${x} 224 L${x - 4} 408 L${x - 16} 408 Z`} fill="#7a5420" />
      <rect x={x - 28} y="400" width="56" height="12" fill="#7a5420" />
      <circle cx={x} cy="218" r="8" fill="#d9a441" />
      {TIERS.map(([y, half]) => (
        <rect key={y} x={x - half} y={y} width={half * 2} height="5" fill="#d9a441" />
      ))}
      {TIERS.flatMap(([y, half], t) =>
        [-1, 1].map((side, s) => {
          const [dur, delay] = FLICKER[(start + t * 2 + s) % FLICKER.length]!;
          return (
            <path
              key={`${y}${side}`}
              className="flame"
              data-px="flame"
              d={`M${x + side * half} ${y - 14} Q${x + side * half + 5} ${y - 4} ${x + side * half} ${y} Q${x + side * half - 5} ${y - 4} ${x + side * half} ${y - 14} Z`}
              fill="#ffb347"
              style={{ '--dur': `${dur}s`, '--delay': `${delay}s` } as CSSProperties}
            />
          );
        }),
      )}
    </g>
  );
}

export function BackwaterTemple() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050c1c" />
          <stop offset="0.5" stopColor="#0f2236" />
          <stop offset="0.75" stopColor="#1d3346" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('stone')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a5560" />
          <stop offset="1" stopColor="#1e1c26" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060610" stopOpacity="0" />
          <stop offset="1" stopColor="#060610" stopOpacity="0.84" />
        </linearGradient>
      </defs>

      {/* night sky, stars, a thin moon */}
      <rect width="960" height="540" fill={url('sky')} />
      <g fill="#ffffff" opacity="0.7">
        {STARS.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>
      <path d="M840 40 A26 26 0 1 0 862 84 A20 20 0 1 1 840 40 Z" fill="#f2e6c4" />

      {/* the temple: tiered tiled roofs over whitewashed walls and a lit doorway */}
      <rect x="250" y="250" width="460" height="168" fill="#7c7e8e" />
      <rect x="250" y="250" width="460" height="14" fill="#5a5c6c" />
      <g fill="#3a2a24">
        {[278, 338, 622, 682].map((x) => (
          <rect key={x} x={x - 7} y="262" width="14" height="156" />
        ))}
      </g>
      <circle cx="480" cy="350" r="120" fill={url('glow')} />
      <path d="M440 418 V320 Q480 290 520 320 V418 Z" fill="#ffb05a" />
      <path d="M452 418 V326 Q480 304 508 326 V418 Z" fill="#ffd98a" />
      <path d="M210 262 L300 196 L660 196 L750 262 Z" fill="#7a3426" />
      <path d="M210 262 L300 196 L330 196 L250 262 Z" fill="#5a2418" />
      <g stroke="#5a2418" strokeWidth="3">
        <path d="M232 246 H728 M258 228 H702 M282 210 H678" />
      </g>
      <path d="M300 196 L370 130 L590 130 L660 196 Z" fill="#8a3c2a" />
      <path d="M400 130 L480 72 L560 130 Z" fill="#5a2a1c" />
      <path d="M424 130 L480 90 L536 130 Z" fill="#3a1d14" />
      <g stroke="#7a4a2a" strokeWidth="2.5">
        <path d="M450 130 V104 M480 130 V86 M510 130 V104" />
      </g>
      <g fill="#d9a441">
        <circle cx="480" cy="66" r="7" />
        <rect x="477" y="54" width="6" height="8" />
        <circle cx="370" cy="126" r="5" />
        <circle cx="590" cy="126" r="5" />
      </g>

      {/* the banyan: trunk, canopy and hanging roots at the left */}
      <path d="M0 0 H260 Q250 60 190 80 Q130 110 60 96 Q20 100 0 120 Z" fill="#0b1a16" />
      <path d="M760 0 H960 V90 Q900 70 860 50 Q800 40 760 0 Z" fill="#0b1a16" />
      <path d="M0 418 V140 Q30 110 56 120 Q90 140 96 200 Q100 300 120 418 Z" fill="#1e1612" />
      <g stroke="#2a1d16" strokeWidth="5" fill="none">
        <path d="M150 84 Q146 200 160 330 M200 78 Q206 180 196 260 M232 50 Q240 120 230 180 M110 100 Q130 220 138 418" />
        <path d="M880 62 Q872 160 884 260 M920 80 Q930 180 916 300" />
      </g>

      {/* the lamp towers, and the glow they cast */}
      <circle cx="350" cy="290" r="90" fill={url('glow')} />
      <circle cx="610" cy="290" r="90" fill={url('glow')} />
      <LampTower x={350} start={0} />
      <LampTower x={610} start={3} />

      {/* the stone courtyard, roots laced across it below the fighters' feet */}
      <rect y="418" width="960" height="122" fill={url('stone')} />
      <rect y="416" width="960" height="5" fill="#6e6a78" />
      <g stroke="#14121a" strokeWidth="2" opacity="0.6">
        <path d="M0 496 H960 M200 476 L170 540 M480 476 V540 M760 476 L790 540" />
      </g>
      <g stroke="#2e2018" strokeWidth="6" fill="none" strokeLinecap="round">
        <path d="M100 418 Q160 470 120 520 Q90 540 60 540" />
        <path d="M60 418 Q20 480 0 500" />
        <path d="M130 430 Q260 486 360 520 Q420 536 460 540" />
      </g>

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
