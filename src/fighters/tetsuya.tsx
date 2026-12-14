// Ozeki Tetsuya: Sumo. Massive, mawashi belt, topknot, wide base.
// Silhouette notes: by far the most mass (a round belly wider than any shoulders),
// the fan of the topknot on the crown, thick bowed legs on the widest base.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const tetsuya: Fighter = Object.freeze({
  id: 'tetsuya',
  name: 'Ozeki Tetsuya',
  shortName: 'Tetsuya',
  art: 'Sumo',
  stageId: 'the-dohyo',
  palette: Object.freeze({ primary: '#5443a8', secondary: '#2a2433', skin: '#f0c49c', accent: '#d9a441' }),
  special: Object.freeze({ label: 'Tsuppari Wall', kind: 'ground', color: '#ffd98a' }),
  finisher: Object.freeze({ label: 'Immovable', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'finishersLanded', n: 5 }),
  personality: 'pressure',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const tetsuyaArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* rear leg: thick, bowed out over a flat foot */}
      <path {...limb} d="M22 205 L42 206.5" stroke={t.skinShade} strokeWidth={11} />
      <path {...limb} d="M62 132 L36 164 L33 196" stroke={t.skinShade} strokeWidth={23} />

      {/* front leg */}
      <path {...limb} d="M114 205 L134 206.5" stroke={t.skin} strokeWidth={11} />
      <path {...limb} d="M96 132 L122 164 L123 196" stroke={t.skin} strokeWidth={23} />
      <path {...limb} d="M112 170 L118 186" stroke={t.skinShade} strokeWidth={2.5} />

      {/* rear arm: thick, hanging behind the belly */}
      <path {...limb} d="M56 82 L42 104 L46 122" stroke={t.skinShade} strokeWidth={15} />
      {offHand(t, 46, 124, 80)}

      {/* the body: heavy shoulders and a round belly */}
      <path d="M46 94 Q44 66 64 62 L92 62 Q112 66 114 92 Q120 120 106 138 L54 138 Q40 120 46 94 Z" fill={t.skin} />
      <path d="M46 94 Q45 68 58 63.5 Q52 80 54 100 Q55 124 64 138 L54 138 Q40 120 46 94 Z" fill={t.skinShade} />
      <path {...limb} d="M80 78 Q90 84 100 78" stroke={t.skinShade} strokeWidth={2.5} />
      <path {...limb} d="M78 104 Q96 112 112 100" stroke={t.skinShade} strokeWidth={2.5} />

      {/* mawashi: the thick belt, its knot at the back, sagari hanging in front */}
      <path d="M50 116 Q80 126 112 114 L110 138 Q80 148 54 138 Z" fill={t.primary} />
      <path d="M50 116 Q57 119 62 120 L64 141 Q58 140 54 138 Z" fill={t.primaryShade} />
      <path {...limb} d="M52 128 Q80 138 110 126" stroke={t.primaryShade} strokeWidth={2.5} />
      <path {...limb} d="M90 140 L90 160 M96 139 L97 159 M102 137 L104 156" stroke={t.primary} strokeWidth={3} />

      {/* head: no neck to speak of */}
      <ellipse cx={80} cy={48} rx={13} ry={14} fill={t.skin} />
      <path d="M85 54 Q93 54 92.5 59 Q90 63.5 82 62.5 Z" fill={t.skin} />
      <circle cx={70} cy={50} r={3.6} fill={t.skinShade} />
      {/* oiled hair drawn up into the fan-shaped topknot, tied in white */}
      <path d="M93 41 Q91 31 80 31 Q68 31 67 42 L68 52 Q69 41 75 38 Q85 36 93 41 Z" fill={t.ink} />
      <path d="M71 32 L64 22 Q76 12 90 19 L84 32 Z" fill={t.ink} />
      <path {...limb} d="M72 31 L83 31" stroke={t.white} strokeWidth={2.5} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M81 43.5 L86.5 44.5 M88.5 44.5 L92.5 43.5" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={84} cy={48.5} rx={1.5} ry={2.2} fill={t.ink} />
      <ellipse cx={90} cy={48.5} rx={1.3} ry={2.1} fill={t.ink} />
      <path {...limb} d="M85.5 57.5 L90.5 57.5" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* a thick bare arm */}
      <path {...limb} d="M78 82 L117 83" stroke={t.skin} strokeWidth={13} />
      <path {...limb} d="M86 88 L104 88.5" stroke={t.skinShade} strokeWidth={2.5} />
    </>
  ),
});
