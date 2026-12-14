// Harbour Loft: Mei Lin's home. A Hong Kong workshop above the harbour, its walls
// painted green: wooden dummies on their frames either side, a big window on the
// water at dusk, red lanterns, a plank floor. A junk boat drifts across the window.
// Stage canvas: 960×540, fighters stand on y=460, the window centred.
import { useSvgIds } from './svgIds';

/** The window opening, in stage units. The boat is clipped to it. */
const WINDOW = Object.freeze({ x: 300, y: 92, w: 360, h: 236 });

/** A wooden dummy (three arms and a leg) on its wall frame, standing at x on the floor. */
function Dummy({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      {/* the frame it hangs from */}
      <rect x="-60" y="238" width="120" height="10" fill="#3a2218" />
      <rect x="-60" y="364" width="120" height="10" fill="#3a2218" />
      <rect x="-56" y="232" width="10" height="188" fill="#2e1a14" />
      <rect x="46" y="232" width="10" height="188" fill="#2e1a14" />
      {/* the trunk, lit from the window side */}
      <rect x="-18" y="246" width="36" height="150" rx="16" fill="#9a6438" />
      <rect x="-18" y="246" width="12" height="150" rx="6" fill="#6e4426" />
      {/* two upper arms, one middle arm, the bent leg */}
      <g stroke="#7d4f2c" strokeWidth="9" strokeLinecap="round" fill="none">
        <path d="M14 278 L52 270 M-14 278 L-50 270 M16 314 L56 318" />
        <path d="M10 372 L40 392 L36 418" />
      </g>
    </g>
  );
}

export function HarbourLoft() {
  const { id, url } = useSvgIds();
  const w = WINDOW;
  return (
    <svg className="stage-svg" viewBox="0 0 960 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('wall')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14282a" />
          <stop offset="1" stopColor="#24403e" />
        </linearGradient>
        <linearGradient id={id('dusk')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d3a6b" />
          <stop offset="0.5" stopColor="#c8686a" />
          <stop offset="0.68" stopColor="#f6b26b" />
        </linearGradient>
        <linearGradient id={id('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a4f86" />
          <stop offset="1" stopColor="#2c2650" />
        </linearGradient>
        <linearGradient id={id('floor')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5434" />
          <stop offset="1" stopColor="#3a1f16" />
        </linearGradient>
        <radialGradient id={id('lamp')}>
          <stop offset="0" stopColor="#ffb36b" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffb36b" stopOpacity="0" />
        </radialGradient>
        <clipPath id={id('window')}>
          <rect x={w.x} y={w.y} width={w.w} height={w.h} />
        </clipPath>
        <linearGradient id={id('shade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120a0c" stopOpacity="0" />
          <stop offset="1" stopColor="#120a0c" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* the back wall, ceiling beams */}
      <rect width="960" height="540" fill={url('wall')} />
      <rect width="960" height="34" fill="#2a1712" />
      <rect y="34" width="960" height="8" fill="#3d241b" />
      <g fill="#2a1712">
        <rect x="120" y="0" width="22" height="60" />
        <rect x="818" y="0" width="22" height="60" />
      </g>

      {/* the view: dusk over the harbour, hills and towers on the far shore */}
      <g clipPath={url('window')}>
        <rect x={w.x} y={w.y} width={w.w} height={w.h} fill={url('dusk')} />
        <circle cx="560" cy="230" r="22" fill="#ffd89a" />
        <path d="M300 252 L330 222 L360 236 L392 196 L430 230 L470 214 L520 238 L560 206 L610 232 L660 218 L660 260 L300 260 Z" fill="#4a3a63" />
        <g fill="#3a2e55">
          <rect x="400" y="214" width="14" height="40" />
          <rect x="418" y="200" width="10" height="54" />
          <rect x="590" y="208" width="16" height="46" />
          <rect x="612" y="222" width="10" height="32" />
        </g>
        <rect x={w.x} y="252" width={w.w} height="80" fill={url('water')} />
        <g fill="#ffd08a" opacity="0.55">
          <rect x="530" y="262" width="60" height="3" />
          <rect x="540" y="276" width="40" height="3" />
          <rect x="522" y="292" width="76" height="3" />
        </g>
        {/* a junk boat, drifting across */}
        <g className="boat" data-px="boat" data-px-clip={`${w.x} ${w.y} ${w.w} ${w.h}`}>
          <path d="M424 270 L496 270 L488 282 L432 282 Z" fill="#2a1a1e" />
          <path d="M440 270 L444 218 Q462 228 466 270 Z" fill="#c8442f" />
          <path d="M468 270 L470 230 Q486 238 488 270 Z" fill="#b23a2a" />
          <path d="M443 228 L462 234 M442 242 L464 246 M441 256 L465 258 M470 242 L485 246 M470 256 L486 258" stroke="#7a2418" strokeWidth="2.5" />
        </g>
      </g>
      {/* the window frame and its bars */}
      <g fill="#3a2218">
        <rect x={w.x - 16} y={w.y - 16} width={w.w + 32} height="16" />
        <rect x={w.x - 16} y={w.y + w.h} width={w.w + 32} height="20" />
        <rect x={w.x - 16} y={w.y} width="16" height={w.h} />
        <rect x={w.x + w.w} y={w.y} width="16" height={w.h} />
        <rect x={w.x + w.w / 3 - 4} y={w.y} width="8" height={w.h} />
        <rect x={w.x + (2 * w.w) / 3 - 4} y={w.y} width="8" height={w.h} />
        <rect x={w.x} y={w.y + w.h / 2 - 3} width={w.w} height="6" />
      </g>

      {/* wainscot along the wall */}
      <rect y="372" width="960" height="46" fill="#1a2c2c" />
      <rect y="372" width="960" height="5" fill="#3a5652" />

      {/* the dummies, and red lanterns hanging between beams */}
      <Dummy x={160} />
      <Dummy x={800} />
      <circle cx="120" cy="120" r="80" fill={url('lamp')} />
      <circle cx="840" cy="120" r="80" fill={url('lamp')} />
      <g>
        <path d="M120 60 V86 M840 60 V86" stroke="#2a1712" strokeWidth="3" />
        <ellipse cx="120" cy="112" rx="24" ry="28" fill="#d23a2c" />
        <ellipse cx="840" cy="112" rx="24" ry="28" fill="#d23a2c" />
        <path d="M100 112 H140 M820 112 H860" stroke="#9a2a20" strokeWidth="3" />
        <rect x="110" y="82" width="20" height="6" fill="#e0a83a" />
        <rect x="830" y="82" width="20" height="6" fill="#e0a83a" />
        <rect x="110" y="138" width="20" height="6" fill="#e0a83a" />
        <rect x="830" y="138" width="20" height="6" fill="#e0a83a" />
      </g>

      {/* plank floor: seams stay below the fighters' ground line */}
      <rect y="418" width="960" height="122" fill={url('floor')} />
      <rect y="416" width="960" height="5" fill="#a46a44" />
      <g stroke="#2a150f" strokeWidth="2" opacity="0.5">
        <path d="M0 490 H960 M0 516 H960" />
        <path d="M100 476 L30 540 M290 476 L262 540 M480 476 V540 M670 476 L698 540 M860 476 L930 540" />
      </g>

      {/* darken the lower third so fighters read light-on-dark */}
      <rect className="stage-shade" y="330" width="960" height="210" fill={url('shade')} />
    </svg>
  );
}
