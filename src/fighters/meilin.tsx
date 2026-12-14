// Mei Lin Fok: Wing Chun. Compact, close stance, black mandarin jacket.
// Silhouette notes: the narrowest, most compact outline, a long braid hanging down
// the back, the rear fist held forward on the centreline, feet close together.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const meilin: Fighter = Object.freeze({
  id: 'meilin',
  name: 'Mei Lin Fok',
  shortName: 'Mei Lin',
  art: 'Wing Chun',
  stageId: 'harbour-loft',
  palette: Object.freeze({ primary: '#3a4158', secondary: '#c9d0d8', skin: '#efc49f', accent: '#2fbf8a' }),
  special: Object.freeze({ label: 'Chain Punch', kind: 'rapid', color: '#2fd18f' }),
  finisher: Object.freeze({ label: 'Centerline Collapse', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'perfectWins', n: 1 }),
  personality: 'structure',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const band = { fill: 'none', strokeLinecap: 'butt' } as const;

export const meilinArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* the braid, down the back */}
      <path {...limb} d="M63 46 Q54 62 57 80 Q60 98 53 114" stroke={t.ink} strokeWidth={7} />
      <path {...limb} d="M58 64 L62 67 M57 78 L61 81 M58 92 L62 95 M56 104 L60 107" stroke={t.primaryShade} strokeWidth={2} />
      <path {...band} d="M53.6 112 L52.6 117" stroke={t.accent} strokeWidth={7} />
      <path {...limb} d="M52 118 L50 124 M54 118 L55 124" stroke={t.ink} strokeWidth={3} />

      {/* rear leg: close stance, knee in, black shoe with a white sole */}
      <path {...limb} d="M64 205 L76 205.5" stroke={t.ink} strokeWidth={8} />
      <path {...limb} d="M62 209 L79 209" stroke={t.white} strokeWidth={2.5} />
      <path {...limb} d="M72 128 L82 164 L72 199" stroke={t.secondaryShade} strokeWidth={15} />

      {/* front leg */}
      <path {...limb} d="M94 205 L107 205.5" stroke={t.ink} strokeWidth={8} />
      <path {...limb} d="M92 209 L110 209" stroke={t.white} strokeWidth={2.5} />
      <path {...limb} d="M85 128 L98 164 L97 199" stroke={t.secondary} strokeWidth={15} />
      <path {...limb} d="M92 150 L98 164" stroke={t.secondaryShade} strokeWidth={2.5} />

      {/* neck and mandarin collar */}
      <path {...limb} d="M75 58 L77 68" stroke={t.skinShade} strokeWidth={10} />

      {/* black mandarin jacket to the hip, with side slits */}
      <path d="M64 90 Q64 75 73 70.5 L84 70.5 Q93 74 92 89 L91 118 L94 134 L62 134 L65 118 Z" fill={t.primary} />
      <path d="M64 90 Q64 76 70 72 L69 118 L62 134 L67 134 L73 120 L74 71 Z" fill={t.primaryShade} />
      <path d="M72 66 L85 66 L86 72 L71 72 Z" fill={t.primary} />
      <path {...limb} d="M71.5 72.5 L86 72.5" stroke={t.white} strokeWidth={2} />
      {/* jade frog buttons down the front */}
      <path {...limb} d="M84 80 L90 80 M84 90 L90 90 M84 100 L90 100 M84 110 L90 110" stroke={t.accent} strokeWidth={2.5} />

      {/* rear arm: fist forward on the centreline, white cuff */}
      <path {...limb} d="M68 86 L80 106 L96 94" stroke={t.primaryShade} strokeWidth={10} />
      <path {...band} d="M89.5 98.9 L94.3 95.3" stroke={t.white} strokeWidth={11} />
      {offHand(t, 97, 93, -30)}

      {/* head: straight fringe, hair drawn back into the braid */}
      <ellipse cx={76} cy={46} rx={12.5} ry={14.5} fill={t.skin} />
      <path d="M81.5 53 Q89.5 52 89 57.5 Q86.5 62 79 61 Z" fill={t.skin} />
      <circle cx={67} cy={48} r={3.4} fill={t.skinShade} />
      <path d="M89.5 41 Q89 28 76.5 26.5 Q63 27 61 41 L62 50 Q64 43 67 41 Z" fill={t.ink} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M78 44.5 L83 45 M85.5 45 L89 44.5" stroke={t.ink} strokeWidth={2} />
      <ellipse cx={80.8} cy={48.5} rx={1.5} ry={2.2} fill={t.ink} />
      <ellipse cx={87} cy={48.5} rx={1.3} ry={2.1} fill={t.ink} />
      <path {...limb} d="M83 56.5 L87 56.5" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* black sleeve with a folded-back white cuff */}
      <path {...limb} d="M104 82.6 L117 83" stroke={t.skin} strokeWidth={8.5} />
      <path {...limb} d="M78 82 L104 82.6" stroke={t.primary} strokeWidth={11} />
      <path {...band} d="M100 82.5 L106 82.7" stroke={t.white} strokeWidth={12} />
    </>
  ),
});
