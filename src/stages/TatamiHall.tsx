// Tatami Hall: Dmitri's home. A formal judo hall: a beamed ceiling, high windows,
// a row of hanging banners, shafts of light slanting down onto the tatami. Dust
// motes drift in the light. Stage canvas: 960×540, fighters stand on y=460.
// The banners carry emblems, never text.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

/** High windows along the top of the wall: x. */
const WINDOWS = [150, 330, 510, 690] as const;

/** Banners: x, cloth colour, emblem colour. */
const BANNERS: ReadonlyArray<readonly [number, string, string]> = [
  [96, '#7a2a3a', '#efe2c4'],
  [262, '#efe2c4', '#b3283a'],
  [654, '#efe2c4', '#2a3a7a'],
  [820, '#2a3a7a', '#efe2c4'],
];

/** Dust motes: x, y, drift duration and delay in seconds. */
const MOTES: ReadonlyArray<readonly [number, number, number, number]> = [
  [210, 170, 19, 0], [250, 250, 23, -6], [302, 334, 21, -12], [380, 200, 25, -3], [420, 290, 20, -15],
  [470, 150, 24, -9], [560, 240, 22, -4], [600, 320, 26, -17], [640, 190, 21, -11], [730, 280, 23, -7],
  [770, 210, 20, -14], [340, 380, 24, -19],
];

export function TatamiHall() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('wall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1e1a22" />
          <stop offset="0.35" stopColor="#2c2630" />
          <stop offset="1" stopColor="#221c24" />
        </linearGradient>
        <linearGradient id={id('shaft')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2c8" stopOpacity="0.26" />
          <stop offset="1" stopColor="#fff2c8" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={id('mat')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a89a58" />
          <stop offset="1" stopColor="#4e4628" />
        </linearGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#100a0a" stopOpacity="0" />
          <stop offset="1" stopColor="#100a0a" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* the walls: plaster panels between dark posts, a wood dado below */}
      <rect width="960" height="540" fill={url('wall')} />
      <g fill="#3e3a48">
        {[40, 220, 400, 580, 760].map((x) => (
          <rect key={x} x={x} y="150" width="160" height="200" />
        ))}
      </g>
      <g fill="#343040">
        {[40, 220, 400, 580, 760].map((x) => (
          <rect key={x} x={x} y="150" width="160" height="10" />
        ))}
      </g>
      <g fill="#2a1d18">
        {[20, 200, 380, 560, 740, 920].map((x) => (
          <rect key={x} x={x} y="40" width="20" height="378" />
        ))}
      </g>
      <rect y="350" width="960" height="68" fill="#2a2026" />
      <rect y="350" width="960" height="5" fill="#4a3a3a" />

      {/* high windows under the beams */}
      <g>
        {WINDOWS.map((x) => (
          <g key={x}>
            <rect x={x} y="66" width="120" height="58" fill="#fff2c8" />
            <path d={`M${x + 40} 66 V124 M${x + 80} 66 V124 M${x} 95 H${x + 120}`} stroke="#3a2a22" strokeWidth="5" />
          </g>
        ))}
      </g>

      {/* the beamed ceiling */}
      <rect width="960" height="40" fill="#22160f" />
      <rect y="40" width="960" height="14" fill="#3a2618" />
      <rect y="132" width="960" height="12" fill="#2e1e14" />

      {/* banners hanging from the beam, each with an emblem */}
      {BANNERS.map(([x, cloth, mark]) => (
        <g key={x}>
          <rect x={x - 2} y="140" width="48" height="8" fill="#22160f" />
          <path d={`M${x} 146 H${x + 44} V292 L${x + 22} 280 L${x} 292 Z`} fill={cloth} />
          <circle cx={x + 22} cy="196" r="14" fill="none" stroke={mark} strokeWidth="5" />
          <rect x={x + 18} y="222" width="8" height="40" fill={mark} />
        </g>
      ))}

      {/* shafts of light from the windows to the floor */}
      <g fill={url('shaft')}>
        {WINDOWS.map((x) => (
          <path key={x} d={`M${x} 124 L${x + 120} 124 L${x + 250} 440 L${x + 90} 440 Z`} />
        ))}
      </g>

      {/* tatami: mats with dark borders, seams kept below the fighters' feet */}
      <rect y="418" width="960" height="122" fill={url('mat')} />
      <rect y="416" width="960" height="6" fill="#2a2433" />
      <g stroke="#2a2433" strokeWidth="5" fill="none">
        <path d="M0 492 H960" />
        <path d="M160 492 L110 540 M480 492 V540 M800 492 L850 540" />
        <path d="M300 422 L290 440 M660 422 L670 440" />
      </g>
      <g fill="#fff2c8" opacity="0.14">
        {WINDOWS.map((x) => (
          <path key={x} d={`M${x + 90} 440 L${x + 250} 440 L${x + 280} 500 L${x + 100} 500 Z`} />
        ))}
      </g>

      {/* dust motes in the light */}
      <g>
        {MOTES.map(([x, y, dur, delay], i) => (
          <circle
            key={i}
            className="mote"
            data-px="mote"
            cx={x}
            cy={y}
            r="2.4"
            fill="#fff4d0"
            style={{ '--dur': `${dur}s`, '--delay': `${delay}s` } as CSSProperties}
          />
        ))}
      </g>

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
