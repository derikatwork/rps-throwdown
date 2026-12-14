// Beach at Sundown: Ana's home. A Bahia shoreline at sunset: the sun going down into
// the sea, a drum circle in silhouette on the sand, palms leaning in from both sides.
// The surf line rolls in and out. Stage canvas: 960×540, fighters stand on y=460.
import type { CSSProperties } from 'react';
import { useSvgIds } from './svgIds';

/** One palm frond, from the crown along +x, drooping at the tip. */
const FROND = 'M0 0 Q34 -20 76 8 Q60 0 50 2 Q30 -6 0 6 Z';

/** A palm: trunk from the foot to the crown, fronds at the angles given. */
function Palm({ foot, crown, angles, fill }: { foot: [number, number]; crown: [number, number]; angles: number[]; fill: string }) {
  const [fx, fy] = foot;
  const [cx, cy] = crown;
  const bend = `${(fx + cx) / 2 + (cx > fx ? -40 : 40)} ${(fy + cy) / 2}`;
  return (
    <g fill={fill}>
      <path d={`M${fx} ${fy} Q${bend} ${cx} ${cy}`} stroke={fill} strokeWidth="13" fill="none" strokeLinecap="round" />
      {angles.map((a) => (
        <path key={a} d={FROND} transform={`translate(${cx} ${cy}) rotate(${a}) scale(1.25)`} />
      ))}
      <circle cx={cx} cy={cy + 6} r="7" />
    </g>
  );
}

/** The drum circle: x of each figure and what they play. Silhouettes against the sea. */
function Drummer({ x, kind }: { x: number; kind: 'drum' | 'bow' }) {
  const base = 408;
  if (kind === 'drum') {
    return (
      <g transform={`translate(${x} ${base})`}>
        <path d="M14 0 L18 -44 L40 -44 L36 0 Z" />
        <circle cx="0" cy="-58" r="8" />
        <path d="M-10 0 L-12 -30 Q-10 -48 4 -48 Q12 -46 14 -34 L22 -40 L24 -34 L10 -20 L8 0 Z" />
      </g>
    );
  }
  // Standing, with a berimbau: the long bow and its gourd.
  return (
    <g transform={`translate(${x} ${base})`}>
      <circle cx="0" cy="-66" r="8" />
      <path d="M-8 0 L-6 -32 L-10 -56 L10 -56 L8 -32 L10 0 L3 0 L1 -26 L-1 -26 L-2 0 Z" />
      <path d="M16 -100 Q26 -56 14 -6" stroke="currentColor" strokeWidth="3" fill="none" />
      <circle cx="16" cy="-24" r="6" />
      <path d="M8 -44 L16 -30" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

/** A band of foam along the shore, wide enough to slide either way without showing an end. */
function foam(y: number, amp: number): string {
  let d = `M-90 ${y + 8} L-90 ${y}`;
  for (let x = -90; x < 1050; x += 30) d += ` Q${x + 15} ${y - amp} ${x + 30} ${y}`;
  return `${d} L1050 ${y + 8} Z`;
}

export function BeachAtSundown() {
  const { id, url } = useSvgIds();
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22164a" />
          <stop offset="0.28" stopColor="#5e2a6c" />
          <stop offset="0.44" stopColor="#c84d63" />
          <stop offset="0.52" stopColor="#ff8a4a" />
          <stop offset="0.56" stopColor="#ffc46a" />
        </linearGradient>
        <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c4566a" />
          <stop offset="0.35" stopColor="#7a3a73" />
          <stop offset="1" stopColor="#3a2558" />
        </linearGradient>
        <linearGradient id={id('sand')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98a5e" />
          <stop offset="1" stopColor="#5e3330" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#ff9a5a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ff9a5a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120a1c" stopOpacity="0" />
          <stop offset="1" stopColor="#120a1c" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* sunset sky, streaks of cloud, the sun on the horizon */}
      <rect width="960" height="540" fill={url('sky')} />
      <circle cx="480" cy="292" r="200" fill={url('glow')} />
      <g fill="#ff8fa0" opacity="0.45">
        <rect x="120" y="150" width="260" height="7" rx="3.5" />
        <rect x="200" y="166" width="140" height="5" rx="2.5" />
        <rect x="600" y="120" width="300" height="8" rx="4" />
        <rect x="660" y="138" width="170" height="5" rx="2.5" />
      </g>
      <g fill="#8a3c78" opacity="0.6">
        <rect x="40" y="96" width="220" height="6" rx="3" />
        <rect x="700" y="210" width="200" height="6" rx="3" />
        <rect x="330" y="230" width="150" height="5" rx="2.5" />
      </g>
      <circle cx="480" cy="296" r="62" fill="#ffe08a" />

      {/* the sea, the sun's path across it */}
      <rect y="300" width="960" height="112" fill={url('sea')} />
      <g fill="#ffd08a" opacity="0.75">
        <rect x="430" y="306" width="100" height="4" />
        <rect x="444" y="318" width="72" height="4" />
        <rect x="420" y="330" width="120" height="3" />
        <rect x="452" y="344" width="56" height="3" />
        <rect x="410" y="360" width="140" height="3" />
        <rect x="440" y="378" width="80" height="3" />
        <rect x="400" y="394" width="160" height="3" />
      </g>

      {/* wet sand at the waterline, the drum circle on it */}
      <rect y="400" width="960" height="20" fill="#7d4b5a" />
      <g fill="#2a1430" color="#2a1430">
        <Drummer x={258} kind="drum" />
        <Drummer x={330} kind="bow" />
        <Drummer x={618} kind="bow" />
        <Drummer x={672} kind="drum" />
      </g>

      {/* the surf line: two bands of foam rolling in and out */}
      <path
        className="surf"
        data-px="surf"
        d={foam(402, 5)}
        fill="#fff1dc"
        style={{ '--dur': '5.5s', '--delay': '0s' } as CSSProperties}
      />
      <path
        className="surf"
        data-px="surf"
        d={foam(411, 4)}
        fill="#ffd9c0"
        opacity="0.7"
        style={{ '--dur': '6.5s', '--delay': '-2.5s' } as CSSProperties}
      />

      {/* dry sand: ripples stay below the fighters' ground line */}
      <rect y="418" width="960" height="122" fill={url('sand')} />
      <g stroke="#7a4636" strokeWidth="3" opacity="0.5" fill="none">
        <path d="M40 490 Q120 482 200 490 M300 506 Q400 498 500 506 M620 488 Q720 480 820 488 M140 524 Q240 516 340 524 M700 520 Q800 512 900 520" />
      </g>

      {/* palms leaning in from either side */}
      <Palm foot={[30, 440]} crown={[120, 150]} angles={[-170, -135, -100, -55, -15, 25, 160]} fill="#1e0f26" />
      <Palm foot={[935, 440]} crown={[850, 120]} angles={[-165, -125, -80, -40, 0, 20, 150]} fill="#1e0f26" />
      <Palm foot={[800, 410]} crown={[770, 236]} angles={[-160, -120, -70, -30, 10, 170]} fill="#331a3a" />

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
